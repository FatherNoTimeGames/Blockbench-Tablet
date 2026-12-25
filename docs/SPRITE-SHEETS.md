# Bake Sprite Sheet

**Phase 2 · 0.9.0** — Export a Generic Model as a static strip or a set of timed directional sheets. The [capture module](../android/sprites/capture.js) and [tablet dialog](../android/sprites/baker.js) ship in the APK, use the [Android export path](ANDROID.md#model-exports), and keep the [plugin-free architecture](PLUGINS.md).

## Quick start

1. Open a Generic Model in Textured, Solid or Colored Solid view. Show the cubes and meshes to include. For a specific animation frame, pause the timeline there before opening **File → Export → Bake Sprite Sheet**.
2. Choose a camera preset and tap one of the eight views. That view becomes row one. The arrows preview rows without changing their export order. Tap **Fit** to cycle through 1×, 2×, 4× and Fit. The yellow pivot and checkerboard are preview guides.
3. For **Static**, choose **Current pose** or **Rest pose**. For **Animation**, [choose your clips and timing](#animation-milestone). Set cell width, height and padding in pixels. Leave **Solid** off for transparency. **Smooth edges** renders at double resolution along each axis and downsamples the result.
4. Check the actual cell size over the preview and the sheet or batch summary at the bottom. Tap **Bake PNG** or **Bake ZIP** and choose a local destination. **Stop** abandons rendering. Canceling the Android picker leaves the model destination unchanged.
5. To reuse the scale, enable **Lock Scale** before closing the dialog, choose a crop mode, then change equipment in the same project tab and reopen the command. The lock and options last for that tab in this session. Reopening a saved project starts fresh.

For a static pose, the default 8 views at 128 × 128 produce a 128 × 1024 strip. In Godot, set Sprite2D Vframes to 8, Hframes to 1 and use nearest filtering for hard edges. Use the pivot readout in cell pixels from the top left when aligning separately cropped sheets. The PNG carries no pivot metadata.

## Artist workflow

- **Confirmed** — Default to the current pose with a rest pose option. Artists can capture a specific moment or return to the original pose without losing timeline position.
- **Confirmed** — Offer the same eight named views under each camera preset so artists can pick a view without guessing angles. Include Front, Back, Left, Right, Front Left, Front Right, Back Left and Back Right. The four diagonal views are three-quarter views.
- **Confirmed** — Reuse one rig and its animations. Change the modeled equipment and bake a complete set of sprites for each version. This lets the 3D geometry determine which surfaces appear in front.
- **Implemented** — Render poses at the chosen output frame rate, including interpolated poses between keys. For a one-second loop at 12 fps, sample from 0 through 11/12 seconds. Eight directions give 96 cells. Avoid duplicating the start pose at the loop boundary.
- **Deferred** — Saved visibility configurations and equipment queues. For now change the visible equipment between batches.
- **Deferred** — Independently composited equipment layers add occlusion problems and are unnecessary for the current workflow.

## Camera and framing

**Implemented** — The camera starts at the north face (−Z) at 0°. The eight views run from Front toward the model’s right side in 45° increments. Start accepts custom angles. Overhead views rotate about the vertical axis. The two isometric presets start at 45°. Elevation is independent. Generic three-quarter and 2:1 use 30° elevation, true isometric uses 35.264°. Direction counts are 1, 2, 4, 8, 16 and 32.

Ground origin uses the project origin. Model center uses the bounds center. The anchor sets the reported pivot. The fit centers the combined projected bounds. An off-center pivot can fall outside a tight crop.

**Confirmed goal** — After an equipment change, preserve character scale and fit all visible equipment, including a spear extending beyond the previous frame. Exclude hidden parts and editor overlays.

**Confirmed** — **Lock Scale** preserves sprite size. Keep the orthographic pixels per model unit and the model anchor. Calculate one padded rectangle around the combined visible bounds of every requested view and every sampled pose. Apply it to every cell so the pivot stays at a consistent pixel position throughout the bake. A different bake can have different cell dimensions. Show the resulting size and pivot before export.

**Confirmed** — Offer two crop modes with Lock Scale. Both use one cell size and pivot throughout the sheet to prevent jitter.

- **Auto Crop (default)** fits the smallest pixel-aligned padded rectangle that contains all requested views and poses. It saves space, but the pivot offset may differ between sheets.
- **Expand Only** keeps the previous cell dimensions as a minimum and grows the frame only when needed to fit the visible geometry and padding. Switching back to smaller equipment preserves the larger frame.

## First milestone

**Phase 1 approved** — Can a textured model produce a clean static sheet from several directions while keeping its scale, anchor and editor state intact?

Use an orthographic camera, adjustable elevation and starting angle, presets, a directional preview, shared framing and padding, and a transparent PNG. Verify an asymmetric character at several angles. Check selection highlights, clipping, cancellation, repeated exports and editor restoration. Review actual screenshots and exported sheets before expanding to animation.

**Acceptance check** — Bake the same pose with a sword and a long spear using [Lock Scale](#camera-and-framing). Verify equal body height at matching angles, intact spear tips, and a stable ground anchor when cycling through views. Switch back to the sword. Auto Crop should return to the original size and Expand Only should retain the larger cell.

## Animation milestone

**Phase 2 approved** — Can the artist render all the required poses and directions without jitter, duplicated loop endpoints or changes to the original project? Use the same cell size, scale and pivot across clips to keep the feet aligned when changing actions. A single archive needs only one Android destination.

1. With at least one nonzero-length animation, tap **Animation**. Check clips to include them or tap **All**. Tap a name to include and preview it. **Only this** keeps just the highlighted clip.
2. Choose 1–60 whole FPS for the batch (default 12). Set **Start** and **End** in seconds and **Loop** for each clip. **Full range** resets the highlighted clip's times. Preview with **Play**, the frame slider and the view arrows. The preview can skip frames under load. Export samples every requested time.
3. Leave **PNG + JSON (ZIP)** on for timing and pivot data. Multiple clips always use ZIP. For just one sheet, uncheck it to save the PNG directly.
4. Bake. The first pass measures all sampled poses in all views. A long weapon may leave extra space around shorter poses. This keeps character size constant. The second pass renders one sheet at a time. **Stop** discards the batch before opening storage.

**Timing** — Each column samples the pose at start + column / FPS. For loops, stop before End and shorten the last interval as needed. For a one-shot, also sample exactly at End and hold that pose for one frame. Example at 12 FPS and eight views, Stride (1 s loop) has 12 columns, Thrust (0.75 s one-shot) has 10 and Lookout (1.5 s loop) has 18. The batch has 320 cells.

**Import** — Each numbered PNG has one direction per row, starting with the chosen view. In `sprites.json` version 1, `cell` gives width and height in pixels. `pivot` is relative to the cell's top left. `anchor` is in model units. Angles and elevation are degrees. Each animation lists the source name, file, dimensions, FPS, loop flag, time range and frames. Column and row indices start at zero. Times are seconds and durations are milliseconds. In Godot, slice each row into AtlasTextures, use AnimatedSprite2D with centering off and offset equal to the negative pivot, then set each SpriteFrames duration to durationMs × FPS / 1000.

**Implementation** — [Clip controls](../android/sprites/clips.js) store session settings. The [sampler and encoder](../android/sprites/motion.js) evaluate existing transform tracks for one clip at a time. The sampler temporarily sets timeline time, evaluates transforms synchronously, copies the pose, then restores transforms, parser state and time in a finally block before yielding. It skips effect tracks. The same sampler drives preview, bounds and export.

## Verification and limits

The renderer copies the visible model geometry, clears selection highlights on the copies and uses a separate orthographic camera. It borrows the built-in offscreen renderer and restores its size. Static capture reads the pose at dialog open. Existing editor playback may continue behind the dialog. Rest pose uses saved bone transforms and undeformed vertex positions. Complex IK, weighted meshes and expression-driven rigs need more coverage. Use deterministic transforms for repeatable exports. Animation controllers, layered clips, texture animation, helpers, sound, particles, billboards and backdrops are outside this phase.

**Provisional limits** — Cells up to 2048 px per side, at most 8192 px per sheet side, 4,194,304 pixels per sheet and per supersampled surface. At most 2,048 cells per batch and 16 MiB combined PNG payload in a ZIP. The raw estimate covers the largest RGBA sheet. The archive retains the compressed PNGs until saving. Geometry, the GPU, PNG encoding and Android's base64 transfer add memory. Bounds follow projected geometry, so fully transparent texture margins can leave spare space.

To reproduce, extract the APK as in the [packaged regression test](ANDROID.md#packaged-regression-test). With Playwright available, run `CHROME=/path/to/chromium node tests/sprites.cjs /path/to/assets/editor /path/to/results`. The [test](../tests/sprites.cjs) generates the [original CC0 courier fixture](../tests/sprite-model.cjs), screenshots and actual PNG files captured from the simulated Android bridge.

Run [animation checks](../tests/motion.cjs) with the same arguments in place of the static test. They also use the unzip command. The test creates a new CC0 animated model and verifies saved PNGs, timing data, editor restoration, failure handling and reference poses.

**0.8.0 results** — Packaged Chromium with SwiftShader, network blocked, simulated touch, pen and storage. Checked 32 PNG captures including a canceled picker, all direction counts, presets, custom angles, alpha, background, smoothing, invalid inputs, cancellation, repeating exports, model reload, two poses, hidden geometry, a bird and a cargo chest. Pixel checks verify padding and nonempty cells. The selection and rest-pose checks matched the baseline PNG byte for byte. A sword-to-spear swap changed Auto Crop from 112 × 128 to 112 × 176. Expand Only kept 128 × 176 on returning to the sword.

Four additional 128 × 1024 exports in that run took 389–557 ms each including simulated input. After garbage collection, JS heap use grew by 74,612 bytes and backing storage was unchanged. These are desktop measurements. Godot 4.8 headless imported the eight-row sheet and validated Sprite2D frame coordinates and dimensions. No graphical Godot display, Android emulator or physical tablet was tested for this version.

**0.9.0 results** — Using the APK's packaged files in offline Chromium with SwiftShader and simulated tablet input and storage, the three-clip example produced 320 cells across three sheets. The 128 × 128 cells shared one pivot and scale. All 448 cells across the batch, standalone loop and two range examples contained visible pixels and at least four transparent pixels of margin. Fifteen views sampled at five times, including interpolated poses, matched independent timeline renders pixel for pixel. Repeat exports produced identical PNGs and timing. Tested a fractional final interval, loop endpoints, static capture, invalid inputs, stopping, canceled save, injected sampling error, paused timeline restoration and landscape and portrait layouts.

Two batch renders took 6.1 and 6.7 seconds from tapping Bake to the simulated storage call. After garbage collection the second run showed 136,636 more JS heap bytes and no change to backing storage. This measures retained browser memory, not peak GPU or WebView usage. Godot 4.8 headless imported the three PNGs and JSON and constructed 24 directional animations with 320 frames. The APK signature matches 0.8.0. Android picker behavior, real pen input, device speed and memory stability still need verification for 0.9.0. No emulator or graphical Godot viewport was available.

## Tablet check

1. Install over 0.8.0. In airplane mode open Dune-Courier-Animated.bbmodel. Pause Stride at 0.25 seconds and open the baker.
2. With the S Pen, choose Animation, All, 12 FPS and eight directions. Tap Thrust, scrub, play and cycle views. Check the spear tip, shield and foot placement.
3. Stop one bake. Retry, cancel the picker, then save a ZIP. Check three PNGs with 12, 10 and 18 columns, eight rows each, and sprites.json. Confirm the original save destination is intact.
4. Check the timeline, selection, camera, painting and Undo on return. Try Lock Scale with a weapon swap. Repeat with an artist-made model. If the app exits, check Help → Last App Interruption.
