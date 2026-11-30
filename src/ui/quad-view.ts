import { Container } from '@playcanvas/pcui';

import type { Events } from '../events';
import { QUAD_MODES } from '../inspect';

const LABELS: Record<string, string> = {
    off: 'Colour (view-dependent)',
    depth: 'Depth',
    normals: 'Normals',
    detail: 'Detail heat map'
};

// The four-view layout: a 2x2 grid laid over the viewport canvas. Each
// quadrant is a 2d canvas that receives a copy of the frame rendered with its
// colouring (inspect.ts cycles the colourings frame by frame). Pointer events
// pass through to the viewport, so orbit, pan and zoom work anywhere; a
// quadrant's label switches to that view alone.
class QuadView extends Container {
    constructor(events: Events, args = {}) {
        super({ ...args, id: 'quad-view' });

        const modes = QUAD_MODES;
        const cells = modes.map((mode) => {
            const cell = document.createElement('div');
            cell.className = 'quad-cell';
            const canvas = document.createElement('canvas');
            const label = document.createElement('button');
            label.type = 'button';
            label.className = 'quad-label';
            label.textContent = LABELS[mode] ?? mode;
            label.title = 'Show this view alone';
            label.addEventListener('pointerdown', (e) => e.stopPropagation());
            label.addEventListener('click', () => {
                events.fire('view.setInspect', mode);
                events.fire('view.setLayout', 'single');
            });
            cell.appendChild(canvas);
            cell.appendChild(label);
            this.dom.appendChild(cell);
            return { canvas, ctx: canvas.getContext('2d') };
        });

        events.on('view.quadFrame', (index: number, source: HTMLCanvasElement) => {
            const cell = cells[index];
            if (!cell || !source.width || !source.height) return;
            const w = Math.max(1, Math.round(source.width / 2));
            const h = Math.max(1, Math.round(source.height / 2));
            if (cell.canvas.width !== w || cell.canvas.height !== h) {
                cell.canvas.width = w;
                cell.canvas.height = h;
            }
            // the viewport canvas is partly transparent (the grid and overlays
            // blend over a cleared background), so wipe the quadrant first or
            // each copy lands on the last and moving lines leave trails
            cell.ctx.globalCompositeOperation = 'copy';
            cell.ctx.fillStyle = '#1a1b1e';
            cell.ctx.fillRect(0, 0, w, h);
            cell.ctx.globalCompositeOperation = 'source-over';
            cell.ctx.drawImage(source, 0, 0, source.width, source.height, 0, 0, w, h);
        });

        const setLayout = (layout: string) => {
            this.hidden = layout !== 'quad';
            document.body.classList.toggle('quad-layout', layout === 'quad');
        };
        setLayout('quad');
        events.on('view.layout', setLayout);
    }
}

export { QuadView };
