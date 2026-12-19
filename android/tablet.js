(() => {
// Set the layout viewport before Blockbench measures panels and canvas coordinates.
window.setTabletScale = function (percent) {
    const scale = Math.min(150, Math.max(60, Number(percent) || 80)) / 100;
    document.querySelector('meta[name=viewport]').content =
        `width=device-width, initial-scale=${scale}, minimum-scale=${scale}, maximum-scale=${scale}`;
};
try {
    setTabletScale(JSON.parse(localStorage.getItem('settings'))?.interface_scale?.value);
} catch {
    setTabletScale(80);
}

const surfaces = '.preview > canvas, #uv_viewport';
const fingers = new Map();
const lastPenPoint = new WeakMap();
let lastElement;
let orbit;
let areaPointer;
let transformPointer;
let uvPen;
let picking;
let lastSample;
let surface;
let pen;
let previous;

function previewFor(canvas) {
    return window.Preview?.all.find(item => item.canvas === canvas);
}

function measure() {
    const [a, b = a] = fingers.values();
    return {
        x: (a.clientX + b.clientX) / 2,
        y: (a.clientY + b.clientY) / 2,
        span: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
    };
}

function navigate() {
    const current = measure();
    const dx = current.x - previous.x;
    const dy = current.y - previous.y;
    const ratio = current.span > 4 && previous.span > 4 ? current.span / previous.span : 1;
    if (surface.id === 'uv_viewport') {
        const viewport = surface;
        const view = UVEditor.vue;
        const bounds = viewport.getBoundingClientRect();
        const before = view.getFrameMargin();
        const oldZoom = view.zoom;
        const u = viewport.scrollLeft + previous.x - bounds.left - before[0];
        const v = viewport.scrollTop + previous.y - bounds.top - before[1];
        if (ratio !== 1) UVEditor.setZoom(oldZoom * ratio);
        const factor = view.zoom / oldZoom;
        view.$nextTick(() => {
            const after = view.getFrameMargin();
            viewport.scrollLeft += u * (factor - 1) + after[0] - before[0] - dx;
            viewport.scrollTop += v * (factor - 1) + after[1] - before[1] - dy;
            view.centered_view = false;
            if (factor !== 1) view.updateTextureCanvas();
            UVEditor.updateUVNavigator();
        });
    } else {
        previewFor(surface)?.controls.tabletNavigate(dx, dy, ratio, fingers.size);
    }
    previous = current;
}

function consume(event) {
    if (event.cancelable) event.preventDefault();
    event.stopImmediatePropagation();
}

// Keep sampling as the pen slides onto a one-pixel detail. The initial
// press still goes through Blockbench (including reference-image picking).
function sampleUnderPen(event) {
    let texture, x, y;
    const rect = picking.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX >= rect.right ||
        event.clientY < rect.top || event.clientY >= rect.bottom) return;
    if (picking.id === 'uv_viewport') {
        texture = UVEditor.getTexture();
        if (!texture) return;
        ({x, y} = UVEditor.getBrushCoordinates(event, texture));
    } else {
        const hit = previewFor(picking)?.raycast(event);
        const uv = hit?.intersects?.[0]?.uv;
        if (!uv || !hit.element?.faces?.[hit.face]) return;
        texture = Painter.getTextureToEdit(hit.element.faces[hit.face].getTexture());
        if (!texture) return;
        lastElement = hit.element;
        [x, y] = Painter.getCanvasToolPixelCoords(uv, texture);
    }
    if (x >= 0 && y >= 0 && x < texture.canvas.width && y < texture.canvas.height) {
        if (lastSample?.texture === texture && lastSample.x === x && lastSample.y === y) return;
        lastSample = {texture, x, y};
        Painter.colorPicker(texture, x, y, event);
    }
}

function handlePointer(event) {
    const target = event.target.closest?.(surfaces);
    const down = event.type === 'pointerdown';
    const move = event.type === 'pointermove';
    const id = event.pointerId;
    if (areaPointer) {
        if (areaPointer.pointerId === id) {
            if (!move) areaPointer = null;
            return; // The preview's document listeners handle this pointer.
        }
        if (target) consume(event);
        return;
    }
    // UV handles still listen to mouse or legacy touch drags. Forward the pen
    // once while keeping finger navigation and pressure-based painting separate.
    if (down && event.pointerType === 'pen' && event.button === 0 &&
        target?.id === 'uv_viewport' && Modes.edit &&
        event.target.closest('.uv_face, #uv_scale_handle')) {
        uvPen = pen = event;
        fingers.clear();
        if (event.isTrusted) target.setPointerCapture(id);
        consume(event);
        event.target.dispatchEvent(new MouseEvent('mousedown', event));
        return;
    }
    if (uvPen?.pointerId === id) {
        consume(event);
        if (!move) uvPen = pen = null;
        document.dispatchEvent(new MouseEvent(move ? 'mousemove' : 'mouseup', {
            bubbles:true, cancelable:true, button:0, buttons:move?1:0,
            clientX:event.clientX,clientY:event.clientY,
            ctrlKey:event.ctrlKey,shiftKey:event.shiftKey,altKey:event.altKey
        }));
        return;
    }
    // Blockbench's gizmo consumes mouse events with button 0, including during
    // movement. Android pen moves report -1 and may never emit a mouse drag.
    if (transformPointer?.pointerId === id) {
        consume(event);
        const mouse = new MouseEvent(move ? 'mousemove' : 'mouseup', {
            clientX: event.clientX, clientY: event.clientY, button: 0, buttons: move ? 1 : 0,
            shiftKey: event.shiftKey, ctrlKey: event.ctrlKey, altKey: event.altKey, metaKey: event.metaKey
        });
        if (move) {
            if (Transformer.dragging) Transformer.tabletDragMove(mouse);
        } else {
            transformPointer = null;
            if (Transformer.dragging) {
                if (event.type === 'pointercancel') Transformer.cancelMovement(mouse);
                else Transformer.tabletDragEnd(mouse);
            }
        }
        return;
    }
    if (transformPointer && target) {
        consume(event);
        return;
    }
    const touch = event.pointerType === 'touch';
    if (down && target && event.button === 0 && (!touch || (!pen && !fingers.size))) {
        const preview = previewFor(target);
        if (preview) {
            if (Modes.edit && !touch && window.tabletMergePick?.(preview,event)) {
                consume(event);
                return;
            }
            if (event.pointerType === 'pen' || touch) {
                Preview.selected = preview;
                preview.occupyTransformer();
                // A handle can overlap geometry. Test it before selecting a face or orbiting.
                if (Transformer.visible) {
                    Transformer.dispatchPointerHover(new MouseEvent('mousemove', event));
                    if (Transformer.hoverAxis) {
                        consume(event);
                        transformPointer = event;
                        fingers.clear();
                        if (event.isTrusted) target.setPointerCapture(id);
                        Transformer.simulateMouseDown(new MouseEvent('mousedown', event));
                        return;
                    }
                }
            }
            const hit = !touch && preview.raycast(event);
            if (hit?.element) lastElement = hit.element;
            if (!hit && Modes.edit && Toolbox.selected.selectElements !== false &&
                (event.ctrlKey || Pressing.overrides.ctrl)) {
                consume(event);
                Preview.selected = preview;
                if (event.isTrusted) target.setPointerCapture(id);
                areaPointer = event;
                preview.startSelRect(event);
                return;
            }
            if (!hit && event.pointerType === 'pen' && (Modes.edit || Modes.paint)
                && preview.controls.enableRotate && !event.shiftKey && !Pressing.overrides.shift) {
                orbit = {preview, x:event.clientX, y:event.clientY};
                target.setPointerCapture(id);
            }
        }
    }
    if (event.pointerType === 'pen') {
        if (down && target) {
            pen = event;
            picking = !orbit && Modes.paint && Toolbox.selected.id === 'color_picker' ? target : null;
            lastPenPoint.set(target, {x: event.clientX, y: event.clientY});
            fingers.clear();
        }
        if (pen?.pointerId === id && orbit) {
            consume(event);
            if (move) {
                const dx = event.clientX - orbit.x, dy = event.clientY - orbit.y;
                orbit.preview.controls.tabletNavigate(dx, dy, 1, 1);
                orbit.x = event.clientX;
                orbit.y = event.clientY;
            } else if (!down) {
                orbit = pen = null;
            }
            return;
        }
        if (pen?.pointerId === id && picking && move && Toolbox.selected.id === 'color_picker') {
            sampleUnderPen(event);
        }
        if (pen?.pointerId === id && !down && !move) {
            picking = lastSample = null;
            const start = pen;
            pen = null;
            if (event.type === 'pointercancel') {
                start.target.dispatchEvent(new PointerEvent('pointerup', {
                    bubbles: true, pointerType: 'pen', pointerId: id,
                    clientX: event.clientX, clientY: event.clientY
                }));
            }
        }
        return;
    }
    if (event.pointerType !== 'touch') return;
    if (!target && !fingers.has(id) && !pen) return;
    consume(event);
    if (pen) return;
    if (down) {
        if (fingers.size === 2 || (fingers.size && surface !== target)) return;
        surface = target;
        lastPenPoint.delete(surface);
        fingers.set(id, event);
        surface.setPointerCapture(id);
        previous = measure();
    } else if (fingers.has(id)) {
        if (move) {
            fingers.set(id, event);
            navigate();
        } else {
            fingers.delete(id);
            if (fingers.size) previous = measure();
        }
    }
}

for (const name of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
    window.addEventListener(name, handlePointer, {capture: true, passive: false});
}
// Android also emits legacy touch events for the stylus. Leave pen PointerEvents
// intact so Blockbench gets the original pressure and tilt.
for (const name of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) {
    window.addEventListener(name, event => {
        if (event.target.closest?.(surfaces)) event.stopImmediatePropagation();
    }, {capture: true, passive: true});
}
window.addEventListener('contextmenu', event => {
    if (event.target.closest?.(surfaces) && (pen || event.pointerType !== 'mouse' || event.sourceCapabilities?.firesTouchEvents)) {
        consume(event);
    }
}, true);
window.addEventListener('blur', () => {
    fingers.clear();
    const active = areaPointer || transformPointer || pen;
    if (active) {
        active.target.dispatchEvent(new PointerEvent('pointercancel', {
            bubbles: true, pointerType: active.pointerType, pointerId: active.pointerId
        }));
    }
});

function addMenuButton(canvas) {
    const button = document.createElement('button');
    button.className = 'tablet-options';
    button.textContent = '•••';
    button.title = canvas.id === 'uv_viewport' ? 'Texture and UV options' : 'Viewport options';
    button.setAttribute('aria-label', button.title);
    button.addEventListener('click', () => {
        const bounds = canvas.getBoundingClientRect();
        const point = lastPenPoint.get(canvas);
        const inside = point && point.x >= bounds.left && point.x <= bounds.right
            && point.y >= bounds.top && point.y <= bounds.bottom;
        const event = new MouseEvent('contextmenu', {
            button: 2, clientX: inside ? point.x : bounds.left + bounds.width / 2,
            clientY: inside ? point.y : bounds.top + bounds.height / 2
        });
        if (canvas.id === 'uv_viewport') {
            UVEditor.vue.contextMenu(event);
        } else {
            const preview = previewFor(canvas);
            if (!preview) return;
            // A second raycast here can hit a different object after navigation.
            // The tool's right-click handler can also paint a secondary-color dab.
            Preview.selected = preview;
            Prop.active_panel = 'preview';
            // A box/loop selection may have changed since the last pen hit.
            const edgeTarget = Modes.edit && BarItems.selection_mode.value === 'edge' &&
                Mesh.selected.find(mesh => !mesh.locked && mesh.getSelectedEdges().length);
            if (edgeTarget) {
                edgeTarget.showContextMenu(event);
            } else if (lastElement && Outliner.elements.includes(lastElement) && !lastElement.locked) {
                lastElement.showContextMenu(event);
            } else {
                preview.menu.open(event, preview);
            }
        }
    });
    canvas.parentElement.append(button);
    return button;
}

window.addEventListener('load', () => {
    // Older builds persisted all settings, including untouched defaults.
    if (!localStorage.getItem('tablet.selectionDefaults073')) {
        for (const key of ['double_click_switch_tools', 'pixel_grid', 'painting_grid']) {
            if (settings[key].value) settings[key].set(false);
        }
        localStorage.setItem('tablet.selectionDefaults073', '1');
    }
    if (!localStorage.getItem('tablet.combinedPickerInitialized')) {
        settings.pick_combined_color.set(true);
        localStorage.setItem('tablet.combinedPickerInitialized', '1');
    }
    Blockbench.on('added_to_selection', ({added}) => {
        if (added.length) lastElement = added[added.length - 1];
    });
    Blockbench.on('unselect_project', () => { lastElement = null; });
    const style = document.createElement('style');
    style.textContent = `
        ${surfaces} { touch-action: none; user-select: none; -webkit-touch-callout: none; }
        .preview > .tablet-options { left:12px; right:auto; }
        .tablet-options { position:absolute; bottom:10px; right:12px; z-index:5;
            min-width:44px; width:44px; height:38px; padding:0; border-radius:8px;
            background:var(--color-button); color:var(--color-text); }
    `;
    document.head.append(style);
    const attached = new WeakMap();
    function attach() {
        for (const canvas of document.querySelectorAll(surfaces)) {
            const button = attached.get(canvas);
            if (button?.parentElement === canvas.parentElement) continue;
            button?.remove();
            attached.set(canvas, addMenuButton(canvas));
        }
    }
    attach();
    new MutationObserver(records => {
        for (const record of records) {
            for (const removed of record.removedNodes) {
                if (!removed.isConnected) attached.get(removed)?.remove();
            }
        }
        if (records.some(record => [...record.addedNodes].some(node =>
            node.matches?.(surfaces) || node.querySelector?.(surfaces)))) attach();
    }).observe(document.body, {childList: true, subtree: true});
});
})();
