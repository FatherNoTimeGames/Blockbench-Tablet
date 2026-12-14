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


## Texture stroke testing

**Open on hardware.** Tanner noticed a possible delay and a stationary cursor in the Texture panel. In Chromium at 80%, the bitmap updated before pen lift for a 32×32 texture and a 256×256 texture with five layers. With a hover event before contact the outline followed the stroke. Without hover, the texture still updated and the outline stayed hidden. The native 2D outline uses hover to activate, then advances at brush spacing during contact. These checks do not measure the tablet’s input-to-display latency. Upstream recomposites all visible layers per brush update, which could increase latency on larger textures.

## Face-centered mirror paint

**Proposed.** Select a face, choose horizontal or vertical symmetry, and preview the centerline against its UVs. For a first pass, use a rectangular UV face with a unique texture region. Both the original and reflected brush footprints should be clipped to that face. Reuse the same paint and undo path for the viewport and Texture panel. The latter needs a selected face because tapping a texel alone may not identify one face.

Blockbench already supports local element symmetry in 3D and a custom 2D texture origin. Neither chooses or clips to a specific face automatically. Start with Sol for rectangular faces and the shared 2D/3D workflow. Use Astra if the scope grows to irregular or triangulated UVs, where defining the symmetry axis and mapping across triangles need more design.
