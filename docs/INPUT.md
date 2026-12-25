# Tablet input and painting

## Mesh editing

**Confirmed in 0.7.3** — In Edit mode, use **Select** beside Move to pick objects, faces, edges and vertices without transform handles. Modifier selection and Ctrl-drag still work. For a loop, use Alt while picking an edge. Choose [Cut Seam](UV.md#marked-seams) in the viewport menu to toggle the selected edges. A current edge selection takes priority over a stale pen hit when opening that menu.

**Defaults** — [Switch Tools on Double Click](../patches/tablet-selection.patch) starts off to prevent quick taps from switching Move and Scale. Pixel Grid and Painting Grid also start off. The [tablet startup code](../android/tablet.js) turns all three off once on upgrade because older versions stored default values alongside user choices. Re-enable any of them in Settings. Later changes persist. The paint texture panel follows Painting Grid independently of Edit mode. [Pixel Snapping](UV.md#uv-refinement) is unchanged.

**Confirmed workflow, 0.7.0** — In Edit mode, select one mesh. In Vertex or Edge mode select the source, choose **Mesh → Merge Vertices to Target** or **Merge Edges to Target**, then tap the destination on that mesh with the pen. Starting the command with an empty component selection lets you tap both in order. Tap Cancel or press Escape to exit. The [merge tools](../android/mesh-tools.js) keep destination coordinates, match shared endpoints first and otherwise minimize squared travel. UVs stay on their face corners. The weld removes collapsed polygons and duplicates it creates. Undo restores the mesh.

Select faces in Face mode and choose **Mesh → Flatten Faces**. The plane passes through the mean of the distinct selected vertices. Its default orientation uses area-weighted face normals. Choose local X, Y or Z to align that coordinate. Shared vertices move on adjacent faces too.

**Ctrl selection** — Hold Ctrl or toggle the quick bar modifier and drag from empty viewport space. The [area selector](../patches/area-select.patch) follows the initiating pointer and activates at two combined pixels of movement. The previous mouse-event path missed pen movement and waited 40 pixels before selecting.

## Selection and paste

**Confirmed workflow in 0.7.1** — In the Paint texture panel select pixels, copy and paste. Drag with the S Pen before tapping Place or To Layer. A floating paste takes priority over selection creation even if Move with Selection is disabled. The [clipboard patch](../patches/paint-clipboard.patch) retains the masked PNG in the editor when Android denies clipboard access. The copy lives for the current editor session.

**Provisional memory budget** — [Layer history](../android/tablet-history.js) stores full logical snapshots using shared 32 × 32 pixel tiles. The editor compares pixels at the end of an edit and reconstructs images on demand. Small edits usually fit the configured Undo count. Large edits can shorten the history. The editor trims oldest entries when newly stored layer data exceeds a 64 MiB per-project budget and always keeps the latest edit. This budget covers tile additions. Other data, including base images, unlayered PNGs, mesh history and GPU textures, consumes additional memory.

## Painting and navigation

**Confirmed.** The S Pen edits and paints, while fingers navigate on the canvas or drag a visible transform handle. Use the same input behavior in the 3D painting viewport and the 2D Texture panel. A pen tap paints a dab, a drag paints continuously, and holding the pen down stays part of the stroke. Prevent browser and editor long-press menus from interrupting pen contact. Tanner observed a menu after holding the pen in the Texture panel for roughly two seconds.

**Confirmed.** Provide a touch-accessible way to open the full context options. Pen hold must never be a shortcut for those options.

**Confirmed.** Favor a limited pixel-art palette. Omit automatic hue and saturation jitter to keep selected colors predictable. Default interface scale to 80% to match the preferred web workspace. Adjust it in Settings → Interface → Interface Scale.

**Confirmed in 0.4.3** — In the 3D viewport, starting a drag directly on a visible transform handle gives that handle priority over geometry and navigation for both pen and finger. Blockbench listens for mouse or legacy touch drags on handles. Android stylus motion can arrive solely as pointer events, and the tablet layer suppresses legacy touch events to prevent duplicate gestures. The [tablet input handler](../android/tablet.js) now forwards the captured pointer to the [native Blockbench transform handlers](../patches/tablet.patch). Other canvas contacts cannot take over a transform. Check Move, Resize and Rotate with a mesh and a selected face. Verify that Undo reverses each drag and that dragging off the handles still orbits.

**Phase 2 prototype.** Away from handles, one finger orbits a perspective view or pans the texture. Two fingers pan and pinch to zoom. Texture options use the last pen contact or the center after navigation. While the pen is down, finger gestures are ignored on the canvas to reduce palm interference. The native Blockbench brush receives pen pressure. See [physical device results](STATUS.md#status) for the current S Pen check.

**Confirmed in Phase 3.** Drag the S Pen from empty space in an unlocked perspective viewport to orbit in Edit or Paint. Starting over geometry keeps the active tool. Shift preserves the original selection gesture. The lower-left viewport ••• keeps clear of the compass and opens the last clicked element’s menu even after navigating. Missing or locked targets fall back to viewport options. The button bypasses secondary brush actions to avoid painting an accidental dot.

**Provisional picker fix.** To reach a narrow highlight, touch nearby and slide the pen onto the pixel in either view. The picker samples the texture before scene lighting. The first launch of 0.3.1 enables Settings → Paint → Pick Combined Color so highlights on visible layers are included. Turn it off to favor the active layer. The 3D picker uses current bitmap dimensions and the texture wrap mode. The exact cause on Tanner’s model remains open.

**Provisional.** The scale range is 60–150%. Radial shortcuts, finger long-press, and multi-finger undo and redo are deferred until the basic gestures pass tablet testing.

## Tablet acceptance check

With a textured test mesh, paint short strokes and hold the S Pen in one place for at least five seconds in both views. Drag before lifting and verify that the brush still responds without a context menu or interrupted stroke. Test touch-only navigation for stray marks and open the full context menu from its explicit control. Test light and heavy pen pressure where supported. Compare a one-pixel highlight in both views. Click two different elements, orbit, and verify the viewport menu targets the second element.


## Texture stroke testing

**Earlier observation.** Tanner noticed a possible delay and a stationary cursor in the Texture panel. In Chromium at 80%, the bitmap updated before pen lift for a 32×32 texture and a 256×256 texture with five layers. With a hover event before contact the outline followed the stroke. Without hover, the texture still updated and the outline stayed hidden. The native 2D outline uses hover to activate, then advances at brush spacing during contact. These checks do not measure the tablet’s input-to-display latency. Upstream recomposites all visible layers per brush update, which could increase latency on larger textures.

## Face-centered mirror paint

**Implemented in 0.4.0.** In Paint mode, open **Face Mirror** on the quick bar and choose **Mirror Left ↔ Right** or **Mirror Top ↔ Bottom**. Tap a face in the 3D viewport to set the target. That tap only picks the face. The Texture panel shows the centerline. Paint or erase in either view. The stroke and its reflection are clipped to the same face and undo together. Use **Pick Another Face** to change targets, or **Turn Off Face Mirror** to return to regular painting.

Use a cube face or mesh quad whose UVs form an axis-aligned rectangle inside the texture. Use a unique UV region when each face needs independent paint. Faces sharing texels will show the same changes. Face Mirror takes precedence over standard mirror and brush lock settings for Brush and Eraser. It uses a texture-space brush and bypasses pixel-perfect corner cleanup during mirrored strokes. The pinned face clears when leaving the project.

**Hardware check.** On a textured plane with a separate UV region, tap to pick the face, paint near one edge in the Texture panel, verify the reflection and clipping, then undo once. Switch axis and repeat with the S Pen in the 3D view.

## Island Lock

**Implemented in 0.6.2.** In Paint mode tap **Paint → Island Lock** or the lock shortcut. Tap the target in the viewport or texture panel. The first tap picks without painting. Gold outlines show the locked faces in the texture panel. Use Brush or Eraser in either view. Tap the shortcut again to pick another island or turn off the lock. Leaving Paint mode or switching projects clears it.

The [mask](../android/island-lock.js) follows shared mesh edges with matching UV coordinates on the same editable texture. A cube face counts as one island. An unwrapped seam separates islands when its UVs split. Each row is clipped using texel centers, including along diagonal edges and on offset layers. Picking ambiguous overlapping UVs requires the 3D view. Any faces sharing the same texture pixels still display edits to those pixels.

[Painter integration](../patches/island-lock.patch) clips texture-space brush and eraser strokes. Picking a color remains available. Turn the lock off for fill, gradients, shapes and other paint tools. Island Lock and Face Mirror switch each other off. Standard mirroring, screen projection and pixel-perfect corner cleanup are bypassed for locked brush strokes.

**Tablet check** — On a shared atlas, lock the pillar shaft and drag a soft brush across a boundary in each view. The stroke should cross joined shaft faces and stop at the cap or an adjacent island. Undo, try an eraser, then turn off the lock and confirm normal painting resumes.
