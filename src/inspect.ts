// Inspect views (Splat Inspector fork): live analysis colourings of the
// viewport. They reuse the projector's analysis branch (Scene.viewOverride
// modes) and add 'depth' (greyscale, near = white) and 'normals' (each
// splat's shortest axis in camera space as RGB). The live mode is kept in
// Scene.inspectOverride, so render_view's temporary viewOverride still wins
// while it renders and the live mode returns afterwards. Image and video
// renders use whatever is showing, so a depth or normal map can be exported.
import { ElementType } from './element';
import type { Events } from './events';
import type { Scene, ViewOverride } from './scene';
import type { Splat } from './splat';
import { PROP_MODE } from './splat-properties';

type InspectMode = 'off' | 'depth' | 'normals' | 'shaded' | 'size' | 'opacity' | 'distance';

const INSPECT_MODES: InspectMode[] = ['off', 'depth', 'normals', 'shaded', 'size', 'opacity', 'distance'];

// property-coloured modes: which histogram property they map, and whether the
// range depends on the camera (and so is re-measured as the view moves)
const PROPERTY: Partial<Record<InspectMode, { prop: string; viewDependent: boolean }>> = {
    depth: { prop: 'camera-depth', viewDependent: true },
    size: { prop: 'surface-area', viewDependent: false },
    opacity: { prop: 'opacity', viewDependent: false },
    distance: { prop: 'distance', viewDependent: false }
};

const registerInspectEvents = (events: Events, scene: Scene) => {
    let mode: InspectMode = 'off';
    let measuring = false;
    let lastView = '';

    const splats = () => (scene.getElementsByType(ElementType.splat) as Splat[]).filter((s) => s.visible);

    // robust range: the histogram's min/max over every visible layer
    const measure = async (prop: string): Promise<[number, number] | null> => {
        const frame = scene.camera.captureFrame();
        const options = (splat: Splat) => ({
            entityMatrix: splat.worldTransform.clone(),
            viewMatrix: frame.view,
            viewProjection: frame.projection.clone().mul(frame.view),
            cameraPos: frame.position
        });
        let range: [number, number] = null;
        for (const splat of splats()) {
            const h = await scene.dataProcessor.calcHistogram(splat, PROP_MODE[prop], options(splat));
            if (h.numValues) range = range ? [Math.min(range[0], h.min), Math.max(range[1], h.max)] : [h.min, h.max];
        }
        if (range && range[0] === range[1]) range[1] = range[0] + 1e-6;
        return range;
    };

    const apply = async () => {
        const property = PROPERTY[mode];
        let override: ViewOverride = null;
        if (mode === 'normals') override = { mode: 'normals' };
        else if (mode === 'shaded') override = { mode: 'shaded' };
        else if (property) {
            if (measuring) return;
            measuring = true;
            try {
                const range = (await measure(property.prop)) ?? [0, 1];
                override =
                    mode === 'depth'
                        ? { mode: 'depth', range }
                        : { mode: 'property', prop: PROP_MODE[property.prop], range };
            } finally {
                measuring = false;
            }
        }
        scene.inspectOverride = mode === 'off' ? null : override;
        scene.forceRender = true;
    };

    events.function('view.inspect', () => mode);
    events.function('view.inspectModes', () => INSPECT_MODES);

    events.on('view.setInspect', (value: InspectMode) => {
        if (!INSPECT_MODES.includes(value) || value === mode) return;
        mode = value;
        lastView = '';
        apply();
        events.fire('view.inspect', mode);
    });

    // camera-dependent ranges (depth) follow the view once it settles
    setInterval(() => {
        if (!PROPERTY[mode]?.viewDependent || measuring) return;
        const frame = scene.camera.captureFrame();
        const key = Array.from(frame.view.data, (v) => v.toFixed(4)).join(',');
        if (key !== lastView) {
            lastView = key;
            apply();
        }
    }, 400);

    // edits change sizes, opacities and positions: refresh the range
    events.on('edit.apply', () => {
        if (PROPERTY[mode]) apply();
    });
};

export { registerInspectEvents, INSPECT_MODES };
export type { InspectMode };
