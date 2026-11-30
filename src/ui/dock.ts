import { Container, Label } from '@playcanvas/pcui';

import type { Events } from '../events';

import type { ClipboardMenu } from './clipboard-menu';
import { ColorPanel } from './color-panel';
import type { OverlaysPanel } from './overlays-panel';
import type { ScenePanel } from './scene-panel';
import type { SettingsPanel } from './settings-panel';
import {
    buildAnalysePage,
    buildMeshPage,
    buildSelectPage,
    buildTheoryPage,
    buildViewPage
} from './si-pages';
import cameraFrameSelectionSvg from './svg/camera-frame-selection.svg';
import cameraPanelSvg from './svg/camera-panel.svg';
import cameraResetSvg from './svg/camera-reset.svg';
import colorsSvg from './svg/colors.svg';
import flyCameraSvg from './svg/fly-camera.svg';
import orbitCameraSvg from './svg/orbit-camera.svg';
import overlaysSvg from './svg/overlays.svg';
import valueSvg from './svg/select-value.svg';
import analyseSvg from './svg/si-analyse.svg';
import meshSvg from './svg/si-mesh.svg';
import theorySvg from './svg/si-theory.svg';
import viewOptsSvg from './svg/si-viewopts.svg';
import type { Tooltips } from './tooltips';
import { Transform } from './transform';

const createSvg = (svgString: string) => {
    const decodedStr = decodeURIComponent(svgString.substring('data:image/svg+xml,'.length));
    return new DOMParser().parseFromString(decodedStr, 'image/svg+xml').documentElement;
};

type PageId =
    | 'scene'
    | 'select'
    | 'transform'
    | 'colors'
    | 'mesh'
    | 'analyse'
    | 'viewopts'
    | 'overlays'
    | 'camera'
    | 'settings'
    | 'theory';

type PageDef = {
    id: PageId;
    title: string;
    // an svg data uri, or a pc-icon font glyph
    icon: string;
};

const PAGES: PageDef[] = [
    { id: 'scene', title: 'Scene', icon: '\uE344' },
    { id: 'select', title: 'Select & edit', icon: valueSvg },
    { id: 'transform', title: 'Transform', icon: '\uE111' },
    { id: 'colors', title: 'Colours', icon: colorsSvg },
    { id: 'mesh', title: 'Planar mesh', icon: meshSvg },
    { id: 'analyse', title: 'Analyse', icon: analyseSvg },
    { id: 'viewopts', title: 'View options', icon: viewOptsSvg },
    { id: 'overlays', title: 'Overlays', icon: overlaysSvg },
    { id: 'camera', title: 'Camera', icon: cameraPanelSvg },
    { id: 'settings', title: 'Settings', icon: '\uE283' },
    { id: 'theory', title: 'Theory', icon: theorySvg }
];

