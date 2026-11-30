// The Splat Inspector pages of the dock: Select & edit, Planar mesh, Analyse,
// View options and Theory - the original Splat Inspector's functions,
// categorised. Plain DOM inside the dock's page containers.
import type { Container } from '@playcanvas/pcui';
import { Quat } from 'playcanvas';

import { MoveToLayerOp, SelectOp } from '../edit-ops';
import { ElementType } from '../element';
import type { Events } from '../events';
import type { Scene } from '../scene';
import { analyse, renderAnalysis } from '../si/analyse';
import { buildMesh, flattenToPlane, hex, meshFiles, meshSplatFile, zip } from '../si/planar';
import { readRaw, writePly } from '../si/raw';
import type { GaussianRow, RawSplats } from '../si/raw';
import { THEORY_CSS, THEORY_HTML } from '../si/theory';
import type { Splat } from '../splat';

// ---------------------------------------------------------------- helpers

const h = (tag: string, cls?: string, text?: string) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
};

const button = (text: string, onClick: () => void, cls = 'si-btn') => {
    const b = h('button', cls, text) as HTMLButtonElement;
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
};

const row = (...els: HTMLElement[]) => {
    const r = h('div', 'si-row');
    r.append(...els);
    return r;
};

const section = (page: HTMLElement, title: string, note?: string) => {
    const s = h('section', 'si-sec');
    s.appendChild(h('h4', 'si-h', title));
    if (note) s.appendChild(h('p', 'si-note', note));
    page.appendChild(s);
    return s;
};

const slider = (label: string, min: number, max: number, step: number, value: number, format: (v: number) => string) => {
    const wrap = h('label', 'si-range');
    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(value);
    const out = h('output', '', format(value));
    input.addEventListener('input', () => {
        out.textContent = format(Number(input.value));
    });
    wrap.append(h('span', '', label), input, out);
    return { wrap, input, get value() { return Number(input.value); } };
};

const segmented = <T extends string>(options: [T, string][], value: T, onChange: (v: T) => void) => {
    const wrap = h('div', 'si-seg');
    const buttons = options.map(([v, text]) => {
        const b = button(text, () => {
            set(v);
            onChange(v);
        });
        b.dataset.v = v;
        wrap.appendChild(b);
        return b;
    });
    const set = (v: T) => buttons.forEach((b) => b.classList.toggle('active', b.dataset.v === v));
    set(value);
    return { wrap, set };
};

const toast = (text: string) => {
    let el = document.getElementById('play-toast');
    if (!el) {
        el = h('div');
        el.id = 'play-toast';
        document.body.appendChild(el);
    }
    el.textContent = text;
    el.classList.add('on');
    clearTimeout((el as unknown as { t: number }).t);
    (el as unknown as { t: number }).t = window.setTimeout(() => el.classList.remove('on'), 4500);
};

const download = (name: string, blob: Blob) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
};

const baseName = (name: string) =>
    (name || 'splat')
        .replace(/\.[a-z0-9]+$/i, '')
        .replace(/[^\w.-]+/g, '_')
        .slice(0, 60);

type EditorLike = {
    selection: {
        separate: (layer?: number) => Promise<{ createdLayer?: number }>;
        delete: (layer?: number) => Promise<unknown>;
        restoreDeleted: (layer?: number) => Promise<unknown>;
    };
};
const editorApi = () => (window as unknown as { editor?: EditorLike }).editor;

const activeSplat = (events: Events) => events.invoke('selection') as Splat | null;

// add a .ply (bytes in file coordinates) as a new layer, placed like `like`
const addLayer = async (events: Events, bytes: Uint8Array, filename: string, like?: Splat) => {
    const file = new File([bytes as BlobPart], filename, { type: 'application/octet-stream' });
    const result = (await events.invoke('import', [{ filename, contents: file }])) as Splat[] | undefined;
    const splat = result?.[result.length - 1] ?? null;
    if (splat && like) {
        splat.move(like.entity.getLocalPosition(), like.entity.getLocalRotation(), like.entity.getLocalScale());
    }
    return splat;
};

// the scene: created after the editor UI, so read it when needed
const getScene = () => (window as unknown as { scene: Scene }).scene;

