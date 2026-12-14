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

function handlePointer(event) {
    const target = event.target.closest?.(surfaces);
    const down = event.type === 'pointerdown';
    const move = event.type === 'pointermove';
    const id = event.pointerId;
    if (event.pointerType === 'pen') {
        if (down && target) {
            pen = event;
            lastPenPoint.set(target, {x: event.clientX, y: event.clientY});
            fingers.clear();
        }
        if (pen?.pointerId === id && !down && !move) {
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
    if (pen) {
        pen.target.dispatchEvent(new PointerEvent('pointercancel', {
            bubbles: true, pointerType: 'pen', pointerId: pen.pointerId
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
            preview.static_rclick = true;
            preview.showContextMenu(event);
            preview.static_rclick = false;
        }
    });
    canvas.parentElement.append(button);
    return button;
}

window.addEventListener('load', () => {
    const style = document.createElement('style');
    style.textContent = `
        ${surfaces} { touch-action: none; user-select: none; -webkit-touch-callout: none; }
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
