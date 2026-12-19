# Status

**Milestone** — Phase 8 stability and performance, 0.7.1, ready for hardware testing.

**Recent decisions** — [Crash diagnostics](ANDROID.md#crash-diagnostics) and [layer history and paste](INPUT.md#selection-and-paste) address memory pressure and unreliable Android clipboard access. [Mesh editing](INPUT.md#mesh-editing) covers source-to-target merges, face flattening and immediate Ctrl drag. [Pixel Art unwrap](UV.md#pixel-art-unwrap) prioritizes straight bevels, whole-pixel placement and a shared density for the bumper. [Relax](UV.md#relax-uvs), Pillar and conformal mapping remain available. See the [roadmap](ROADMAP.md).

**Verification** — The [geometry tests](../tests/unwrap.cjs) cover a 12-sided flared bumper, padding, snap, small regions, pillars, seams, Relax and pins. In packaged Chromium the [editor test](../tests/editor.cjs) exercised both welds with pen input, flatten on Y, Undo, and first-move selection using pen, touch and mouse. Checked partial unwrap, region bounds, UV dragging, Relax, transforms, picking, toolbar, exports and recovery with simulated input and storage. Tanner previously verified airplane mode, recovery and face mirror.

**Open** — The cause of the reported exit to the home screen is unconfirmed. Physical S Pen accuracy, tablet performance, [Android storage](ANDROID.md#tablet-check) and distortion on artist-made meshes need hardware checks. Packing around other UVs is deferred.

**Next task** — Test a long painting session, including Copy, Paste, drag and Place. On another exit, compare the timestamp and reason under Help → Last App Interruption with the incident.

**Recommended model** — Sol for tablet checks and routine adjustments. Astra for persistent distortion or input conflicts.

**Audit** — Reviewed through 9130cd0038bae92a924662e1131ea71af38cf843 and the 0.7.1 milestone changes, including the docs, links, dependency list, packaging, patch order and regression tests. Count with `git rev-list --count 9130cd0038bae92a924662e1131ea71af38cf843..HEAD`. Audit again at the next milestone or 20 commits.
