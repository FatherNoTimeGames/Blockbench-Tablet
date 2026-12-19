# Status

**Milestone** — Phase 7 tablet editing, 0.7.0, ready for hardware testing.

**Recent decisions** — [Mesh editing](INPUT.md#mesh-editing) covers source-to-target merges, face flattening and immediate Ctrl drag. [Pixel Art unwrap](UV.md#pixel-art-unwrap) prioritizes straight bevels, whole-pixel placement and a shared density for the bumper. [Relax](UV.md#relax-uvs), Pillar and conformal mapping remain available. See the [roadmap](ROADMAP.md).

**Verification** — The [geometry tests](../tests/unwrap.cjs) cover a 12-sided flared bumper, padding, snap, small regions, pillars, seams, Relax and pins. In packaged Chromium the [editor test](../tests/editor.cjs) exercised both welds with pen input, flatten on Y, Undo, and first-move selection using pen, touch and mouse. Checked partial unwrap, region bounds, UV dragging, Relax, transforms, picking, toolbar, exports and recovery with simulated input and storage. Tanner previously verified airplane mode, recovery and face mirror.

**Open** — Physical S Pen accuracy, tablet performance, [Android storage](ANDROID.md#tablet-check) and distortion on artist-made meshes need hardware checks. Packing around other UVs is deferred.

**Next task** — Unwrap the bumper and inspect bevel alignment. Test a weld beside a transform handle and a short Ctrl drag. Check the [tablet layout](TABLET-LAYOUT.md) in landscape.

**Recommended model** — Sol for tablet checks and routine adjustments. Astra for persistent distortion or input conflicts.

**Audit** — Reviewed through 7bfe3c0b983c73c9b9c17193c132c7c69c4eb8f8 and the 0.7.0 milestone changes, including the docs, links, dependency list, packaging, patch order and regression tests. Count with `git rev-list --count 7bfe3c0b983c73c9b9c17193c132c7c69c4eb8f8..HEAD`. Audit again at the next milestone or 20 commits.
