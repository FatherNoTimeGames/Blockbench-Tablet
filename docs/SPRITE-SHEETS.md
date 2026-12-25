# Sprite sheet renderer

Design review for a built-in, offline File → Export → Bake Sprite Sheet command. Keep the [plugin-free architecture](PLUGINS.md) and existing [Android export path](ANDROID.md#model-exports). No runtime changes yet.

## Artist workflow

- **Confirmed** — Default to the current pose with a rest pose option. Artists can capture a specific moment or return to the original pose without losing timeline position.
- **Confirmed** — Include camera presets for repeatable views. The initial list and controls are open.
- **Confirmed** — Reuse one rig and its animations. Change the modeled equipment and bake a complete set of sprites for each version. This lets the 3D geometry determine which surfaces appear in front.
- **Confirmed goal** — Render poses at the chosen output frame rate, including interpolated poses between keys. For a one-second loop at 12 fps, sample from 0 through 11/12 seconds. Eight directions give 96 cells. Avoid duplicating the start pose at the loop boundary.
- **Provisional** — Queue multiple clips or saved equipment configurations as a later batch feature. Sampling one clip works independently.
- **Deferred** — Independently composited equipment layers add occlusion problems and are unnecessary for the current workflow.

## First milestone

**Provisional** — Can a textured model produce a clean static sheet from several directions while keeping its scale, anchor and editor state intact?

Use an orthographic camera, adjustable elevation and starting angle, presets, a directional preview, shared framing and padding, and a transparent PNG. Verify an asymmetric character at several angles. Check selection highlights, clipping, cancellation, repeated exports and editor restoration. Review actual screenshots and exported sheets before expanding to animation.

**Open** — Decide whether to include a framing lock in the first milestone. A saved angle alone cannot preserve size across separate bakes. A longer weapon may require extra space. With a lock, retain the original scale and pivot, warn about clipping and let the artist enlarge the cell or deliberately refit all variants.

**Provisional next step** — Sample one animation at a time, with frames across columns and directions down rows. Verify timing, loop boundaries and shared framing before adding multi-clip jobs.
