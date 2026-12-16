# Status

**Milestone** — Phase 6 [UV refinement](UV.md#uv-refinement) and [Island Lock](INPUT.md#island-lock), version 0.6.2, ready for tablet testing.

**Recent decisions** — Support density matching, straightening, quad grids, Relax pins and a persistent pixel grid. Prioritize in-place, pixel-aware relaxation over additional shape presets. The [unwrap prototype](UV.md#scope-and-verification) supports rounded pillars and marked seams. [Input](INPUT.md) covers S Pen and finger transforms, picking, painting and face mirror. [Android storage](ANDROID.md) covers project saves, autosave, recovery and glTF exports. See the [roadmap](ROADMAP.md) for deferred work.

**Verification** — The 0.6.2 packaged editor passed pen tests for 2D and 3D island picking, brush clipping, joined faces, sloped UV boundaries, offset layers, erasing, undo, unlocking and Face Mirror. Chromium verified UV actions, density sampling and matching, pin serialization, persistent snapping and a pen drag at two bitmap pixels per UV unit. Packaged Chromium tests verified Relax on a distorted 12-panel strip with untouched caps, strength preview, cancel and undo, plus a 128-face head proxy. Geometry tests cover pixel spacing, pinned perimeters, selection boundaries and thin islands. Offline geometry checks cover 8–24 sided pillars, bevels, a closed mesh without seams and a head proxy. In the packaged editor Chromium verified a 12-sided cylinder, three islands, atlas region bounds, cancel and undo. A marked seam opened the selected shaft as one island without changing the caps. The 128-face head proxy opened as one island with distortion near the poles. Tanner previously confirmed airplane mode, recovery and face mirror. Earlier Chromium tests covered pen and touch transforms, painting, toolbar layout, saves and glTF export with simulated storage.

**Open** — Tablet performance, pen pressure and latency, native picker and overwrite checks, transform feel, and checker distortion on an artist-made organic mesh remain unverified.

**Next task** — Check [Island Lock](INPUT.md#island-lock) in both paint views on the tablet. Check [Relax UVs](UV.md#relax-uvs) on the pillar strip at whole and half pixels, then compare the checker and painted edge alignment. Test an organic asset when available before settling the next UV priorities.

**Recommended model** — Sol for the pillar test and routine UI changes. Use Astra for persistent distortion or solver changes, then return to Sol for integration.

**Audit** — Last audited commit e9baafb96e766782c78c5e6ebb4c841a7f715dc3. Reviewed the Phase 6 changes with the baseline, including docs, links, patch order, dependencies, build inputs and tests. Count with `git rev-list --count e9baafb96e766782c78c5e6ebb4c841a7f715dc3..HEAD`. Audit again at the milestone or 20 commits, whichever comes first.
