# Tablet layout

**Provisional design.** Use a bottom shortcut bar in the project workspace. It shows Save, Undo, Redo, tools for the current mode, and Shift, Ctrl, and Alt. Modifiers stay on until tapped again or the project is left. Selecting a shortcut runs the existing Blockbench action.

Hide panels frees canvas space. On the desktop-style layout it collapses both sidebars and restores their earlier visibility. On the compact layout it closes the active panel and hides the panel picker. Restore panels brings the picker and any still-available panel back.

The interface starts at 80% for a fresh install and retains a custom scale across restarts. The shortcut bar can scroll horizontally on narrow screens.

## Tablet acceptance check

At 80% scale in landscape, open a model, select Rotate from the bottom bar, toggle Shift, and confirm the pressed state is visible. Hide and restore the panels. Switch to Paint and check that Brush, Eraser, and Color Picker are within reach. Save, then undo and redo a model edit or stroke. Repeat on the compact layout if that is the preferred workspace. Run the earlier [S Pen check](INPUT.md#tablet-acceptance-check) and [offline and recent-project checks](ANDROID.md#recent-projects) on the same build.
