# Tablet input and painting

**Confirmed.** The S Pen edits and paints, while fingers navigate on the canvas. Use the same input behavior in the 3D painting viewport and the 2D Texture panel. A pen tap paints a dab, a drag paints continuously, and holding the pen down stays part of the stroke. Prevent browser and editor long-press menus from interrupting pen contact. Tanner observed a menu after holding the pen in the Texture panel for roughly two seconds.

**Confirmed.** Provide a touch-accessible way to open the full context options. Pen hold must never be a shortcut for those options.

**Confirmed.** Favor a limited pixel-art palette. Omit automatic hue and saturation jitter to keep selected colors predictable. Default interface scale to 80% to match the preferred web workspace. Adjust it in Settings → Interface → Interface Scale.

**Phase 2 prototype.** One finger orbits a perspective view or pans the texture. Two fingers pan and pinch to zoom. Texture options use the last pen contact or the center after navigation. While the pen is down, finger gestures are ignored on the canvas to reduce palm interference. The native Blockbench brush receives pen pressure. Hardware performance remains open.

**Confirmed in Phase 3.** Drag the S Pen from empty space in an unlocked perspective viewport to orbit in Edit or Paint. Starting over geometry keeps the active tool. Shift preserves the original selection gesture. The lower-left viewport ••• keeps clear of the compass and opens the last clicked element’s menu even after navigating. Missing or locked targets fall back to viewport options. The button bypasses secondary brush actions to avoid painting an accidental dot.

**Provisional picker fix.** To reach a narrow highlight, touch nearby and slide the pen onto the pixel in either view. The picker samples the texture before scene lighting. The first launch of 0.3.1 enables Settings → Paint → Pick Combined Color so highlights on visible layers are included. Turn it off to favor the active layer. The 3D picker uses current bitmap dimensions and the texture wrap mode. The exact cause on Tanner’s model remains open.

**Provisional.** The scale range is 60–150%. Radial shortcuts, finger long-press, and multi-finger undo and redo are deferred until the basic gestures pass tablet testing.

## Tablet acceptance check

With a textured test mesh, paint short strokes and hold the S Pen in one place for at least five seconds in both views. Drag before lifting and verify that the brush still responds without a context menu or interrupted stroke. Test touch-only navigation for stray marks and open the full context menu from its explicit control. Test light and heavy pen pressure where supported. Compare a one-pixel highlight in both views. Click two different elements, orbit, and verify the viewport menu targets the second element.
