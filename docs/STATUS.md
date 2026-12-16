# Status

**Milestone** — Phase 4 follow-up, version 0.4.2.

**Recent decisions** — [Model exports](ANDROID.md#model-exports) now use the Android picker for both glTF encodings. [Project saves](ANDROID.md#project-saves) covers folder selection, overwrite prompts and five-minute autosaves. [Tablet layout](TABLET-LAYOUT.md) covers the movable, customizable vertical bar. [Input and painting](INPUT.md) covers empty-space orbit, the element menu, highlight sampling, the limited palette, and [face-centered mirror paint](INPUT.md#face-centered-mirror-paint). [Plugin review](PLUGINS.md) is closed. See the [roadmap](ROADMAP.md) for later phases.

**Verification** — Packaged Chromium tests with simulated storage confirmed valid glTF JSON, byte-identical GLB after decoding, cancel and retry. Tanner confirmed face mirror and existing recovery on the tablet. Chromium with simulated Android storage verified Save, cancellation, Save As, picker and recent document targeting, and opening an unsaved copy after a simulated timer tick and reload. Tanner confirmed airplane mode on the tablet. Chromium tests of the packaged editor at 80% passed a layered one-pixel highlight in both views, synthetic pen orbit in Edit and Paint, element menus after navigation, five-second strokes, and finger navigation. Both landscape layouts passed toolbar customization, restart, floating and docking, panel controls, undo, redo and save. [Recent projects](ANDROID.md#recent-projects) reopened with simulated storage. Tanner reported good results with 0.3.1 and a hard-to-hit Brush shortcut. The 0.3.3 tap test verified separate Brush and dropdown targets. See [texture stroke testing](INPUT.md#texture-stroke-testing) for the cursor and latency findings. Packaged editor tests verified mirror painting on a cube face and a rectangular mesh quad, both views and axes, soft brush, eraser, clipping, offset layers, and undo.

**Known issues and open questions** — Confirm the original highlight on the actual mesh, pen pressure, palm handling, long holds and toolbar reach on hardware. Tablet texture-stroke latency remains open. Organic UV algorithm selection is open.

**Next task** — Verify the native glTF and GLB picker and run the [tablet save checks](ANDROID.md#tablet-check), including native permissions, overwrite and recovery. Confirm pressure and responsiveness before advancing the painting phase.

**Recommended model** — Sol for routine adjustments. Use Astra for persistent Android input conflicts and return to Sol once the event handling is settled.

**Audit** — Last audited commit 37697064ccecf1fb9ecac88c3eeef903d4da77df. Count with `git rev-list --count 37697064ccecf1fb9ecac88c3eeef903d4da77df..HEAD`. Audit again at the milestone or 20 commits, whichever comes first.
