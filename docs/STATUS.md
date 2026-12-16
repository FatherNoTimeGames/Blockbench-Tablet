# Status

**Milestone** — Phase 5 [mesh UV unwrap](UV.md), version 0.5.0, ready for tablet testing.

**Recent decisions** — The [unwrap prototype](UV.md#scope-and-verification) supports rounded pillars and marked seams. [Input](INPUT.md) covers S Pen and finger transforms, picking, painting and face mirror. [Android storage](ANDROID.md) covers project saves, autosave, recovery and glTF exports. See the [roadmap](ROADMAP.md) for deferred work.

**Verification** — Offline geometry checks cover 8–24 sided pillars, bevels, a closed mesh without seams and a head proxy. In the packaged editor Chromium verified a 12-sided cylinder, three islands, atlas region bounds, cancel and undo. A marked seam opened the selected shaft as one island without changing the caps. The 128-face head proxy opened as one island with distortion near the poles. Tanner previously confirmed airplane mode, recovery and face mirror. Earlier Chromium tests covered pen and touch transforms, painting, toolbar layout, saves and glTF export with simulated storage.

**Open** — Tablet performance, pen pressure and latency, native picker and overwrite checks, transform feel, and checker distortion on an artist-made organic mesh remain unverified.

**Next task** — Test the [rounded pillar](UV.md#rounded-pillar) and decide whether its proportions and seam placement work for a hand-painted atlas. Test an organic asset when available before settling the next UV priorities.

**Recommended model** — Sol for the pillar test and routine UI changes. Use Astra for persistent distortion or solver changes, then return to Sol for integration.

**Audit** — Last audited commit 19c1bff2b3ab146c7f82312b1add4ce412c1daa4. Reviewed the Phase 5 changes with the baseline, including docs, links, patch order, dependencies, build inputs and tests. Count with `git rev-list --count 19c1bff2b3ab146c7f82312b1add4ce412c1daa4..HEAD`. Audit again at the milestone or 20 commits, whichever comes first.
