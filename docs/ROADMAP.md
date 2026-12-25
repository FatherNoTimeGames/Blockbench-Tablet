# Roadmap

**Confirmed direction.** Build on [Blockbench](https://github.com/JannisX11/blockbench) to preserve the existing asset workflow and focus development on Android usability and organic UVs.

**Provisional architecture.** Bundle a pinned upstream web build in an Android WebView. Keep Android storage and lifecycle, input handling, tablet UI, and UV changes modular. Pin the upstream revision and check build instructions, licensing, and compatibility before adopting dependencies. Document the upstream source locations as they are verified.

| Phase | Milestone | Check before expanding | Model |
|---|---|---|---|
| 0 | Project setup | Roadmap and first prototype criteria in the repo | Sol |
| 1 | Offline APK | Install on the target tablet, launch in airplane mode, create a model, save a local .bbmodel, close the app, and reopen the file intact | Sol |
| 2 | Touch and S Pen | Pen edits and paints while touch navigates in the viewport and 2D texture panel. A sustained pen stroke opens no menu. Full context actions remain reachable. | Sol for implementation. Astra if the event paths conflict. |
| 3 | [Tablet layout](TABLET-LAYOUT.md) | Common tools and modifiers are comfortable to reach in landscape at 80% scale | Sol |
| 4 | Painting workflow | Paint the same texture in the 2D panel and 3D viewport with reliable pressure and responsive navigation | Sol |
| 5 | [Mesh UV unwrap](UV.md) | Mark seams on a representative low-poly head, unwrap connected islands, and inspect a checker texture for distortion and unwanted splits or overlaps | Astra for algorithm selection and validation. Sol for established integration. |
| 6 | Advanced UV editing | Test [Relax](UV.md#relax-uvs) and [UV refinement](UV.md#uv-refinement) with a shared atlas. Test [Pixel Art unwrap](UV.md#pixel-art-unwrap). Stitching and obstacle-aware packing are deferred | Sol for standard controls. Astra for difficult geometry. |
| 7 | Tablet UI optimization pass | Check [target merges, flatten and Ctrl selection](INPUT.md#mesh-editing). On the Galaxy Tab S10 Lite in landscape, complete a model → unwrap → paint → save workflow with touch and S Pen. Check that common actions are easy to reach, panels leave enough working space, and dialogs fit on screen. | Sol |
| 8 | Stability and performance | Verify save and reopen, recovery, and responsiveness with representative projects on the tablet | Sol. Astra for difficult performance diagnosis. |

**Renderer extension** — [Static and animated sprite sheets](SPRITE-SHEETS.md#animation-milestone) are ready for Phase 2 tablet review. Provisional follow-ups are pixel processing and lighting, additional formats and saved presets, variation batches, then full release testing. Review each milestone before expanding.

**First prototype.** Can the stock web editor complete a local project round trip from an installed APK with the tablet offline? Use Blockbench's existing UI and a tiny sample mesh. Tanner reported a successful airplane-mode test. See the [input checks](INPUT.md) for pen and gesture coverage. GitHub Actions builds the APK.

**Provisional 1.0 target.** On the tablet, create or open an asset, mark and unwrap seams on an organic mesh, paint with the S Pen in 2D and 3D, and save and export with existing supported Blockbench formats. Review the 1.0 target after each tablet test. New rigging systems, motion capture, and Blender feature parity are deferred.

## Tablet UI optimization pass

**Confirmed milestone.** Revisit the initial tablet layout once the painting and UV workflows are available. Use a representative asset and test both the 3D viewport and 2D texture panel. Tune touch targets, panel collapse and resizing, placement of context and modifier controls, and access to common actions on the target tablet. Prioritize changes based on what gets in the way during that workflow.

## Usage and model switching

Use **Sol by default** for read-throughs, implementation with a known approach, UI, docs, CI, and verification. Use **Astra** for consequential architecture choices, hard pen/touch event conflicts, UV math, and problems that persist after two reasonable attempts. Switch back to Sol once the diagnosis and implementation approach are written down.

Batch related work within each milestone. Reuse prior findings, inspect diffs, automate repeatable builds, and deliver a testable APK when practical. At a handoff, update status with the next task, recommended model, reason, and any switch or return condition. Summarize what changed, what passed, and what needs a tablet check.
