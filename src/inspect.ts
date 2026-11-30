// Inspect views (Splat Inspector fork): live analysis colourings of the
// viewport. They reuse the projector's analysis branch (Scene.viewOverride
// modes) and add 'depth' (greyscale, near = white), 'normals' (each splat's
// shortest axis in camera space as RGB) and 'detail' (a heat map of splat
// size: small splats, where training refined most, run hot). The live mode is
// kept in Scene.inspectOverride, so render_view's temporary viewOverride still
// wins while it renders and the live mode returns afterwards.
//
// Four views: the projector renders one colouring per pass, so each frame
// the scene renders is followed by three more renders with the other
// colourings, and each is copied into its quadrant (QuadView, ui/quad-view.ts).
import { ElementType } from './element';
import type { Events } from './events';
import type { Scene, ViewOverride } from './scene';
import type { Splat } from './splat';
import { PROP_MODE } from './splat-properties';

type InspectMode = 'off' | 'depth' | 'normals' | 'detail' | 'shaded' | 'size' | 'opacity' | 'distance';
type ViewLayout = 'single' | 'quad';

const INSPECT_MODES: InspectMode[] = ['off', 'depth', 'normals', 'detail', 'shaded', 'size', 'opacity', 'distance'];

// the four views, in quadrant order: top left, top right, bottom left, bottom right
const QUAD_MODES: InspectMode[] = ['off', 'depth', 'normals', 'detail'];

// property-coloured modes: which histogram property they map, and whether the
// range depends on the camera (and so is re-measured as the view moves)
const PROPERTY: Partial<Record<InspectMode, { prop: string; viewDependent: boolean }>> = {
    depth: { prop: 'camera-depth', viewDependent: true },
    size: { prop: 'surface-area', viewDependent: false },
    opacity: { prop: 'opacity', viewDependent: false },
    distance: { prop: 'distance', viewDependent: false }
};

const NUM_BINS = 256;

