(() => {
    window.addEventListener('load', setupTabletDock, {once: true});

    function setupTabletDock() {
        const workspace = document.getElementById('work_screen');
        if (!workspace || !window.Blockbench?.setup_successful) return;
        const dock = document.createElement('div');
        dock.id = 'tablet-dock';
        dock.setAttribute('role', 'group');
        dock.setAttribute('aria-label', 'Tablet shortcuts');
        workspace.append(dock);
        workspace.classList.add('tablet-workspace');

        const modifiers = ['shift', 'ctrl', 'alt'];
        let panelState;
        for (const key of modifiers) {
            const name = {shift:'Shift', ctrl:'Ctrl', alt:'Alt'}[key];
            new Action('tablet_' + key, {
                name, category: 'view', icon: 'keyboard',
                click() {
                    Pressing.overrides[key] = !Pressing.overrides[key];
                    refresh();
                }
            });
        }
        new Action('tablet_panels', {
            name: 'Hide panels', category: 'view', icon: 'fullscreen', click: togglePanels
        });
        const toolbar = new Toolbar('tablet_quick', {
            name: 'Tablet shortcuts', vertical: true,
            children: ['undo', 'redo', 'save_project', 'tablet_select_tool', 'move_tool', 'rotate_tool', 'resize_tool',
                'brush_tool', 'eraser', 'color_picker', 'tablet_face_mirror', 'tablet_island_lock', 'tablet_shift', 'tablet_ctrl', 'tablet_alt', 'tablet_panels']
        });
        const handle = document.createElement('button');
        handle.append(Blockbench.getIconNode('drag_indicator'));
        handle.title = 'Drag to float • Tap to dock left';
        handle.setAttribute('aria-label', handle.title);
        dock.append(handle, toolbar.node);
        toolbar.update(true);
        // Touch users need a way to remove a tool without a secondary click.
        document.addEventListener('click', event => {
            const row = event.target.closest?.('#bar_items_current > li');
            if (!row || BARS.editing_bar !== toolbar) return;
            const index = Array.from(row.parentElement.children).indexOf(row);
            const item = toolbar.children[index];
            if (item) BARS.dialog.content_vue.openContextMenu(item, event);
        });
        const storageKey = 'tablet.quick.position';
        let position = JSON.parse(localStorage.getItem(storageKey) || 'null');
        let drag;
        function place() {
            workspace.classList.toggle('tablet-docked', !position);
            dock.classList.toggle('floating', !!position);
            if (!position) return;
            const bounds = workspace.getBoundingClientRect();
            dock.style.left = Math.clamp(position.x, bounds.left, bounds.right - dock.offsetWidth) + 'px';
            dock.style.top = Math.clamp(position.y, bounds.top, bounds.bottom - dock.offsetHeight) + 'px';
        }
        handle.onpointerdown = e => {
            const rect = dock.getBoundingClientRect();
            drag = {id:e.pointerId, x:e.clientX, y:e.clientY, left:rect.left, top:rect.top};
            handle.setPointerCapture(e.pointerId);
        };
        handle.onpointermove = e => {
            if (drag?.id !== e.pointerId) return;
            const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
            if (!drag.moved && Math.hypot(dx, dy) < 6) return;
            drag.moved = true;
            position = {x:drag.left + dx, y:drag.top + dy};
            place();
        };
        handle.onlostpointercapture = e => {
            if (drag?.id !== e.pointerId) return;
            if (!drag.moved) {
                position = null;
            }
            drag = null;
            localStorage.setItem(storageKey, JSON.stringify(position));
            place();
            resizeWindow();
        };
        new ResizeObserver(place).observe(dock);
        window.addEventListener('resize', place);
        place();

        function togglePanels() {
            if (panelState) {
                restorePanels();
            } else if (Blockbench.isMobile) {
                const selector = Interface.PanelSelectorVue;
                panelState = {panel: selector.selected};
                workspace.classList.add('tablet-panel-focus');
                selector.select(null);
            } else {
                panelState = {left: Prop.show_left_bar, right: Prop.show_right_bar};
                Prop.show_left_bar = false;
                Prop.show_right_bar = false;
                resizeWindow();
            }
            refresh();
        }

        function restorePanels() {
            const saved = panelState;
            panelState = null;
            if (!saved) return;
            if (Blockbench.isMobile) {
                workspace.classList.remove('tablet-panel-focus');
                const panel = Panels[saved.panel];
                if (Interface.PanelSelectorVue.panels().includes(panel)) {
                    Interface.PanelSelectorVue.select(panel);
                } else {
                    resizeWindow();
                }
            } else {
                Prop.show_left_bar = saved.left;
                Prop.show_right_bar = saved.right;
                resizeWindow();
            }
        }

        function refresh() {
            for (const node of dock.querySelectorAll('[toolbar_item]')) {
                const id = node.getAttribute('toolbar_item');
                const item = BarItems[id];
                if (!item) continue;
                // Give the primary icon its own touch target. Chromium otherwise
                // favors the nested dropdown when both targets are nearby.
                const primary = node.querySelector('.side_menu_tool > .icon:not(.action_more_options)');
                if (primary && !primary.onclick) primary.onclick = event => {
                    event.stopPropagation();
                    item.trigger(event);
                };
                node.setAttribute('aria-label', item.name);
                const key = id.slice(7);
                if (id === 'tablet_panels') {
                    node.setAttribute('aria-label', panelState ? 'Restore panels' : 'Hide panels');
                    node.setAttribute('aria-pressed', String(!!panelState));
                    node.querySelector('i').textContent = panelState ? 'fullscreen_exit' : 'fullscreen';
                } else if (id.startsWith('tablet_') && modifiers.includes(key)) {
                    node.dataset.label = item.name;
                    node.setAttribute('aria-pressed', String(!!Pressing.overrides[key]));
                }
            }
        }
        new MutationObserver(refresh).observe(toolbar.node.querySelector('.content'), {childList:true});

        for (const event of ['select_project', 'select_mode', 'finished_edit', 'undo', 'redo', 'update_selection']) {
            Blockbench.on(event, refresh);
        }
        Blockbench.on('unselect_project', () => {
            restorePanels();
            for (const key of modifiers) Pressing.overrides[key] = false;
        });
        new Vue({
            data: { overrides: Pressing.overrides },
            watch: { overrides: {deep: true, handler: refresh} }
        });
        refresh();
        resizeWindow();
    }
})();
