import { Container } from '@playcanvas/pcui';
import type { Element } from '@playcanvas/pcui';

import type { Events } from '../events';

type Choice = { label: string; layout: 'quad' | 'single'; mode?: string };

const MAIN: Choice[] = [
    { label: 'Four views', layout: 'quad' },
    { label: 'Colour', layout: 'single', mode: 'off' },
    { label: 'Depth', layout: 'single', mode: 'depth' },
    { label: 'Normals', layout: 'single', mode: 'normals' },
    { label: 'Detail heat map', layout: 'single', mode: 'detail' }
];

const MORE: Choice[] = [
    { label: 'Shaded', layout: 'single', mode: 'shaded' },
    { label: 'Size', layout: 'single', mode: 'size' },
    { label: 'Opacity', layout: 'single', mode: 'opacity' },
    { label: 'Distance', layout: 'single', mode: 'distance' }
];

// The permanent View tab in the top-right corner: switch between the four-view
// layout and any single view, as in Splat Inspector.
class ViewTab extends Container {
    constructor(events: Events, modeToolbar: Element, args = {}) {
        super({ ...args, id: 'view-tab' });

        ['pointerdown', 'pointerup', 'pointermove', 'wheel', 'dblclick'].forEach((eventName) => {
            this.dom.addEventListener(eventName, (event: Event) => event.stopPropagation());
        });

        const head = document.createElement('div');
        head.className = 'view-tab-head';
        head.textContent = 'View';
        const collapse = document.createElement('button');
        collapse.type = 'button';
        collapse.className = 'view-tab-collapse';
        collapse.setAttribute('aria-label', 'Collapse the View tab');
        collapse.textContent = '–';
        head.appendChild(collapse);
        this.dom.appendChild(head);

        const body = document.createElement('div');
        body.className = 'view-tab-body';
        this.dom.appendChild(body);

        const buttons: { el: HTMLButtonElement; choice: Choice }[] = [];
        const addGroup = (choices: Choice[], cls: string) => {
            const group = document.createElement('div');
            group.className = cls;
            choices.forEach((choice) => {
                const el = document.createElement('button');
                el.type = 'button';
                el.textContent = choice.label;
                el.addEventListener('click', () => {
                    if (choice.mode) events.fire('view.setInspect', choice.mode);
                    events.fire('view.setLayout', choice.layout);
                });
                group.appendChild(el);
                buttons.push({ el, choice });
            });
            body.appendChild(group);
        };
        addGroup(MAIN, 'view-tab-seg');
        const moreLabel = document.createElement('div');
        moreLabel.className = 'view-tab-sub';
        moreLabel.textContent = 'More';
        body.appendChild(moreLabel);
        addGroup(MORE, 'view-tab-more');

        // detail heat map: hide splats below a detail level (dissolve)
        const detailRow = document.createElement('label');
        detailRow.className = 'view-tab-range';
        const detailText = document.createElement('span');
        detailText.textContent = 'Hide below';
        const slider = document.createElement('input');
        slider.type = 'range';
        slider.min = '0';
        slider.max = '0.95';
        slider.step = '0.01';
        slider.value = '0';
        const out = document.createElement('output');
        out.textContent = Number(slider.value).toFixed(2);
        slider.addEventListener('input', () => events.fire('view.setDetailThreshold', Number(slider.value)));
        detailRow.append(detailText, slider, out);
        body.appendChild(detailRow);

        const legend = document.createElement('div');
        legend.className = 'view-tab-legend';
        legend.innerHTML = '<i></i><span>coarse</span><span>fine</span>';
        body.appendChild(legend);

        // brushstrokes: display-only splat scale
        const scaleRow = document.createElement('label');
        scaleRow.className = 'view-tab-range';
        const scaleText = document.createElement('span');
        scaleText.textContent = 'Splat scale';
        const scale = document.createElement('input');
        scale.type = 'range';
        scale.min = '0.2';
        scale.max = '3';
        scale.step = '0.05';
        scale.value = '1';
        const scaleOut = document.createElement('output');
        scaleOut.textContent = Number(scale.value).toFixed(2);
        scale.addEventListener('input', () => events.fire('view.setSplatScale', Number(scale.value)));
        scaleRow.append(scaleText, scale, scaleOut);
        body.appendChild(scaleRow);

        // the splat display modes (centres, rings, ...) sit in the tab too
        const displayLabel = document.createElement('div');
        displayLabel.className = 'view-tab-sub';
        displayLabel.textContent = 'Display';
        body.appendChild(displayLabel);
        body.appendChild(modeToolbar.dom);

        const play = document.createElement('button');
        play.type = 'button';
        play.className = 'view-tab-play';
        play.textContent = 'Playing with splats';
        play.addEventListener('click', () => events.fire('playBar.toggle'));
        body.appendChild(play);

        let layout = 'quad';
        let mode = 'off';
        const sync = () => {
            buttons.forEach(({ el, choice }) => {
                const on = choice.layout === 'quad' ? layout === 'quad' : layout === 'single' && choice.mode === mode;
                el.classList.toggle('active', on);
                el.setAttribute('aria-pressed', String(on));
            });
            const detailShown = layout === 'quad' || mode === 'detail';
            detailRow.hidden = !detailShown;
            legend.hidden = !detailShown;
        };
        sync();
        events.on('view.layout', (value: string) => {
            layout = value;
            sync();
        });
        events.on('view.inspect', (value: string) => {
            mode = value;
            sync();
        });
        events.on('view.detailThreshold', (v: number) => {
            slider.value = String(v);
            out.textContent = v.toFixed(2);
        });
        events.on('view.splatScale', (v: number) => {
            scale.value = String(v);
            scaleOut.textContent = v.toFixed(2);
        });
        events.on('playBar.visible', (v: boolean) => play.classList.toggle('active', v));

        collapse.addEventListener('click', () => {
            const collapsed = !this.class.contains('collapsed');
            this.class[collapsed ? 'add' : 'remove']('collapsed');
            collapse.textContent = collapsed ? '+' : '–';
        });
    }
}

export { ViewTab };