const registerInspectEvents = (events: Events, scene: Scene) => {
    let mode: InspectMode = 'off';
    let layout: ViewLayout = 'quad';
    let detailThreshold = 0;
    // depth colour map (0 greyscale, 1 turbo) and heat metric (0 size, 1 elongation)
    let depthColormap = 0;
    let heatMetric = 0;

    // measured ranges, by mode
    const ranges = new Map<InspectMode, [number, number]>();
    let measuring = false;
    let lastView = '';

    const splats = () => (scene.getElementsByType(ElementType.splat) as Splat[]).filter((s) => s.visible);

    const histogramOptions = () => {
        const frame = scene.camera.captureFrame();
        return (splat: Splat) => ({
            entityMatrix: splat.worldTransform.clone(),
            viewMatrix: frame.view,
            viewProjection: frame.projection.clone().mul(frame.view),
            cameraPos: frame.position
        });
    };

    // the histogram's min/max over every visible layer
    const measure = async (prop: string): Promise<[number, number] | null> => {
        const options = histogramOptions();
        let range: [number, number] = null;
        for (const splat of splats()) {
            const h = await scene.dataProcessor.calcHistogram(splat, PROP_MODE[prop], options(splat));
            if (h.numValues) range = range ? [Math.min(range[0], h.min), Math.max(range[1], h.max)] : [h.min, h.max];
        }
        if (range && range[0] === range[1]) range[1] = range[0] + 1e-6;
        return range;
    };

    // percentiles of a property over every visible layer, refined by
    // re-binning the bin that holds the target a few times (the histogram
    // bins are equal-width, and splat sizes have a long tail)
    const percentiles = async (prop: string, qs: number[]): Promise<number[] | null> => {
        const options = histogramOptions();
        const layers = splats();
        const full = await measure(prop);
        if (!full) return null;
        const binsOver = async (range: [number, number]) => {
            const sum = new Float64Array(NUM_BINS);
            for (const splat of layers) {
                const h = await scene.dataProcessor.calcHistogram(splat, PROP_MODE[prop], options(splat), range);
                for (let i = 0; i < NUM_BINS; i++) sum[i] += h.selected[i] + h.unselected[i];
            }
            return sum;
        };
        const first = await binsOver(full);
        const total = first.reduce((a, b) => a + b, 0);
        if (!total) return null;
        const out: number[] = [];
        for (const q of qs) {
            let lo = full[0];
            let hi = full[1];
            let below = 0;
            let bins = first;
            for (let iter = 0; iter < 4; iter++) {
                const target = q * total;
                const width = (hi - lo) / NUM_BINS;
                let acc = below;
                let k = 0;
                while (k < NUM_BINS - 1 && acc + bins[k] < target) acc += bins[k++];
                below = acc;
                lo += k * width;
                hi = lo + width;
                if (width <= Math.abs(lo) * 1e-6 + 1e-30) break;
                if (iter < 3) bins = await binsOver([lo, hi]);
            }
            out.push((lo + hi) / 2);
        }
        return out;
    };

    const measureDetail = async () => {
        // log surface area (sum of squared axis scales), 2nd to 98th percentile
        const p = await percentiles('surface-area', [0.02, 0.98]);
        if (!p) return;
        let lo = Math.log(Math.max(p[0], 1e-30));
        let hi = Math.log(Math.max(p[1], 1e-30));
        // every splat the same size: show them all mid-scale
        if (hi - lo < 1e-3) {
            lo -= 1;
            hi += 1;
        }
        ranges.set('detail', [lo, hi]);
    };

    const overrideFor = (m: InspectMode): ViewOverride | null => {
        switch (m) {
            case 'off':
                return null;
            case 'normals':
                return { mode: 'normals' };
            case 'shaded':
                return { mode: 'shaded' };
            case 'depth':
                return { mode: 'depth', range: ranges.get('depth') ?? [0, 1], color: [0, depthColormap, 0, 0] };
            case 'detail':
                return {
                    mode: 'detail',
                    range: heatMetric === 1 ? [0, Math.log(8)] : (ranges.get('detail') ?? [-10, 0]),
                    color: [detailThreshold, heatMetric, 0, 0]
                };
            default:
                return { mode: 'property', prop: PROP_MODE[PROPERTY[m].prop], range: ranges.get(m) ?? [0, 1] };
        }
    };

    // the modes currently on screen
    const shownModes = () => (layout === 'quad' ? QUAD_MODES : [mode]);

    // four-view state: a frame rendered by the scene, and whether the extra
    // renders for the other three views are running
    let rendered = false;
    let extra = false;

    // the scene's own frame always renders the first view (colour), so image
    // and video exports taken in the four-view layout are in colour
    const applyOverride = () => {
        scene.inspectOverride = overrideFor(layout === 'quad' ? QUAD_MODES[0] : mode);
    };

    // a change every view must show: render again
    const refresh = () => {
        applyOverride();
        scene.forceRender = true;
    };

    // (re)measure the ranges the shown modes need, then redraw
    const remeasure = async (only?: (m: InspectMode) => boolean) => {
        if (measuring) return;
        measuring = true;
        try {
            for (const m of shownModes()) {
                if (only && !only(m)) continue;
                if (m === 'detail') await measureDetail();
                else if (PROPERTY[m]) {
                    const range = await measure(PROPERTY[m].prop);
                    if (range) ranges.set(m, range);
                }
            }
        } finally {
            measuring = false;
        }
        refresh();
    };

    events.function('view.inspect', () => mode);
    events.function('view.inspectModes', () => INSPECT_MODES);
    events.function('view.layout', () => layout);
    events.function('view.quadModes', () => QUAD_MODES);
    events.function('view.detailThreshold', () => detailThreshold);
    // a measured range, for select-by-value tolerances
    events.function('view.rangeOf', (m: InspectMode) => ranges.get(m));

    events.on('view.setInspect', (value: InspectMode) => {
        if (!INSPECT_MODES.includes(value) || value === mode) return;
        mode = value;
        lastView = '';
        refresh();
        remeasure();
        events.fire('view.inspect', mode);
    });

    events.on('view.setLayout', (value: ViewLayout) => {
        if (value !== 'single' && value !== 'quad') return;
        if (value === layout) return;
        layout = value;
        lastView = '';
        refresh();
        remeasure();
        events.fire('view.layout', layout);
    });

    events.on('view.setDetailThreshold', (value: number) => {
        detailThreshold = Math.max(0, Math.min(0.99, value));
        refresh();
        events.fire('view.detailThreshold', detailThreshold);
    });

    events.function('view.depthColormap', () => depthColormap);
    events.on('view.setDepthColormap', (value: number) => {
        depthColormap = value ? 1 : 0;
        refresh();
        events.fire('view.depthColormap', depthColormap);
    });
    events.function('view.heatMetric', () => heatMetric);
    events.on('view.setHeatMetric', (value: number) => {
        heatMetric = value ? 1 : 0;
        refresh();
        events.fire('view.heatMetric', heatMetric);
    });

    // display-only splat enlargement (Playing with splats: brushstrokes)
    events.function('view.splatScale', () => scene.splatScale);
    events.on('view.setSplatScale', (value: number) => {
        scene.splatScale = Math.max(0.05, Math.min(10, value));
        refresh();
        events.fire('view.splatScale', scene.splatScale);
    });

    // camera-dependent ranges (depth) follow the view once it settles
    setInterval(() => {
        if (measuring || !shownModes().some((m) => PROPERTY[m]?.viewDependent)) return;
        const frame = scene.camera.captureFrame();
        const key = Array.from(frame.view.data, (v) => v.toFixed(4)).join(',');
        if (key !== lastView) {
            lastView = key;
            remeasure((m) => !!PROPERTY[m]?.viewDependent);
        }
    }, 400);

    // edits change sizes, opacities and positions: refresh the ranges
    events.on('edit.apply', () => remeasure());
    let pending: ReturnType<typeof setTimeout> = null;
    const remeasureSoon = () => {
        clearTimeout(pending);
        pending = setTimeout(() => remeasure(), 300);
    };
    events.on('scene.elementAdded', remeasureSoon);
    events.on('scene.elementRemoved', remeasureSoon);
    events.on('scene.boundChanged', remeasureSoon);

    // the four views. Once the scene's frame (the colour view) has been
    // submitted, it is copied into its quadrant, then the other three views
    // are rendered straight away with their colourings and copied in turn, so
    // all four move together. Within one task the canvas keeps the same
    // swap-chain texture, so each copy reads the render just submitted.
    scene.app.on('postrender', () => {
        if (!extra) rendered = true;
    });
    scene.app.on('frameend', () => {
        if (!rendered) return;
        rendered = false;
        if (layout !== 'quad' || scene.lockedRenderMode) return;

        events.fire('view.quadFrame', 0, scene.canvas);
        extra = true;
        try {
            for (let i = 1; i < QUAD_MODES.length; i++) {
                scene.inspectOverride = overrideFor(QUAD_MODES[i]);
                scene.app.render();
                events.fire('view.quadFrame', i, scene.canvas);
            }
        } finally {
            extra = false;
            applyOverride();
        }
    });

    refresh();
    events.fire('view.layout', layout);
    events.fire('view.inspect', mode);
};

export { registerInspectEvents, INSPECT_MODES, QUAD_MODES };
export type { InspectMode, ViewLayout };