// select instance indices (sorted) of a layer
const selectIndices = (scene: Scene, splat: Splat, indices: number[], op: 'set' | 'add' | 'remove' = 'set') => {
    const sorted = Uint32Array.from(indices).sort();
    return scene.commandQueue.enqueue((ctx) => ctx.apply(new SelectOp(splat, op, sorted)));
};

const busyText = (el: HTMLElement) => async (text: string) => {
    el.textContent = text;
    await new Promise((r) => setTimeout(r, 25));
};

const rowsOf = (raw: RawSplats, idx: number[]) =>
    idx.map(
        (i): GaussianRow => ({
            pos: raw.pos.subarray(3 * i, 3 * i + 3),
            scale: raw.scale.subarray(3 * i, 3 * i + 3),
            rot: raw.rot.subarray(4 * i, 4 * i + 4),
            dc: raw.dc.subarray(3 * i, 3 * i + 3),
            op: raw.op[i],
            rest: raw.restCount ? raw.rest.subarray(raw.row[i] * raw.restCount, (raw.row[i] + 1) * raw.restCount) : undefined
        })
    );

const selectedIndices = (raw: RawSplats) => {
    const idx: number[] = [];
    for (let i = 0; i < raw.n; i++) if (raw.flags[i] === 1) idx.push(i);
    return idx;
};

// ---------------------------------------------------------------- Select & edit

