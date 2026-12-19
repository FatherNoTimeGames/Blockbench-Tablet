# Mesh UV tools

**Phase 5 prototype, 0.5.0.** In Edit mode select one mesh and open **Mesh → Unwrap Mesh** or **UV → Unwrap Mesh**. In Face mode a nonempty selection defaults to just those faces. Other modes default to the whole mesh. A Blockbench cube needs conversion to a mesh first.

## Pixel Art unwrap

**Confirmed workflow, 0.7.2** — Choose **Unwrap Mesh → Pixel Art** for pixel-painted props. This is the default except when using the Seam Tool, which starts on Marked seams. Select a free texture region, set whole-pixel padding and check the preview before confirming. Undo reverses the entire unwrap.

**Confirmed behavior** — The [solver](../android/unwrap.js) follows closed edge loops through regular quad vertices. It completes partial bevel cuts and separates pronounced bends and changes in taper where a sharp side edge starts or stops. This prevents short cuts from leaving folded strips on flared armor. A Join blocks automatic completion of that loop. [Cut](#marked-seams) controls where a strip opens. These automatic cuts apply only to the new UVs. They leave the mesh and stored seam marks intact.

**Confirmed grouping** — Pixel Art tries to place islands that share mesh edges close together. On meshes with multiple disconnected pieces, the [preview](../android/tablet-uv.js) gives islands from the same piece a common hue. White borders distinguish individual faces. A single connected mesh retains individual island colors. The packer compares nearby placements with a dense layout, allowing up to 4% less linear scale before pixel rounding. It can separate islands to preserve space and padding. Grouping never stacks UVs.

**Provisional limits** — Straightening uses average 3D edge lengths and a shared area scale. Tapered surfaces can stretch, and snapping can change relative density on thin details. Triangle fans and irregular regions use conformal mapping. Poles, open borders and irregular topology can still require manual cuts. If a face would collapse or overlap, try a larger region or fewer faces. Keep the region clear of other UVs. Unwrapping moves UVs and leaves existing paint in place.

**Kestrel check** — Use the unmarked 1,084-face robot in Object mode with one pixel of padding. In the packaged editor, whole-mesh unwrap produced 219 islands with no overlapping or collapsed faces at 128, 256 and 512 px square. Coverage was 70.4%, 81.9% and 84.1% respectively. At 256 px, mean center distance across pairs of islands sharing a mesh edge fell from 0.471 to 0.192 of the atlas width compared with the same solver using size-only packing. Reopening the 256 px model and repeating the unwrap reproduced its coordinates. Check the chest and waist on the tablet and use Undo before testing a different UV layout over artwork.

**Bumper check** — On a 12-sided bumper with flared rims, inspect the two round caps and five straight bands. Check a one-pixel line across a bevel seam. Repeat with a marked cut and test Undo.

## Relax UVs

**Phase 6 prototype, 0.6.0.** In Edit mode select an existing UV island’s faces in Face mode or select one mesh in Object mode. Choose **UV → Relax UVs** or **Mesh → Relax UVs**. The tool works in place. It preserves the existing UV splits and skips repacking. Use it before painting when possible. Changing UVs moves the image on the surface even though the texture file stays unchanged.

**Pixel art** defaults to whole texture pixels. Half pixels allow finer adjustments. Both keep connected horizontal and vertical edges aligned and round movable coordinates after relaxation. Protected edges can remain fractional. Smooth omits grid constraints. Compare the original dashed gold outline with the proposed UVs and drag the checker to inspect the result. Strength 0 shows the original. Positive strengths interpolate before rounding, so pixel steps can appear sudden.

**Slide along straight borders** lets points move along horizontal or vertical runs. Corners and sloping boundaries stay fixed. Turn it off to lock the entire perimeter. UVs matching an unselected neighbor at the same mesh vertex are protected. A single rectangle may have no free points. For a shaft, select the entire strip. For 12 equal panels, a 96-pixel inner width allows exactly 8 pixels each.

**Provisional algorithm** — Match edge and diagonal lengths to the mesh at each island’s current average pixels per model unit. The solver rejects flips and checks for internal overlaps. It skips snapping for an island if rounding collapses a triangle, causes severe compression or increases RMS length error by more than half the grid step. It cannot fix a collapsed map, guarantee uniform density or detect overlaps between separate islands. Use Undo to revert a confirmed change in one step.

## Rounded pillar

Choose **Pillar** and the shaft's local axis, normally Y. The cut starts near local −Z for Y pillars. Rotate the cut in quarter turns to put it out of sight. The solver opens the side near the chosen direction, separates flat caps, and aligns the shaft vertically. On a straight capped cylinder expect one rectangular strip and two caps. A taper, bevel or sculpted profile can bend the strip. For stepped profiles, try unwrapping one band at a time or explicitly cutting around the trim.

The left preview shows islands over the texture. The right preview displays a checker on the selected geometry. Drag it to inspect the back. Set **Top left**, **Region size** and **Padding** in texture pixels. For the right half of a 256 × 256 texture, use (128, 0) and (128, 256). Leave some padding between islands. The tool does not reserve space for other faces already on the atlas. Choose an unused region. Confirm changes UVs in one undo step. Existing paint stays at the same pixel locations, so reassigned faces may show different paint.

## Marked seams

**Confirmed workflow, 0.7.3** — Choose the [Seam Tool](../patches/tablet-selection.patch) in Edit mode. Tap an edge once. **Cut** marks an unmarked or joined edge for separation and joins an already cut edge. **Join** joins an unmarked or cut edge and cuts an already joined edge. Changing modes alone leaves the selection untouched. The mode stays active as you work across the mesh.

For a loop or several edges, use [Select](INPUT.md#mesh-editing) in Edge mode. Open the viewport **•••** or right-click the mesh and choose **Cut Seam**. Each edge toggles independently using the Cut rule, even on a mixed selection. Repeated edges count once. Undo reverses the entire command, including returning previously unmarked edges to their original state.

Open **Unwrap Mesh → Marked seams** to apply the marks. The saved project keeps Blockbench's original values of `divide` for Cut and `join` for Join. Open borders and selection boundaries act as cuts. In Pillar mode, Join overrides a generated cut. Marking changes the next unwrap and leaves the current UV coordinates intact.

For a head, start with a rear seam extending from the crown toward the chin. Inspect checker size as well as shape. Add cuts near distorted regions such as the poles. A closed surface without a usable opening, inconsistent winding, degenerate triangles, non-manifold edges, overlaps or a stalled solve can block confirmation. Adjust the seams or narrow the selection.

## Scope and verification

**Provisional decision** — Use a local [least squares conformal solver](../android/unwrap.js) to preserve angles on triangles while honoring Blockbench face corners and seam marks. It fixes two distant boundary vertices per island, normalizes island areas, checks for flips and intersections, and tries two shelf packing directions with a shared scale. The [dialog](../android/tablet-uv.js) draws a separate checker preview without replacing materials. The software preview uses triangle depth sorting and can show artifacts on concave surfaces. No external plugin, service or new runtime dependency is required.

**Limits** — One mesh, one texture per operation, at most 4096 selected faces. Larger solves may take time on the tablet. The check covers the new layout only. Stitching and packing around existing UVs remain [deferred](ROADMAP.md).

**Checks** — Run `node tests/unwrap.cjs`. On hardware, check a 12-sided pillar with a bevel, inspect the cut, cancel, apply to a free region, undo and reopen a saved copy. Later repeat with an artist-made head, checking for unexpected splits and distortion. Compare checker size across the cheeks, nose and poles.

## UV refinement

**Implemented in 0.6.1** — Use the **UV** menu in Edit mode. The [tools](../android/uv-tools.js) edit one mesh at a time. In Face mode choose the relevant faces. In Object mode the mesh is the selection. Use one texture at a time. Edits are undoable. None of these actions repaint the bitmap or check other islands for conflicts.

- **Pixel Snapping** remembers Whole pixels, Half pixels or Blockbench default across restarts. Opt in once. The [drag integration](../patches/pixel-grid.patch) uses actual bitmap dimensions for face, scale and vertex drags. Rounding can be skipped if it would flatten or flip a triangle. Box UV and moving artwork along with UVs retain their native placement rules.
- **Texel Density** measures pixels per local model unit using the square root of total pixel area divided by surface area. Choose Remember selection as reference on the floor, then Match density on another mesh. The reference survives project switches. Each selected island scales independently around its center and shifts inward if needed to fit. Check the remaining atlas space afterward. Exact density can produce fractional pixels.
- **Rectangularize UVs** fits connected open quad grids to their current UV bounds. It uses average 3D edge lengths per row and column. Leave caps out. Cut or unwrap a closed strip first.
- **Straighten Horizontally** or **Straighten Vertically** aligns selected UV vertices on selected faces to their mean row or column within each UV island. Each island needs at least two selected points to move. Separate copies across a seam no longer pull islands together. Use Shift to select multiple points. Straighten and Rectangularize respect Pixel Snapping.
- **Pin for Relax** protects the selected mesh vertices, including their copies across UV seams. Red markers appear in the UV editor and Relax preview. **Unpin for Relax** and **Clear Relax Pins** remove the constraints. Pins are stored in the .bbmodel and only constrain Relax.
