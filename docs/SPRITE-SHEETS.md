# Sprite sheet renderer

Design review for a built-in, offline File → Export → Bake Sprite Sheet command. Keep the [plugin-free architecture](PLUGINS.md) and existing [Android export path](ANDROID.md#model-exports). No runtime changes yet.

## Artist workflow

- **Confirmed** — Default to the current pose with a rest pose option. Artists can capture a specific moment or return to the original pose without losing timeline position.
- **Confirmed** — Offer the same eight named views under each camera preset so artists can pick a view without guessing angles. Include Front, Back, Left, Right, Front Left, Front Right, Back Left and Back Right. The four diagonal views are three-quarter views.
- **Confirmed** — Reuse one rig and its animations. Change the modeled equipment and bake a complete set of sprites for each version. This lets the 3D geometry determine which surfaces appear in front.
- **Confirmed goal** — Render poses at the chosen output frame rate, including interpolated poses between keys. For a one-second loop at 12 fps, sample from 0 through 11/12 seconds. Eight directions give 96 cells. Avoid duplicating the start pose at the loop boundary.
- **Provisional** — Queue multiple clips or saved equipment configurations as a later batch feature. Sampling one clip works independently.
- **Deferred** — Independently composited equipment layers add occlusion problems and are unnecessary for the current workflow.

## Camera and framing

**Provisional** — Choose elevation first, then a view using an eight-way selector with a live preview. The selected view starts a multidirectional bake. Offer a model-front setting for models authored facing another axis. At straight overhead, the views rotate the image around the vertical axis.

**Confirmed goal** — After an equipment change, preserve character scale and fit all visible equipment, including a spear extending beyond the previous frame. Exclude hidden parts and editor overlays.

**Provisional** — Call this option **Lock Scale**. Keep the orthographic pixels per model unit and the model anchor. Calculate one padded rectangle around the combined visible bounds of every requested view and, later, every sampled pose. Apply it to every cell so the pivot stays at a consistent pixel position throughout the bake. A different bake can have different cell dimensions. Show the resulting size and pivot before export.

**Confirmed** — Offer two crop modes with Lock Scale. Both use one cell size and pivot throughout the sheet to prevent jitter.

- **Auto Crop (default)** fits the smallest padded rectangle that contains all requested views and poses. It saves space, but the pivot offset may differ between sheets.
- **Expand Only** keeps the previous cell dimensions as a minimum and grows the frame only when needed to fit the visible geometry and padding. Switching back to smaller equipment preserves the larger frame.

## First milestone

**Provisional** — Can a textured model produce a clean static sheet from several directions while keeping its scale, anchor and editor state intact?

Use an orthographic camera, adjustable elevation and starting angle, presets, a directional preview, shared framing and padding, and a transparent PNG. Verify an asymmetric character at several angles. Check selection highlights, clipping, cancellation, repeated exports and editor restoration. Review actual screenshots and exported sheets before expanding to animation.

**Provisional check** — Bake the same pose with a sword and a long spear using [Lock Scale](#camera-and-framing). Verify equal body height at matching angles, intact spear tips, and a stable ground anchor when cycling through views. Switch back to the sword. Auto Crop should return to the original size and Expand Only should retain the larger cell.

**Provisional next step** — Sample one animation at a time, with frames across columns and directions down rows. Verify timing, loop boundaries and shared framing before adding multi-clip jobs.
