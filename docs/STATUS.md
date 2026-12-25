# Status

**Milestone** — 0.9.0 · [Bake Sprite Sheet](SPRITE-SHEETS.md), Phase 2 animated exports ready for tablet review. [Packaged results and limits](SPRITE-SHEETS.md#verification-and-limits).

**Recent decisions** — [Timed animation exports](SPRITE-SHEETS.md#animation-milestone) use one framing pass for all selected clips, including visible equipment. [Named views, Lock Scale and crop modes](SPRITE-SHEETS.md#camera-and-framing) keep equipment swaps consistent. [Select](INPUT.md#mesh-editing) hides transform handles. [Seam Tool](UV.md#marked-seams) uses Cut and Join with single taps and a batch menu command. [Crash diagnostics](ANDROID.md#crash-diagnostics) and [layer history and paste](INPUT.md#selection-and-paste) address memory pressure and unreliable Android clipboard access. [Mesh editing](INPUT.md#mesh-editing) covers source-to-target merges, face flattening and immediate Ctrl drag. [Pixel Art unwrap](UV.md#pixel-art-unwrap) now completes bevel loops and packs adjacent islands closer for painting. [Relax](UV.md#relax-uvs), Pillar and conformal mapping remain available. See the [roadmap](ROADMAP.md).

**Physical device** — Tanner confirmed on December 25, 2026 that stability, S Pen behavior and Android storage passed on 0.7.3. He reported a positive initial check of 0.8.0 and approved Phase 2. The new animation workflow still needs device verification.

**Automated verification** — Verified Select, Move double taps, seam taps, mixed loops, Undo, Redo and one-time defaults in the packaged editor. The [geometry tests](../tests/unwrap.cjs) cover tapered armor, seam overrides, related island placement, a 12-sided flared bumper, padding, snap, small regions, pillars, seams, Relax and pins. In packaged Chromium the [editor test](../tests/editor.cjs) exercised both welds with pen input, flatten on Y, Undo, and first-move selection using pen, touch and mouse. Checked partial unwrap, region bounds, UV dragging, Relax, transforms, picking, toolbar, exports and recovery with simulated input and storage. Tanner previously verified airplane mode, recovery and face mirror.

**Open** — The cause of the reported exit to the home screen is unconfirmed. Check distortion on artist-made meshes, including the Kestrel case in [Pixel Art unwrap](UV.md#pixel-art-unwrap). Packing around other UVs is deferred.

**Next task** — Run the [renderer tablet check](SPRITE-SHEETS.md#tablet-check) and review the captures before deciding on Phase 3 pixel processing and lighting. On another exit, compare the timestamp and reason under Help → Last App Interruption with the incident.

**Recommended model** — Sol for tablet checks and routine adjustments. Astra for persistent distortion or input conflicts.

**Audit** — Reviewed through 7d1ef4b5bd27bfe812542a8cfe4010e8181dfbfd and the 0.9.0 milestone changes. Checked docs, local links, dependencies, patch order, APK contents, signature and regression suites. Count with `git rev-list --count 7d1ef4b5bd27bfe812542a8cfe4010e8181dfbfd..HEAD`. Audit again at the next milestone or 20 commits.
