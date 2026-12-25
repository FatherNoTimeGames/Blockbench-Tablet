# Status

**Milestone** — Phase 8 follow-up verified on 0.7.3. [Sprite sheet renderer](SPRITE-SHEETS.md) is in design review. Implementation awaits scope approval.

**Recent decisions** — [Select](INPUT.md#mesh-editing) hides transform handles. [Seam Tool](UV.md#marked-seams) uses Cut and Join with single taps and a batch menu command. [Crash diagnostics](ANDROID.md#crash-diagnostics) and [layer history and paste](INPUT.md#selection-and-paste) address memory pressure and unreliable Android clipboard access. [Mesh editing](INPUT.md#mesh-editing) covers source-to-target merges, face flattening and immediate Ctrl drag. [Pixel Art unwrap](UV.md#pixel-art-unwrap) now completes bevel loops and packs adjacent islands closer for painting. [Relax](UV.md#relax-uvs), Pillar and conformal mapping remain available. See the [roadmap](ROADMAP.md).

**Physical device** — Tanner confirmed on December 25, 2026 that stability, S Pen behavior and Android storage passed on 0.7.3. This establishes the baseline for future regression tests.

**Automated verification** — Verified Select, Move double taps, seam taps, mixed loops, Undo, Redo and one-time defaults in the packaged editor. The [geometry tests](../tests/unwrap.cjs) cover tapered armor, seam overrides, related island placement, a 12-sided flared bumper, padding, snap, small regions, pillars, seams, Relax and pins. In packaged Chromium the [editor test](../tests/editor.cjs) exercised both welds with pen input, flatten on Y, Undo, and first-move selection using pen, touch and mouse. Checked partial unwrap, region bounds, UV dragging, Relax, transforms, picking, toolbar, exports and recovery with simulated input and storage. Tanner previously verified airplane mode, recovery and face mirror.

**Open** — The cause of the reported exit to the home screen is unconfirmed. Check distortion on artist-made meshes, including the Kestrel case in [Pixel Art unwrap](UV.md#pixel-art-unwrap). Packing around other UVs is deferred.

**Next task** — Agree on the [first renderer milestone](SPRITE-SHEETS.md#first-milestone). On another exit, compare the timestamp and reason under Help → Last App Interruption with the incident.

**Recommended model** — Sol for tablet checks and routine adjustments. Astra for persistent distortion or input conflicts.

**Audit** — Reviewed through 9130cd0038bae92a924662e1131ea71af38cf843 and the 0.7.1 milestone changes, including the docs, links, dependency list, packaging, patch order and regression tests. Count with `git rev-list --count 9130cd0038bae92a924662e1131ea71af38cf843..HEAD`. Audit again at the next milestone or 20 commits.
