# Bake Sprite Sheet

**Phase 1 · 0.8.0** — Export one pose of a Generic Model as a vertical PNG strip. The [capture module](../android/sprites/capture.js) and [tablet dialog](../android/sprites/baker.js) ship in the APK, use the [Android export path](ANDROID.md#model-exports), and keep the [plugin-free architecture](PLUGINS.md).

## Quick start

1. Open a Generic Model in Textured, Solid or Colored Solid view. Show the cubes and meshes to include. For a specific animation frame, pause the timeline there before opening **File → Export → Bake Sprite Sheet**.
2. Choose a camera preset and tap one of the eight views. That view becomes row one. The arrows preview rows without changing their export order. Tap **Fit** to cycle through 1×, 2×, 4× and Fit. The yellow pivot and checkerboard are preview guides.
3. Choose **Current pose** or **Rest pose**. Set cell width, height and padding in pixels. Leave **Solid** off for transparency. **Smooth edges** renders at double resolution along each axis and downsamples the result.
4. Check the actual cell size over the preview and the full PNG size at the bottom. Tap **Bake PNG** and choose a local destination. **Stop** abandons rendering. Canceling the Android picker leaves the model destination unchanged.
5. To reuse the scale, enable **Lock Scale** before closing the dialog, choose a crop mode, then change equipment in the same project tab and reopen the command. The lock and options last for that tab in this session. Reopening a saved project starts fresh.

The default 8 views at 128 × 128 produce a 128 × 1024 strip. In Godot, set Sprite2D Vframes to 8, Hframes to 1 and use nearest filtering for hard edges. Use the pivot readout in cell pixels from the top left when aligning separately cropped sheets. The PNG carries no pivot metadata.

## Artist workflow

- **Confirmed** — Default to the current pose with a rest pose option. Artists can capture a specific moment or return to the original pose without losing timeline position.
- **Confirmed** — Offer the same eight named views under each camera preset so artists can pick a view without guessing angles. Include Front, Back, Left, Right, Front Left, Front Right, Back Left and Back Right. The four diagonal views are three-quarter views.
- **Confirmed** — Reuse one rig and its animations. Change the modeled equipment and bake a complete set of sprites for each version. This lets the 3D geometry determine which surfaces appear in front.
- **Confirmed goal** — Render poses at the chosen output frame rate, including interpolated poses between keys. For a one-second loop at 12 fps, sample from 0 through 11/12 seconds. Eight directions give 96 cells. Avoid duplicating the start pose at the loop boundary.
- **Provisional** — Queue multiple clips or saved equipment configurations as a later batch feature. Sampling one clip works independently.
- **Deferred** — Independently composited equipment layers add occlusion problems and are unnecessary for the current workflow.

## Camera and framing

**Implemented** — The camera starts at the north face (−Z) at 0°. The eight views run from Front toward the model’s right side in 45° increments. Start accepts custom angles. Overhead views rotate about the vertical axis. The two isometric presets start at 45°. Elevation is independent. Generic three-quarter and 2:1 use 30° elevation, true isometric uses 35.264°. Direction counts are 1, 2, 4, 8, 16 and 32.

Ground origin uses the project origin. Model center uses the bounds center. The anchor sets the reported pivot. The fit centers the combined projected bounds. An off-center pivot can fall outside a tight crop.

**Confirmed goal** — After an equipment change, preserve character scale and fit all visible equipment, including a spear extending beyond the previous frame. Exclude hidden parts and editor overlays.

**Confirmed** — **Lock Scale** preserves sprite size. Keep the orthographic pixels per model unit and the model anchor. Calculate one padded rectangle around the combined visible bounds of every requested view and, later, every sampled pose. Apply it to every cell so the pivot stays at a consistent pixel position throughout the bake. A different bake can have different cell dimensions. Show the resulting size and pivot before export.

**Confirmed** — Offer two crop modes with Lock Scale. Both use one cell size and pivot throughout the sheet to prevent jitter.

- **Auto Crop (default)** fits the smallest pixel-aligned padded rectangle that contains all requested views and poses. It saves space, but the pivot offset may differ between sheets.
- **Expand Only** keeps the previous cell dimensions as a minimum and grows the frame only when needed to fit the visible geometry and padding. Switching back to smaller equipment preserves the larger frame.

## First milestone

**Phase 1 approved** — Can a textured model produce a clean static sheet from several directions while keeping its scale, anchor and editor state intact?

Use an orthographic camera, adjustable elevation and starting angle, presets, a directional preview, shared framing and padding, and a transparent PNG. Verify an asymmetric character at several angles. Check selection highlights, clipping, cancellation, repeated exports and editor restoration. Review actual screenshots and exported sheets before expanding to animation.

**Acceptance check** — Bake the same pose with a sword and a long spear using [Lock Scale](#camera-and-framing). Verify equal body height at matching angles, intact spear tips, and a stable ground anchor when cycling through views. Switch back to the sword. Auto Crop should return to the original size and Expand Only should retain the larger cell.

**Provisional next step** — Sample one animation at a time, with frames across columns and directions down rows. Verify timing, loop boundaries and shared framing before adding multi-clip jobs.

## Verification and limits

The renderer copies the visible model geometry, clears selection highlights on the copies and uses a separate orthographic camera. It borrows the built-in offscreen renderer and restores its size. The editor timeline is never scrubbed. Playback can continue behind the dialog. Rest pose uses saved bone transforms and undeformed vertex positions. Complex rigs and animated textures need additional coverage. Helpers, particles, billboards and scene backdrops are outside this phase.

**Provisional limits** — Cells up to 2048 px per side, at most 8192 px tall per sheet, 4,194,304 pixels per sheet and per supersampled surface. The raw estimate covers one RGBA sheet. Geometry, the GPU, PNG encoding and Android's base64 transfer add memory. Bounds follow projected geometry, so fully transparent texture margins can leave spare space.

To reproduce, extract the APK as in the [packaged regression test](ANDROID.md#packaged-regression-test). With Playwright available, run `CHROME=/path/to/chromium node tests/sprites.cjs /path/to/assets/editor /path/to/results`. The [test](../tests/sprites.cjs) generates the [original CC0 courier fixture](../tests/sprite-model.cjs), screenshots and actual PNG files captured from the simulated Android bridge.

**0.8.0 results** — Packaged Chromium with SwiftShader, network blocked, simulated touch, pen and storage. Checked 32 PNG captures including a canceled picker, all direction counts, presets, custom angles, alpha, background, smoothing, invalid inputs, cancellation, repeating exports, model reload, two poses, hidden geometry, a bird and a cargo chest. Pixel checks verify padding and nonempty cells. The selection and rest-pose checks matched the baseline PNG byte for byte. A sword-to-spear swap changed Auto Crop from 112 × 128 to 112 × 176. Expand Only kept 128 × 176 on returning to the sword.

Four additional 128 × 1024 exports in that run took 389–557 ms each including simulated input. After garbage collection, JS heap use grew by 74,612 bytes and backing storage was unchanged. These are desktop measurements. Godot 4.8 headless imported the eight-row sheet and validated Sprite2D frame coordinates and dimensions. No graphical Godot display, Android emulator or physical tablet was tested for this version.

## Tablet check

1. Install over 0.7.3 and open Dune-Courier.bbmodel in airplane mode. Confirm menu access and tap the named views with the S Pen.
2. Bake eight directions. Cancel once in the picker, retry, then check transparency and the spear tip in the saved file.
3. Hide Spear, show Sword and lock scale. Swap back, then compare Auto Crop and Expand Only. Check that the feet remain aligned with the pivot.
4. Pause Stride at 0.25 seconds. Switch between poses and stop a 32-view bake. Return to the editor and check the timeline, selection, camera, painting and Undo.
5. Repeat with your own asset. If the app exits, check Help → Last App Interruption.
