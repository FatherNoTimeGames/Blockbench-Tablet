# Status

**Milestone** — Phase 3 tablet layout revision, version 0.3.2.

**Recent decisions** — [Tablet layout](TABLET-LAYOUT.md) covers the movable, customizable vertical bar. [Input and painting](INPUT.md) covers empty-space orbit, the element menu, highlight sampling and the limited palette. [Plugin review](PLUGINS.md) is closed. See the [roadmap](ROADMAP.md) for later phases.

**Verification** — Tanner confirmed airplane mode on the tablet. Chromium tests of the packaged editor at 80% passed a layered one-pixel highlight in both views, synthetic pen orbit in Edit and Paint, element menus after navigation, five-second strokes, and finger navigation. Both landscape layouts passed toolbar customization, restart, floating and docking, panel controls, undo, redo and save. [Recent projects](ANDROID.md#recent-projects) reopened with simulated storage. Tanner reported good results with 0.3.1 and a hard-to-hit Brush shortcut. The 0.3.2 tap test verified separate Brush and dropdown targets. See [texture stroke testing](INPUT.md#texture-stroke-testing) for the cursor and latency findings.

**Known issues and open questions** — Confirm the original highlight on the actual mesh, pen pressure, palm handling, long holds and toolbar reach on hardware. Tablet texture-stroke latency remains open. Organic UV algorithm selection is open.

**Next task** — Check the new Brush tap target on hardware. Review the open [face-centered mirror paint proposal](INPUT.md#face-centered-mirror-paint) if Tanner elects to proceed.

**Recommended model** — Sol for routine adjustments. Use Astra for persistent Android input conflicts and return to Sol once the event handling is settled.

**Audit** — Last audited commit 37697064ccecf1fb9ecac88c3eeef903d4da77df. Count with `git rev-list --count 37697064ccecf1fb9ecac88c3eeef903d4da77df..HEAD`. Audit again at the milestone or 20 commits, whichever comes first.
