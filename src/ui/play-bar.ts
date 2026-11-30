import { Container } from '@playcanvas/pcui';
import { Quat } from 'playcanvas';

import type { Events } from '../events';
import type { Splat } from '../splat';

type Experiment = { id: string; label: string; disabled?: string };
type Group = { title: string; text: string; tries: Experiment[] };

// the experiments of Splat Inspector's "Playing with splats" bar, after
// Michael Young's Reality Modeled After Images
const GROUPS: Group[] = [
    {
        title: 'Resolution → realism and abstraction',
        text: 'Dissolve the scene by detail, or enlarge every splat into a brushstroke.',
        tries: [
            { id: 'dissolve', label: 'Dissolve by detail' },
            { id: 'brush', label: 'Brushstrokes' }
        ]
    },
    {
        title: 'Figure and ground → marks without contours',
        text: 'Take a "figure" by orientation, or by colour across separate objects.',
        tries: [
            { id: 'normals', label: 'Pick by orientation' },
            { id: 'colourpick', label: 'Pick by colour' }
        ]
    },
    {
        title: 'The seam → montage-entourage',
        text: 'Set the hard planar model inside the soft cloud of splats.',
        tries: [
            { id: 'seam', label: 'Overlay the planar mesh' }
        ]
    },
    {
        title: 'Depth → the strangeness of depth',
        text: 'See depth as a blended approximation, or turn the whole scan against gravity.',
        tries: [
            { id: 'depth', label: 'Depth view' },
            { id: 'turn', label: 'Turn the room' }
        ]
    },
    {
        title: 'View-dependent colour → images, not objects',
        text: 'Compare the view-averaged object with the view-dependent image.',
        tries: [
            { id: 'object', label: 'Base colour only' },
            { id: 'image', label: 'Full view-dependent colour' }
        ]
    }
];

// The "Playing with splats" bar: a column on the left of the viewport. Each
// button sets the view up for one experiment and says what to do next.
class PlayBar extends Container {
    constructor(events: Events, args = {}) {
        super({ ...args, id: 'play-bar' });

        ['pointerdown', 'pointerup', 'pointermove', 'wheel', 'dblclick'].forEach((eventName) => {
            this.dom.addEventListener(eventName, (event: Event) => event.stopPropagation());
        });

        const head = document.createElement('div');
        head.className = 'play-head';
        const title = document.createElement('b');
        title.textContent = 'Playing with splats';
        const hide = document.createElement('button');
        hide.type = 'button';
        hide.textContent = 'Hide';
        hide.setAttribute('aria-label', 'Hide the Playing with splats bar');
        head.append(title, hide);
        this.dom.appendChild(head);

        const note = document.createElement('p');
        note.className = 'play-note';
        note.textContent =
            'Experiments after Michael Young. Each button sets up the view; reopen this bar from the View tab.';
        this.dom.appendChild(note);

        GROUPS.forEach((group) => {
            const g = document.createElement('div');
            g.className = 'play-group';
            const h = document.createElement('h4');
            h.textContent = group.title;
            const p = document.createElement('p');
            p.textContent = group.text;
            const tries = document.createElement('div');
            tries.className = 'play-tries';
            group.tries.forEach((t) => {
                const b = document.createElement('button');
                b.type = 'button';
                b.textContent = t.label;
                b.dataset.try = t.id;
                if (t.disabled) {
                    b.disabled = true;
                    b.title = t.disabled;
                }
                tries.appendChild(b);
            });
            g.append(h, p, tries);
            this.dom.appendChild(g);
        });

        // a short message over the viewport
        const toastEl = document.createElement('div');
        toastEl.id = 'play-toast';
        document.body.appendChild(toastEl);
        let toastTimer: ReturnType<typeof setTimeout> = null;
        const toast = (text: string) => {
            toastEl.textContent = text;
            toastEl.classList.add('on');
            clearTimeout(toastTimer);
            toastTimer = setTimeout(() => toastEl.classList.remove('on'), 4500);
        };

        const single = (mode: string) => {
            events.fire('view.setInspect', mode);
            events.fire('view.setLayout', 'single');
        };

        this.dom.addEventListener('click', (e) => {
            const b = (e.target as HTMLElement).closest('button[data-try]') as HTMLButtonElement;
            if (!b || b.disabled) return;
            switch (b.dataset.try) {
                case 'dissolve':
                    single('detail');
                    events.fire('view.setDetailThreshold', 0.5);
                    toast('Detail heat map: splats below detail 0.5 hidden. Drag "Hide below" in the View tab to dissolve further.');
                    break;
                case 'brush': {
                    const on = (events.invoke('view.splatScale') as number) === 1;
                    single('off');
                    events.fire('view.setSplatScale', on ? 1.5 : 1);
                    toast(on
                        ? 'Splat scale 1.5: every Gaussian enlarged into a brushstroke. Press again to restore.'
                        : 'Splat scale back to 1.');
                    break;
                }
                case 'normals':
                    single('normals');
                    if (events.invoke('tool.active') !== 'valueSelection') events.fire('tool.valueSelection');
                    toast('Click any splat to select everything facing the same way. Shift adds, Ctrl removes.');
                    break;
                case 'colourpick':
                    single('off');
                    if (events.invoke('tool.active') !== 'valueSelection') events.fire('tool.valueSelection');
                    toast('Click a splat to select that colour everywhere, across separate objects.');
                    break;
                case 'seam':
                    single('off');
                    events.fire('dock.show', 'mesh');
                    toast('Building the planar mesh: it is added as its own layer over the splats.');
                    events.invoke('planarMesh.build');
                    break;
                case 'depth':
                    single('depth');
                    toast('Depth: near white, far dark.');
                    break;
                case 'turn': {
                    const splat = events.invoke('selection') as Splat;
                    const editor = (window as unknown as { editor?: { transform: (...a: unknown[]) => Promise<unknown> } }).editor;
                    if (!splat || !editor) {
                        toast('Load a splat first.');
                        break;
                    }
                    single('off');
                    editor.transform(splat.uid, 'layer', { rotate: new Quat().setFromEulerAngles(-90, 0, 0) });
                    toast('The room is turned 90°: is it the object, the model or the room? Ctrl+Z undoes it.');
                    break;
                }
                case 'object':
                    single('off');
                    events.fire('view.setBands', 0);
                    toast('Base colour only: the view-averaged "object".');
                    break;
                case 'image':
                    single('off');
                    events.fire('view.setBands', 4);
                    toast('Full view-dependent colour: the "image".');
                    break;
            }
        });

        const brush = this.dom.querySelector('button[data-try="brush"]');
        events.on('view.splatScale', (v: number) => brush?.classList.toggle('active', v !== 1));

        const setVisible = (visible: boolean) => {
            this.hidden = !visible;
            try {
                localStorage.setItem('si-play', visible ? '1' : '0');
            } catch {
                // storage unavailable
            }
            events.fire('playBar.visible', visible);
        };
        hide.addEventListener('click', () => setVisible(false));
        events.on('playBar.toggle', () => setVisible(this.hidden));

        let pref: string = null;
        try {
            pref = localStorage.getItem('si-play');
        } catch {
            // storage unavailable
        }
        // start shown on wide screens unless hidden before
        setTimeout(() => setVisible(pref ? pref === '1' : window.innerWidth >= 1200));
    }
}

export { PlayBar };
