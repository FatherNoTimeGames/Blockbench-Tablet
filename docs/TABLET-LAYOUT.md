# Tablet layout

**Confirmed.** Dock a vertical shortcut bar between the left sidebar and the viewport to keep tools close to the painting hand and preserve vertical space. It shows Save, Undo, Redo, tools for the current mode, and Shift, Ctrl, and Alt. Modifiers stay on until tapped again or the project is left. Selecting a shortcut runs the existing Blockbench action. Tools with a dropdown have a full-height tap target for the tool and a separate arrow below for options.

Hide panels frees canvas space. On the desktop-style layout it collapses both sidebars and restores their earlier visibility. On the compact layout it closes the active panel and hides the panel picker. Restore panels brings the picker and any still-available panel back.

The interface starts at 80% for a fresh install and retains a custom scale across restarts. Scroll the tools vertically on short screens. Drag the dotted grip to float the bar anywhere in the workspace. Tap the grip to dock it again. The app remembers the floating position.

Use the three dots under the grip → Customize Toolbar. Drag an item in the top row to reorder it, tap it for Remove, or choose another action from the categories below. Blockbench hides actions that do not apply to the active mode. In Edit mode, [Select](INPUT.md#mesh-editing) appears before Move on the default quick bar. In Paint, the **Face Mirror** shortcut opens the [face mirror options](INPUT.md#face-centered-mirror-paint). The [Island Lock](INPUT.md#island-lock) shortcut is in the default Paint layout. Existing custom layouts can add it from Customize Toolbar or use the Paint menu. Reset Toolbar restores the default list. The tablet patch corrects the comparison with default toolbars so reordering without changing the count also survives restart.

## Tablet acceptance check

At 80% scale in landscape, open a model, select Rotate from the left bar, toggle Shift, and confirm the pressed state is visible. Hide and restore the panels. Switch to Paint and check that Brush, Eraser, and Color Picker are within reach. Save, then undo and redo a model edit or stroke. Repeat on the compact layout if that is the preferred workspace. Move the picker to the top, add a tool, remove another, float the bar, and reopen the app. Verify the tool order and placement, then dock the bar and run the [S Pen check](INPUT.md#tablet-acceptance-check).