const buildSelectPage = (page: Container, events: Events) => {
    const el = page.dom;
    el.classList.add('si-page');

    const s1 = section(
        el,
        'Select by value',
        'Click a splat in any view. Colour picks its colour, Depth its distance, Normals its facing direction, Detail heat map its size. Every splat with a similar value is selected.'
    );
    const toolBtn = button('Select by value tool', () => events.fire('tool.valueSelection'), 'si-btn si-wide');
    events.on('tool.activated', (name: string) => toolBtn.classList.toggle('active', name === 'valueSelection'));
    const tol = slider('Tolerance', 0.01, 1, 0.01, 0.15, (v) => v.toFixed(2));
    tol.input.addEventListener('input', () => events.fire('valueSelection.setTolerance', tol.value));
    events.on('valueSelection.tolerance', (v: number) => {
        tol.input.value = String(v);
        tol.input.dispatchEvent(new Event('input'));
    });
    const combine = segmented(
        [
            ['set', 'Replace'],
            ['add', 'Add'],
            ['remove', 'Subtract']
        ],
        'set',
        (v) => events.fire('valueSelection.setOp', v)
    );
    s1.append(toolBtn, tol.wrap, combine.wrap);
    s1.append(
        row(
            button('All', () => events.fire('select.all')),
            button('Invert', () => events.fire('select.invert')),
            button('Clear', () => events.fire('select.none'))
        )
    );
    const count = h('p', 'si-note');
    s1.appendChild(count);
    const updateCount = () => {
        const splat = activeSplat(events);
        count.textContent = splat ? `${splat.instances.numSelected.toLocaleString()} of ${splat.instances.count.toLocaleString()} splats selected` : 'No layer selected';
    };
    events.on('selection.changed', updateCount);
    events.on('splat.stateChanged', updateCount);
    events.on('edit.apply', updateCount);

    const s2 = section(el, 'Edit the selection', 'Shift adds and Ctrl removes while clicking. Ctrl+Z undoes any edit.');
    s2.append(
        row(
            button('Delete', () => events.fire('select.delete')),
            button('Keep only', () => {
                events.fire('select.invert');
                events.fire('select.delete');
            }),
            button('Restore deleted', () => {
                const splat = activeSplat(events);
                editorApi()?.selection.restoreDeleted(splat?.uid);
            })
        ),
        row(
            button('Hide', () => events.fire('select.hide')),
            button('Unhide all', () => events.fire('select.unhide'))
        )
    );

    // ---- layers: move the selection between layers, show / hide them
    const sL = section(
        el,
        'Layers',
        'Move the selected splats into their own layer, or into another layer cut from the same scan. Eye shows or hides a layer; Only shows it alone.'
    );
    const splats = () => getScene()?.getElementsByType(ElementType.splat) as Splat[] ?? [];
    const newName = document.createElement('input');
    newName.type = 'text';
    newName.className = 'si-text';
    newName.placeholder = 'New layer name';
    const toNew = button('Move selection to new layer', async () => {
        const splat = activeSplat(events);
        if (!splat || !splat.instances.numSelected) return toast('Select some splats first.');
        const name = newName.value.trim() || `${baseName(splat.name)} part ${splats().length}`;
        const r = await editorApi()?.selection.separate(splat.uid);
        const created = splats().find((x) => x.uid === r?.createdLayer);
        if (created) {
            created.name = name;
            events.fire('selection', splat);
        }
        newName.value = '';
        toast(`Moved to new layer "${name}". Ctrl+Z undoes.`);
    }, 'si-btn si-wide');

    const target = document.createElement('select');
    target.className = 'si-select';
    const toExisting = button('Move', async () => {
        const splat = activeSplat(events);
        const dest = splats().find((x) => String(x.uid) === target.value);
        if (!splat || !splat.instances.numSelected) return toast('Select some splats first.');
        if (!dest) return toast('Pick a layer to move them to.');
        // the destination must not already hold any of these rows (a duplicate)
        const held = new Uint8Array(splat.resource.numRows);
        for (let i = 0; i < dest.instances.count; i++) held[dest.instances.sourceRow[i]] = 1;
        const flags = splat.instances.flags;
        for (let i = 0; i < splat.instances.count; i++) {
            if (flags[i] === 1 && held[splat.instances.sourceRow[i]]) {
                return toast(`Some of these splats are already in "${dest.name}" (it is a duplicate).`);
            }
        }
        const n = splat.instances.numSelected;
        await getScene().commandQueue.enqueue((ctx) => ctx.apply(new MoveToLayerOp(splat, dest)));
        toast(`Moved ${n.toLocaleString()} splats to "${dest.name}". Ctrl+Z undoes.`);
    });
    const moveRow = h('div', 'si-move');
    moveRow.append(h('span', '', 'Move selection to'), target, toExisting);

    const list = h('div', 'si-layers');
    const showAll = button('Show all', () => splats().forEach((x) => (x.visible = true)));
    sL.append(row(newName), toNew, moveRow, list, row(showAll));

    const renderLayers = () => {
        const active = activeSplat(events);
        const all = splats();
        list.innerHTML = '';
        all.forEach((x) => {
            const item = h('div', `si-layer${x === active ? ' active' : ''}${x.visible ? '' : ' off'}`);
            const eye = button(x.visible ? '●' : '○', () => (x.visible = !x.visible), 'si-eye');
            eye.title = x.visible ? 'Hide this layer' : 'Show this layer';
            const name = button('', () => events.fire('selection', x), 'si-lname');
            name.innerHTML = `<span>${x.name.replace(/[&<>]/g, '')}</span><em>${x.instances.count.toLocaleString()}${x.instances.numSelected ? ` · ${x.instances.numSelected.toLocaleString()} sel` : ''}</em>`;
            name.title = 'Make this the active layer';
            const only = button('Only', () => all.forEach((y) => (y.visible = y === x)), 'si-only');
            item.append(eye, name, only);
            list.appendChild(item);
        });
        // move targets: other layers over the same scan data
        const keep = target.value;
        target.innerHTML = '';
        const options = active ? all.filter((x) => x !== active && x.resource === active.resource) : [];
        if (!options.length) {
            const o = document.createElement('option');
            o.textContent = active ? 'No other layer from this scan' : 'No active layer';
            o.value = '';
            target.appendChild(o);
        }
        options.forEach((x) => {
            const o = document.createElement('option');
            o.value = String(x.uid);
            o.textContent = x.name;
            target.appendChild(o);
        });
        if (options.some((x) => String(x.uid) === keep)) target.value = keep;
        toExisting.disabled = !options.length;
    };
    let pending = 0;
    const refresh = () => {
        cancelAnimationFrame(pending);
        pending = requestAnimationFrame(renderLayers);
    };
    ['scene.elementAdded', 'scene.elementRemoved', 'splat.visibility', 'splat.name', 'splat.stateChanged', 'selection.changed'].forEach((name) =>
        events.on(name, refresh)
    );

    const s3 = section(el, 'Recolour & opacity', 'Tint, temperature, saturation, brightness and transparency of the selection are on the Colours page.');
    s3.append(button('Open Colours', () => events.fire('dock.show', 'colors'), 'si-btn si-wide'));

    const s4 = section(
        el,
        'Reshape',
        'These rewrite the selected splats as a new layer (the originals are deleted, so Ctrl+Z on the old layer brings them back).'
    );
    const status = h('p', 'si-note');
    const rewrite = async (what: 'flatten' | 'matte') => {
        const splat = activeSplat(events);
        if (!splat) return toast('Select a layer first.');
        status.textContent = 'Reading splats…';
        const raw = await readRaw(splat);
        const idx = selectedIndices(raw);
        if (idx.length < (what === 'flatten' ? 3 : 1)) {
            status.textContent = '';
            return toast('Select some splats first (at least 3 to flatten).');
        }
        let note = '';
        if (what === 'flatten') {
            const plane = flattenToPlane(raw, idx);
            note = plane ? ` (rms off the plane was ${plane.rms.toPrecision(3)})` : '';
        }
        const rows = rowsOf(raw, idx);
        if (what === 'matte') rows.forEach((r) => (r.rest = undefined));
        const bytes = writePly(rows, what === 'matte' ? 0 : raw.nC);
        await editorApi()?.selection.delete(splat.uid);
        const name = `${baseName(splat.name)}_${what === 'flatten' ? 'flattened' : 'matte'}.ply`;
        await addLayer(events, bytes, name, splat);
        status.textContent = '';
        toast(`${idx.length.toLocaleString()} splats ${what === 'flatten' ? 'flattened onto a plane' : 'made matte'}${note} → new layer ${name}`);
    };
    s4.append(
        row(
            button('Flatten to plane', () => rewrite('flatten')),
            button('Remove view-dependence', () => rewrite('matte'))
        ),
        status
    );
};

