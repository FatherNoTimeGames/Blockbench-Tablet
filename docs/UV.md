# Mesh UV unwrap

**Phase 5 prototype, 0.5.0.** In Edit mode select one mesh and open **Mesh → Unwrap Mesh** or **UV → Unwrap Mesh**. In Face mode a nonempty selection defaults to just those faces. Other modes default to the whole mesh. A Blockbench cube needs conversion to a mesh first.

## Rounded pillar

Choose **Pillar** and the shaft's local axis, normally Y. The cut starts near local −Z for Y pillars. Rotate the cut in quarter turns to put it out of sight. The solver opens the side near the chosen direction, separates flat caps, and aligns the shaft vertically. On a straight capped cylinder expect one rectangular strip and two caps. A taper, bevel or sculpted profile can bend the strip. For stepped profiles, try unwrapping one band at a time or explicitly cutting around the trim.

The left preview shows islands over the texture. The right preview displays a checker on the selected geometry. Drag it to inspect the back. Set **Top left**, **Region size** and **Padding** in texture pixels. For the right half of a 256 × 256 texture, use (128, 0) and (128, 256). Leave some padding between islands. The tool does not reserve space for other faces already on the atlas. Choose an unused region. Confirm changes UVs in one undo step. Existing paint stays at the same pixel locations, so reassigned faces may show different paint.

## Marked seams

Use Blockbench's Seam Tool. Select edges and choose **Divide** to cut or **Auto** to remove the mark. Open **Unwrap Mesh** and choose **Marked seams**. Open borders and the boundaries of selected faces act as cuts. All other edges stay connected unless marked Divide. In Pillar mode **Join** overrides a generated cut. Generated cuts affect this layout only. They leave the saved seam marks intact.

For a head, start with a rear seam extending from the crown toward the chin. Inspect checker size as well as shape. Add cuts near distorted regions such as the poles. A closed surface without a usable opening, inconsistent winding, degenerate triangles, non-manifold edges, overlaps or a stalled solve can block confirmation. Adjust the seams or narrow the selection.

## Scope and verification

**Provisional decision** — Use a local [least squares conformal solver](../android/unwrap.js) to preserve angles on triangles while honoring Blockbench face corners and seam marks. It fixes two distant boundary vertices per island, normalizes island areas, checks for flips and intersections, and tries two shelf packing directions with a shared scale. The [dialog](../android/tablet-uv.js) draws a separate checker preview without replacing materials. The software preview uses triangle depth sorting and can show artifacts on concave surfaces. No external plugin, service or new runtime dependency is required.

**Limits** — One mesh, one texture per operation, at most 4096 selected faces. Larger solves may take time on the tablet. The check covers the new layout only. Separate tools for relaxation, pinning, stitching and pixel snapping remain deferred to [Phase 6](ROADMAP.md).

**Checks** — Run `node tests/unwrap.cjs`. On hardware, check a 12-sided pillar with a bevel, inspect the cut, cancel, apply to a free region, undo and reopen a saved copy. Later repeat with an artist-made head, checking for unexpected splits and distortion. Compare checker size across the cheeks, nose and poles.
