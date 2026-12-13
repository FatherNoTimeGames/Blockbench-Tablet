# Tablet input and painting

**Confirmed.** The S Pen edits and paints, while fingers navigate on the canvas. Use the same input behavior in the 3D painting viewport and the 2D Texture panel. A pen tap paints a dab, a drag paints continuously, and holding the pen down stays part of the stroke. Prevent browser and editor long-press menus from interrupting pen contact. Tanner observed a menu after holding the pen in the Texture panel for roughly two seconds.

**Confirmed.** Provide a touch-accessible way to open the full context options. Pen hold must never be a shortcut for those options.

**Provisional.** Use one-finger orbit in the 3D viewport and pan in the 2D panel, with two-finger pan and pinch gestures. Use a dedicated context button first. Test pressure, hover, palm rejection, and pen button events on the target hardware. Radial shortcuts, finger long-press, and multi-finger undo and redo can follow once gesture conflicts are understood.

## Tablet acceptance check

With a textured test mesh, paint short strokes and hold the S Pen in one place for at least five seconds in both views. Drag before lifting and verify that the brush still responds without a context menu or interrupted stroke. Test touch-only navigation for stray marks and open the full context menu from its explicit control. Test light and heavy pen pressure where supported.