// ---------------------------------------------------------------- Planar mesh

type Mesh = {
    regions: { idx: number[]; col: number[]; idCol: number[]; area: number; rms: number }[];
    edges: unknown[];
    corners: unknown[];
    cand: number;
    used: number;
    ms: number;
};

const buildMeshPage = (page: Container, events: Events) => {
    const el = page.dom;
    el.classList.add('si-page');
    let mesh: Mesh = null;
    let source: Splat = null;
    let meshLayer: Splat = null;
    let colourMode: 'splat' | 'ids' = 'splat';

    const s1 = section(
        el,
        'Planar mesh · TopoGS method',
        'Builds a structured planar model from the splats - planes, intersection edges and corners - and adds it as its own splat layer, so it shows in every view.'
    );
    const input = segmented(
        [
            ['all', 'All visible splats'],
            ['sel', 'Selected only']
        ],
        'all',
        () => undefined
    );
    let inputMode = 'all';
    input.wrap.addEventListener('click', (e) => {
        const b = (e.target as HTMLElement).closest('button');
        if (b) inputMode = b.dataset.v;
    });
    const bw = slider('Normal bandwidth', 4, 30, 1, 12, (v) => `${v}°`);
    const ptol = slider('Plane tolerance', 0.2, 5, 0.1, 1, (v) => `${v.toFixed(1)}%`);
    const cell = slider('Cell size', 0.5, 5, 0.1, 1.5, (v) => `${v.toFixed(1)}%`);
    const minPts = slider('Min region', 50, 5000, 50, 400, (v) => `${v}`);
    const adj = slider('Adjacency', 1, 8, 0.5, 3, (v) => `${v.toFixed(1)}×`);
    const status = h('p', 'si-note');
    const build = button('Build planar mesh', () => run(), 'si-btn si-go si-wide');
    s1.append(input.wrap, bw.wrap, ptol.wrap, cell.wrap, minPts.wrap, adj.wrap, build, status);

    const s2 = section(el, 'Show mesh');
    const edges = document.createElement('input');
    edges.type = 'checkbox';
    edges.checked = true;
    const edgesLabel = h('label', 'si-chk');
    edgesLabel.append(edges, document.createTextNode('Intersection edges & corners'));
    const colours = segmented(
        [
            ['splat', 'Splat colours'],
            ['ids', 'Plane colours']
        ],
        'splat',
        (v) => {
            colourMode = v;
            renderList();
            showLayer();
        }
    );
    edges.addEventListener('change', () => showLayer());
    const display = segmented(
        [
            ['overlay', 'Overlay'],
            ['only', 'Mesh only'],
            ['off', 'Off']
        ],
        'overlay',
        (v) => {
            if (meshLayer) meshLayer.visible = v !== 'off';
            if (source) source.visible = v !== 'only';
        }
    );
    s2.append(display.wrap, colours.wrap, edgesLabel);

    const s3 = section(el, 'Result');
    const stats = h('dl', 'si-dl');
    const list = h('div', 'si-planes');
    const dl1 = button('Download mesh (.obj + .mtl + structure.json)', () => {
        if (!mesh) return;
        download(`${baseName(source?.name)}_planar_mesh.zip`, zip(meshFiles(mesh)));
    }, 'si-btn si-wide');
    const dl2 = button('Download mesh as Gaussian splats (.ply)', () => {
        if (!mesh) return;
        const f = meshSplatFile(meshForLayer(), colourMode, baseName(source?.name));
        download(f.name, new Blob([f.data as BlobPart]));
    }, 'si-btn si-wide');
    s3.append(stats, list, dl1, dl2);
    s3.hidden = true;
    s2.hidden = true;

    const meshForLayer = () => (edges.checked ? mesh : { ...mesh, edges: [], corners: [] });

    const showLayer = async () => {
        if (!mesh || !source) return;
        if (meshLayer) {
            meshLayer.destroy();
            meshLayer = null;
        }
        const f = meshSplatFile(meshForLayer(), colourMode, baseName(source.name));
        meshLayer = await addLayer(events, f.data, f.name, source);
        if (meshLayer) meshLayer.visible = display.wrap.querySelector('.active')?.getAttribute('data-v') !== 'off';
    };

    const renderList = () => {
        if (!mesh) return;
        list.innerHTML = '';
        mesh.regions.slice(0, 80).forEach((r, k) => {
            const b = button('', () => {
                if (!source) return;
                events.fire('selection', source);
                selectIndices(getScene(), source, r.idx);
                toast(`Plane ${k + 1}: ${r.idx.length.toLocaleString()} splats selected`);
            }, 'si-plane');
            b.innerHTML = `<i style="background:${hex(colourMode === 'ids' ? r.idCol : r.col)}"></i><span>Plane ${k + 1} · ${r.idx.length.toLocaleString()} splats</span><em>${r.area.toFixed(2)} · rms ${r.rms.toFixed(3)}</em>`;
            list.appendChild(b);
        });
    };

    const run = async () => {
        const splat = activeSplat(events);
        if (!splat) return toast('Select a layer first.');
        if (meshLayer && splat === meshLayer) return toast('Select the scan layer, not the mesh layer.');
        build.disabled = true;
        const busy = busyText(status);
        try {
            await busy('Reading splats…');
            const raw = await readRaw(splat);
            // scene radius: 80th percentile distance from the median centre
            const step = Math.max(1, Math.floor(raw.n / 50000));
            const med = [0, 1, 2].map((k) => {
                const a: number[] = [];
                for (let i = 0; i < raw.n; i += step) a.push(raw.pos[3 * i + k]);
                a.sort((x, y) => x - y);
                return a[a.length >> 1] ?? 0;
            });
            const d: number[] = [];
            for (let i = 0; i < raw.n; i += step) d.push(Math.hypot(raw.pos[3 * i] - med[0], raw.pos[3 * i + 1] - med[1], raw.pos[3 * i + 2] - med[2]));
            d.sort((x, y) => x - y);
            const radius = d[Math.floor(d.length * 0.8)] || 1;
            const params = {
                bw: (bw.value * Math.PI) / 180,
                tol: (ptol.value / 100) * radius,
                cell: (cell.value / 100) * radius,
                minPts: minPts.value,
                adj: adj.value
            };
            mesh = (await buildMesh(raw, params, inputMode === 'sel', busy)) as unknown as Mesh;
            source = splat;
            const tot = mesh.regions.reduce((s, r) => s + (r.area || 0), 0);
            stats.innerHTML = [
                ['Planes', mesh.regions.length],
                ['Intersection edges', mesh.edges.length],
                ['Corners', mesh.corners.length],
                ['Input splats', mesh.cand.toLocaleString()],
                ['Explained by planes', `${((100 * mesh.used) / mesh.cand).toFixed(1)}%`],
                ['Total plane area', tot.toFixed(2)],
                ['Built in', `${(mesh.ms / 1000).toFixed(1)} s`]
            ]
                .map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`)
                .join('');
            renderList();
            s2.hidden = false;
            s3.hidden = false;
            await busy('Adding the mesh layer…');
            await showLayer();
            display.set('overlay');
            source.visible = true;
            status.textContent = `${mesh.regions.length} planes. Click a plane to select its splats.`;
        } catch (err) {
            status.textContent = (err as Error).message ?? String(err);
        } finally {
            build.disabled = false;
        }
    };

    // a removed layer is no longer ours
    events.on('scene.elementRemoved', (element: { type: string }) => {
        if (element === (meshLayer as unknown)) meshLayer = null;
        if (element === (source as unknown)) source = null;
    });

    return { build: run, hasMesh: () => !!meshLayer, show: () => display.set('overlay') };
};

// ---------------------------------------------------------------- Analyse

const buildAnalysePage = (page: Container, events: Events) => {
    const el = page.dom;
    el.classList.add('si-page');
    const head = section(el, 'Analyse the layer', 'Reconstruction statistics and colour analysis of the selected layer.');
    const status = h('p', 'si-note');
    const body = h('div', 'si-analysis');
    let analysed: Splat = null;
    let redraw: () => void = null;
    const run = async () => {
        const splat = activeSplat(events);
        if (!splat) {
            status.textContent = 'Select a layer first.';
            return;
        }
        status.textContent = 'Analysing…';
        await new Promise((r) => setTimeout(r, 25));
        const raw = await readRaw(splat);
        const result = analyse(raw);
        redraw = renderAnalysis(body, result, splat.name);
        analysed = splat;
        status.textContent = '';
    };
    head.append(button('Analyse selected layer', run, 'si-btn si-go si-wide'), status);
    el.appendChild(body);
    new ResizeObserver(() => redraw?.()).observe(body);
    return {
        // run on first show, or when the layer changed
        onShow: () => {
            const splat = activeSplat(events);
            if (splat && splat !== analysed) run();
        }
    };
};

// ---------------------------------------------------------------- View options

const buildViewPage = (page: Container, events: Events) => {
    const el = page.dom;
    el.classList.add('si-page');

    const s0 = section(el, 'Layout');
    const layout = segmented(
        [
            ['quad', 'Four views'],
            ['single', 'Single view']
        ],
        'quad',
        (v) => events.fire('view.setLayout', v)
    );
    events.on('view.layout', (v: 'quad' | 'single') => layout.set(v));
    s0.append(layout.wrap);

    const s1 = section(el, 'Depth map', 'Near is white (or red), far is dark (or blue). The range follows the view.');
    const cmap = segmented(
        [
            ['0', 'Greyscale'],
            ['1', 'Turbo']
        ],
        '0',
        (v) => events.fire('view.setDepthColormap', Number(v))
    );
    s1.append(cmap.wrap);

    const s2 = section(el, 'Detail heat map');
    const metricNote = h('p', 'si-note');
    const notes = [
        'Splat size: small splats, where training refined most, run hot; large ones covering broad areas run cool.',
        'Elongation: longest over middle axis. Hot splats are stretched needles, a sign of under-constrained or poorly seen areas.'
    ];
    const metric = segmented(
        [
            ['0', 'Detail (size)'],
            ['1', 'Elongation']
        ],
        '0',
        (v) => {
            events.fire('view.setHeatMetric', Number(v));
            metricNote.textContent = notes[Number(v)];
        }
    );
    metricNote.textContent = notes[0];
    const hide = slider('Hide below', 0, 0.95, 0.01, 0, (v) => v.toFixed(2));
    hide.input.addEventListener('input', () => events.fire('view.setDetailThreshold', hide.value));
    events.on('view.detailThreshold', (v: number) => {
        hide.input.value = String(v);
        (hide.wrap.querySelector('output') as HTMLElement).textContent = v.toFixed(2);
    });
    s2.append(metric.wrap, metricNote, hide.wrap);

    const s3 = section(
        el,
        'View-dependent colour',
        'Spherical-harmonic bands used for colour. Base is the view-averaged colour; higher bands add the colour that changes as you orbit.'
    );
    const bands = segmented(
        [
            ['0', 'Base'],
            ['1', '1'],
            ['2', '2'],
            ['3', '3'],
            ['4', '4']
        ],
        '3',
        (v) => events.fire('view.setBands', Number(v))
    );
    events.on('view.bands', (v: number) => bands.set(String(v) as '0'));
    s3.append(bands.wrap);

    const s4 = section(el, 'Display');
    const scale = slider('Splat scale', 0.1, 3, 0.01, 1, (v) => v.toFixed(2));
    scale.input.addEventListener('input', () => events.fire('view.setSplatScale', scale.value));
    events.on('view.splatScale', (v: number) => {
        scale.input.value = String(v);
        (scale.wrap.querySelector('output') as HTMLElement).textContent = v.toFixed(2);
    });
    const turn = (axis: 'x' | 'z', deg: number) => () => {
        const splat = activeSplat(events);
        const editor = (window as unknown as { editor?: { transform: (...a: unknown[]) => Promise<unknown> } }).editor;
        if (!splat || !editor) return toast('Select a layer first.');
        editor.transform(splat.uid, 'layer', {
            rotate: new Quat().setFromEulerAngles(axis === 'x' ? deg : 0, 0, axis === 'z' ? deg : 0)
        });
    };
    s4.append(
        scale.wrap,
        h('p', 'si-note', 'Up axis: turn the layer 90° (Ctrl+Z undoes).'),
        row(button('Turn about X', turn('x', -90)), button('Turn about Z', turn('z', 90))),
        row(button('Reset camera', () => events.fire('camera.reset')), button('Frame scene', () => events.fire('camera.focus')))
    );
};

// ---------------------------------------------------------------- Theory

const buildTheoryPage = (page: Container) => {
    const el = page.dom;
    el.classList.add('si-page');

    // the reading overlay, created once
    const style = document.createElement('style');
    style.textContent = THEORY_CSS;
    document.head.appendChild(style);
    const overlay = h('div');
    overlay.id = 'si-theory';
    overlay.hidden = true;
    const panel = h('div', 'si-theory-panel');
    const close = button('Close', () => (overlay.hidden = true), 'si-theory-close');
    const body = h('div', 'si-theory-body');
    body.innerHTML = THEORY_HTML;
    panel.append(close, body);
    overlay.appendChild(panel);
    document.body.appendChild(overlay);
    ['pointerdown', 'wheel', 'keydown'].forEach((name) => overlay.addEventListener(name, (e) => e.stopPropagation()));
    overlay.addEventListener('click', (e) => {
        const t = e.target as HTMLElement;
        if (t === overlay) overlay.hidden = true;
        const jump = t.closest('[data-jump]') as HTMLElement;
        if (jump) {
            e.preventDefault();
            body.querySelector(`#${jump.dataset.jump}`)?.scrollIntoView({ behavior: 'smooth' });
        }
        if (t.closest('[data-close]')) {
            e.preventDefault();
            overlay.hidden = true;
        }
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !overlay.hidden) overlay.hidden = true;
    });

    const open = (id?: string) => {
        overlay.hidden = false;
        if (id) requestAnimationFrame(() => body.querySelector(`#${id}`)?.scrollIntoView());
        else panel.scrollTop = 0;
    };

    const s = section(
        el,
        'Theory',
        'Background for the tools: what each view shows, how the planar mesher turns splats into planes, and design moves after Michael Young.'
    );
    s.append(
        button('Read the theory', () => open(), 'si-btn si-go si-wide'),
        button('Four ways to read the same splats', () => open('m-views'), 'si-btn si-wide si-left'),
        button('Planar meshing (TopoGS)', () => open('m-mesh'), 'si-btn si-wide si-left'),
        button('After Michael Young', () => open('m-young'), 'si-btn si-wide si-left'),
        button('References', () => open('m-refs'), 'si-btn si-wide si-left')
    );
};

export { buildSelectPage, buildMeshPage, buildAnalysePage, buildViewPage, buildTheoryPage };