// The master panel on the right: a column of page icons, and one page shown
// at a time beside it. It gathers the scene manager, transform and colour
// sections (formerly the left scene panel) with the overlays, camera and
// settings controls (formerly the right toolbar and its popups).
class Dock extends Container {
    constructor(
        events: Events,
        _tooltips: Tooltips,
        clipboardMenu: ClipboardMenu,
        scenePanel: ScenePanel,
        overlaysPanel: OverlaysPanel,
        settingsPanel: SettingsPanel,
        args = {}
    ) {
        super({ ...args, id: 'dock' });

        // keep pointer events from reaching the camera controls
        ['pointerdown', 'pointerup', 'pointermove', 'wheel', 'dblclick'].forEach((eventName) => {
            this.dom.addEventListener(eventName, (event: Event) => event.stopPropagation());
        });

        const rail = new Container({ class: 'dock-rail' });
        const body = new Container({ class: 'dock-body' });
        const title = new Label({ class: 'dock-title' });
        const pagesHolder = new Container({ class: 'dock-pages' });
        body.append(title);
        body.append(pagesHolder);
        this.append(rail);
        this.append(body);

        const pages = new Map<PageId, Container>();
        const buttons = new Map<PageId, HTMLButtonElement>();

        PAGES.forEach((def) => {
            const button = document.createElement('button');
            button.className = 'dock-rail-button';
            button.type = 'button';
            button.setAttribute('aria-label', def.title);
            if (def.icon.startsWith('data:image/svg+xml,')) {
                button.appendChild(createSvg(def.icon));
            } else {
                const glyph = document.createElement('span');
                glyph.className = 'dock-glyph';
                glyph.textContent = def.icon;
                button.appendChild(glyph);
            }
            rail.dom.appendChild(button);
            buttons.set(def.id, button);
            button.title = def.title;

            const page = new Container({ class: ['dock-page', `dock-page-${def.id}`], hidden: true });
            pagesHolder.append(page);
            pages.set(def.id, page);
        });

        // page contents
        pages.get('scene').append(scenePanel);

        const transform = new Transform(events, clipboardMenu);
        pages.get('transform').append(transform);

        const colorPanel = new ColorPanel(events, clipboardMenu);
        // the dock shows the section's content directly
        if (colorPanel.content.hidden) colorPanel.header.dom.click();
        if (transform.content.hidden) transform.header.dom.click();
        pages.get('colors').append(colorPanel);

        pages.get('overlays').append(overlaysPanel);
        pages.get('settings').append(settingsPanel);

        // Splat Inspector's functions, by category
        buildSelectPage(pages.get('select'), events);
        const meshPage = buildMeshPage(pages.get('mesh'), events);
        const analysePage = buildAnalysePage(pages.get('analyse'), events);
        buildViewPage(pages.get('viewopts'), events);
        buildTheoryPage(pages.get('theory'));
        events.function('planarMesh.build', () => meshPage.build());
        events.function('planarMesh.has', () => meshPage.hasMesh());

        // camera page: what the right toolbar held
        const camera = pages.get('camera');
        const cameraButton = (svg: string, text: string, fn: () => void) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'dock-action';
            b.appendChild(createSvg(svg));
            const span = document.createElement('span');
            span.textContent = text;
            b.appendChild(span);
            b.addEventListener('click', fn);
            camera.dom.appendChild(b);
            return b;
        };
        const orbit = cameraButton(orbitCameraSvg, 'Orbit camera', () => events.fire('camera.setControlMode', 'orbit'));
        const fly = cameraButton(flyCameraSvg, 'Fly camera', () => events.fire('camera.setControlMode', 'fly'));
        cameraButton(cameraFrameSelectionSvg, 'Frame selection (F)', () => events.fire('camera.focus'));
        cameraButton(cameraResetSvg, 'Reset camera', () => events.fire('camera.reset'));
        const cameraMode = (mode: string) => {
            orbit.classList.toggle('active', mode === 'orbit');
            fly.classList.toggle('active', mode === 'fly');
        };
        cameraMode('orbit');
        events.on('camera.controlMode', cameraMode);

        let current: PageId = null;
        const show = (id: PageId) => {
            // the overlays and settings panels refresh their values when shown
            if (id === 'overlays') events.fire('overlaysPanel.setVisible', true);
            if (id === 'settings') events.fire('settingsPanel.setVisible', true);
            if (id === current) return;
            current = id;
            PAGES.forEach((def) => {
                pages.get(def.id).hidden = def.id !== id;
                buttons.get(def.id).classList.toggle('active', def.id === id);
            });
            title.text = PAGES.find((def) => def.id === id).title;
            if (id === 'analyse') analysePage.onShow();
        };

        PAGES.forEach((def) => buttons.get(def.id).addEventListener('click', () => show(def.id)));

        // shortcuts that used to open the popups open their page instead
        events.on('overlaysPanel.visible', (visible: boolean) => visible && show('overlays'));
        events.on('settingsPanel.visible', (visible: boolean) => visible && show('settings'));
        events.on('dock.show', (id: PageId) => show(id));

        show('scene');
    }
}

export { Dock };
export type { PageId };
