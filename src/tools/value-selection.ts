import { Container, Label, NumericInput } from '@playcanvas/pcui';

import type { Events } from '../events';
import { opFromModifiers } from '../select-op';

type NormalizedPoint = { x: number; y: number };

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

// what a click picks by, for the view it lands in
const BY_VIEW: Record<string, string> = {
    off: 'colour',
    depth: 'depth',
    normals: 'facing direction',
    shaded: 'facing direction',
    detail: 'detail (size)',
    size: 'detail (size)',
    opacity: 'opacity',
    distance: 'distance from origin'
};

// Select by value (Splat Inspector's Pick value): click a splat in any view
// and every splat with a similar value in that view is selected - its colour,
// its depth, its facing direction or its detail. In the four-view layout the
// quadrant clicked decides which. Shift adds, Ctrl removes.
class ValueSelection {
    activate: () => void;
    deactivate: () => void;

    constructor(events: Events, parent: HTMLElement, canvasContainer: Container) {
        let pointerId: number | null = null;
        let finishing = false;
        let tolerance = 0.15;

        const selectToolbar = new Container({
            class: 'select-toolbar',
            hidden: true
        });

        selectToolbar.dom.addEventListener('pointerdown', (event) => {
            event.stopPropagation();
        });

        const hint = new Label({ class: 'value-select-hint', text: 'Click a splat in any view' });
        const toleranceInput = new NumericInput({
            value: tolerance,
            placeholder: 'Tolerance',
            width: 110,
            precision: 2,
            step: 0.01,
            min: 0,
            max: 1
        });
        toleranceInput.dom.title = 'Tolerance: how similar a value must be to be selected (0 = identical, 1 = everything)';

        selectToolbar.append(hint);
        selectToolbar.append(toleranceInput);
        canvasContainer.append(selectToolbar);

        // the default op for an unmodified click (the Select & edit page's
        // Replace / Add / Subtract); Shift and Ctrl still override it
        let defaultOp: 'set' | 'add' | 'remove' = 'set';

        toleranceInput.on('change', () => {
            tolerance = clamp01(toleranceInput.value ?? tolerance);
            events.fire('valueSelection.tolerance', tolerance);
        });
        events.on('valueSelection.setTolerance', (value: number) => {
            toleranceInput.value = clamp01(value);
        });
        events.on('valueSelection.setOp', (op: 'set' | 'add' | 'remove') => {
            defaultOp = op;
        });

        const toNormalizedPoint = (event: PointerEvent): NormalizedPoint => {
            const width = parent.clientWidth || 1;
            const height = parent.clientHeight || 1;
            return {
                x: clamp01(event.offsetX / width),
                y: clamp01(event.offsetY / height)
            };
        };

        // the view under the pointer, for the hint
        const viewAt = (point: NormalizedPoint) => {
            if (events.invoke('view.layout') === 'quad') {
                const modes = events.invoke('view.quadModes') as string[];
                return modes[(point.y < 0.5 ? 0 : 2) + (point.x < 0.5 ? 0 : 1)];
            }
            return events.invoke('view.inspect') as string;
        };

        const resetPointer = () => {
            if (pointerId !== null) {
                parent.releasePointerCapture(pointerId);
                pointerId = null;
            }
        };

        const pointerdown = (event: PointerEvent) => {
            if (
                pointerId === null &&
                !finishing &&
                (event.pointerType === 'mouse' ? event.button === 0 : event.isPrimary)
            ) {
                event.preventDefault();
                event.stopPropagation();
                pointerId = event.pointerId;
                parent.setPointerCapture(pointerId);
            }
        };

        const pointermove = (event: PointerEvent) => {
            if (event.pointerId === pointerId) {
                if (event.pointerType === 'mouse' && event.buttons === 0) {
                    pointerup(event);
                    return;
                }
                event.preventDefault();
                event.stopPropagation();
            } else if (pointerId === null) {
                hint.text = `Click to select by ${BY_VIEW[viewAt(toNormalizedPoint(event))] ?? 'value'}`;
            }
        };

        const pointerup = async (event: PointerEvent) => {
            if (event.pointerId === pointerId) {
                event.preventDefault();
                event.stopPropagation();
                resetPointer();
                finishing = true;
                try {
                    const op = event.shiftKey || event.ctrlKey ? opFromModifiers(event) : defaultOp;
                    await events.invoke('select.valueMatch', op, toNormalizedPoint(event), tolerance);
                } finally {
                    finishing = false;
                }
            }
        };

        const pointercancel = (event: PointerEvent) => {
            if (event.pointerId === pointerId) {
                event.preventDefault();
                event.stopPropagation();
                resetPointer();
            }
        };

        this.activate = () => {
            parent.style.display = 'block';
            selectToolbar.hidden = false;
            parent.addEventListener('pointerdown', pointerdown);
            parent.addEventListener('pointermove', pointermove);
            parent.addEventListener('pointerup', pointerup);
            parent.addEventListener('pointercancel', pointercancel);
        };

        this.deactivate = () => {
            parent.style.display = 'none';
            selectToolbar.hidden = true;
            resetPointer();
            parent.removeEventListener('pointerdown', pointerdown);
            parent.removeEventListener('pointermove', pointermove);
            parent.removeEventListener('pointerup', pointerup);
            parent.removeEventListener('pointercancel', pointercancel);
        };
    }
}

export { ValueSelection };
