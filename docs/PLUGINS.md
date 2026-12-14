# Plugin evaluation

**Provisional.** Evaluate optional plugins alongside the relevant milestones. Prefer a pinned local-file trial before adding a plugin to the APK. The Android prototype blocks external requests, so an offline installation must load a local script or a packaged copy.

| Candidate | Fit | Recommendation |
|---|---|---|
| [Brush Tuna](https://github.com/SnaveSutit/brush-tuna) | Per-preset pressure settings and adjustable pressure curves | First trial during painting work, after the base S Pen controls pass. The upstream source is MIT licensed. Compare pressure, long pen holds, and finger navigation in both the 2D texture panel and 3D viewport. |
| [UV Locker](https://github.com/JannisX11/blockbench-plugins/tree/master/plugins/uv_locker) | Preserves UV mapping while moving mesh vertices | Trial on a painted low-poly mesh. Bundling rights unconfirmed. |
| [MTools](https://github.com/JannisX11/blockbench-plugins/tree/master/plugins/mesh_tools) | Edge-loop bridging, smoothing, subdivision, and projection tools | Optional modeling trial. Cubic projection leaves the organic unwrap milestone open. Bundling rights unconfirmed. |
| [IK Tools](https://github.com/JannisX11/blockbench-plugins/tree/master/plugins/two_bone_ik) | IK for posing and baking animations | Defer to an animation trial. Verify baked animation export to Godot and bundling rights first. |
| [Repeating Textures](https://github.com/JannisX11/blockbench-plugins/tree/master/plugins/repeating_textures) | MIT-licensed texture wrapping toggle | Skip for now. Generic Model in Blockbench 5.2.4 already supports per-texture wrapping. |
| [PBR Tools](https://github.com/JannisX11/blockbench-plugins/tree/master/plugins/pbr_preview) | Material maps and preview | Skip this version. Its listed maximum Blockbench version is 4.11.9. |
| [Brush Color Randomizer](https://github.com/JannisX11/blockbench-plugins/blob/master/plugins/brush_randomizer.js) | Click-driven lightening and darkening | Skip for now. Its code targets viewport clicks and lacks separate hue, saturation, and brightness ranges. |
| [UV Optimizer](https://github.com/MCNeteaseDevs/UV-Optimizer/blob/main/README.en.md) | Packs and merges existing per-face UVs in supported formats | Skip for organic meshes. Its documentation excludes Free/Generic models. |

Registry snapshot: [1c4e7e9](https://github.com/JannisX11/blockbench-plugins/tree/1c4e7e9fd4688aa02770c9ce0a9623a7a99a494f). Brush Tuna 1.0.6, UV Locker 1.0.0, MTools 2.1.0, IK Tools 2.6.1, and Repeating Textures 3.0.0 registered through the local-file loader in the bundled Blockbench 5.2.4 editor running in Chromium with external requests blocked. This verifies initial loading only. Tablet interaction, offline restart, and export checks remain open.

**Organic UV milestone.** No reviewed plugin supplies seam-aware flattening suitable for the target workflow. [xatlas](https://github.com/jpcy/xatlas) is a library to evaluate for UV chart generation and packing. Test how it handles artist-marked seams and a low-poly head before choosing it.
