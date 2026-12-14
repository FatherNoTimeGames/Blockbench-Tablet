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

        const editTools = ['move_tool', 'rotate_tool', 'resize_tool'];
        const paintTools = ['brush_tool', 'eraser', 'color_picker'];
        const projectButtons = new Map();
        const toolButtons = new Map();
        let panelState;
        const modifiers = ['shift', 'ctrl', 'alt'];

        function addGroup(label) {
            const group = document.createElement('div');
            group.className = 'tablet-dock-group';
            group.setAttribute('role', 'group');
            group.setAttribute('aria-label', label);
            dock.append(group);
            return group;
        }

        function makeButton(group, label, glyph, click) {
            const button = document.createElement('button');
            button.type = 'button';
            button.title = label;
            button.setAttribute('aria-label', label);
            button.append(glyph);
            button.addEventListener('click', click);
            group.append(button);
            return button;
        }

        function addAction(group, id, buttons) {
            const action = BarItems[id];
            if (!action) return;
            const button = makeButton(group, action.name, Blockbench.getIconNode(action.icon), event => {
                action.trigger(event);
                refresh();
            });
            buttons.set(id, button);
            if (buttons === toolButtons) action.on('select', refresh);
        }

        const projectGroup = addGroup('Project');
        for (const id of ['undo', 'redo', 'save_project']) addAction(projectGroup, id, projectButtons);

        const toolGroup = addGroup('Tools');
        for (const id of [...editTools, ...paintTools]) addAction(toolGroup, id, toolButtons);

        const modifierGroup = addGroup('Modifier keys');
        const modifierButtons = new Map();
        for (const key of modifiers) {
            const label = {shift: 'Shift', ctrl: 'Ctrl', alt: 'Alt'}[key];
            const button = makeButton(modifierGroup, label, label, () => {
                Pressing.overrides[key] = !Pressing.overrides[key];
                refresh();
            });
            modifierButtons.set(key, button);
        }

        const workspaceGroup = addGroup('Workspace');
        const focusIcon = Blockbench.getIconNode('fullscreen');
        const focus = makeButton(workspaceGroup, 'Hide panels', focusIcon, () => {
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
        });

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
            const activeTools = Modes.paint ? paintTools : editTools;
            for (const [id, button] of toolButtons) {
                button.hidden = !activeTools.includes(id) || !BARS.condition(BarItems[id].condition, BarItems[id]);
                button.setAttribute('aria-pressed', String(Toolbox.selected?.id === id));
            }
            toolGroup.hidden = [...toolButtons.values()].every(button => button.hidden);
            for (const [id, button] of projectButtons) {
                const history = Project?.undo;
                button.disabled = !Project || (id === 'undo' && !history?.index)
                    || (id === 'redo' && !(history?.index < history?.history.length));
            }
            for (const [key, button] of modifierButtons) {
                button.setAttribute('aria-pressed', String(!!Pressing.overrides[key]));
            }
            const focusLabel = panelState ? 'Restore panels' : 'Hide panels';
            focus.title = focusLabel;
            focus.setAttribute('aria-label', focusLabel);
            focus.setAttribute('aria-pressed', String(!!panelState));
            focusIcon.textContent = panelState ? 'fullscreen_exit' : 'fullscreen';
        }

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
