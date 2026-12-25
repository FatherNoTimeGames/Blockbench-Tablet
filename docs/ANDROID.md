# Android prototype

The APK wraps Blockbench v5.2.4 at [the pinned upstream revision](https://github.com/JannisX11/blockbench/tree/a9603c8f144de07ef2fad03102fe0ef648ff014e). The wrapper serves bundled editor assets from a local WebView origin. Blockbench's normal Open Model action uses Android's document picker. The [tablet file integration](../patches/tablet-files.patch) routes project saves through the [editor bridge](../android/tablet-files.js) and [Android document provider](../android/src/net/fathernotimegames/blockbenchtablet/EditorActivity.java). The [export patch](../patches/project-storage.patch) routes standard file exports through the same Android bridge.

## Project saves

**Confirmed** — Save Project and the quick bar Save button use the document opened or saved in that tab. The first save of a new project suggests its name and asks for a writable Android folder, then remembers that folder for new projects. Save Project As lets you change the name or folder. Choose a subfolder such as Documents/Blockbench if Android disables selection of the current directory. The app requests access through the system picker. Existing files require explicit confirmation. Cancel leaves edits unsaved. The editor embeds texture data in the .bbmodel. Export standalone textures separately.

The writer checks for name collisions, copies the old bytes to temporary storage before replacing a file and attempts to restore them if writing fails. Document providers cannot guarantee atomic replacement. Keep a separate backup of important projects. If access expires or a file from an earlier version has only read permission, choose its folder again.

**Confirmed** — Check for unsaved work every five minutes while the editor is running. Keep Blockbench crash recovery independent.

**Provisional** — Store one autosave per edited tab in a separate IndexedDB database, up to ten recent snapshots across tabs and sessions. This protects manual saves from unconfirmed overwrites. Switching away from a changed tab also takes a snapshot. During an unfinished edit, skip tab-switch snapshots and keep one pending timer retry for the active project. Switching tabs cancels that retry to avoid capturing another project. Android can pause timers in the background. Open a copy from Autosaves on the start page and use Save Project to keep it. Clearing app storage or uninstalling removes these copies.

## Crash diagnostics

**Confirmed report** — A tablet running a pre-0.7.0 build sometimes dropped to the Android home screen. The cause on that device is open. In 0.7.1, **Help → Last App Interruption** displays the latest recorded renderer failure or relevant app exit. On Android 11 and newer the app queries Android’s recent exit history. Compare the timestamp with the incident. The report stays on the tablet and contains a time and reason, without project contents.

If the WebView renderer dies, the app disposes of that view and offers Reopen. Check Recover and Autosaves on the start page. Android can also terminate the entire process, which requires launching the app again. Only completed snapshots can be restored. Project and text export writes now encode in chunks to reduce peak memory.

**Verification** — With a 512 × 512 layer and 128 synthetic 2 × 2 edits, Chromium backing storage after garbage collection increased about 256 MiB on 0.6.3 and 1.5 MiB on 0.7.1. All 128 edits were retained. This measures buffer growth in the test, not total application memory. A 90-edit full-layer test kept 64 Undo steps. See [layer history](INPUT.md#selection-and-paste) for the tradeoff.

## Build

Use Linux, Node.js 22, JDK 17 or newer, Android SDK Platform 35 and Build Tools 35.0.1. Set ANDROID_SDK_ROOT or ANDROID_HOME, then run `./scripts/build-apk.sh`. The signed debug APK is written to `build/Blockbench-Tablet.apk`. Local rebuilds reuse the keystore under `build/`. An APK signed with a different key requires a fresh install.

The pinned upstream source, the patch, the Android wrapper, and the build script together reproduce the app. The build bundles Blockbench's license.

## Tablet check

1. Download and install the APK, then turn on airplane mode before the first launch.
2. In Blockbench, start a Generic Model and add a cube. Use File → Save Project to save the .bbmodel to a local project subfolder.
3. Close the app, reopen it in airplane mode, and use File → Open Model to open that .bbmodel. Verify the cube is intact.
4. Edit the cube and cancel Overwrite. Verify that the document is unchanged. Retry, confirm, and check that there is only one file. Save As to another folder under the same name. Confirm that further saves target the new file.
5. Make another edit, leave the editor active for five minutes, and open the start page. Check that the autosave includes the edit, the manual file does not, and recovery still works after an interrupted session.
6. Use File → Export → glTF. Confirm ASCII and Binary separately. Check the proposed extensions, cancel and retry, then open each saved model in a compatible viewer. Check that Recent Projects still lists only projects.

7. Save a painted PNG. Cancel once, confirm the texture still needs saving, then retry. Reopen the PNG and check transparency. Export two textures together and check each destination prompt.

## Model exports

The [sprite sheet command](SPRITE-SHEETS.md) uses the same queued picker for a single PNG or one ZIP with animation sheets and timing metadata. Both are binary downloads. The ZIP uses the JSZip already bundled with Blockbench. See the [renderer tablet check](SPRITE-SHEETS.md#tablet-check).

**Confirmed** — Confirm in the glTF options opens Android's Create Document picker for each .gltf or .glb export. The WebView cannot save these through the upstream browser download path. The editor passes JSON as text and base64-encodes binary GLB for the string bridge. Android decodes aligned chunks and signals success after closing the stream. Export leaves the project destination and recents unchanged. As of 0.6.3, standard exports including PNG textures, text and ZIP files use the picker in sequence. The editor sends an explicit binary flag so renaming a file cannot change how Android writes its bytes. A canceled write skips the success callback. Custom writers retain their own behavior. Input and layout work are tracked in the [roadmap](ROADMAP.md).

## Recent projects

The start page now shows a **Recent Projects** list alongside the existing **Open Model** button. It keeps up to 20 local .bbmodel documents, ordered by last access. Saving a project or selecting one in the picker adds it when the provider grants persistent read access. A recent entry reopens the original document and moves to the top. If a document becomes unavailable, use **Open Model** to locate it again.

To repeat the tablet check, install the update, turn on airplane mode, save a cube locally, and close the app. Reopen that project from **Recent Projects**, then open another .bbmodel through the picker and verify that both names appear after restarting. Test with locally stored files because cloud-backed documents can require a connection.

## Packaged regression test

Extract the APK into a scratch directory. With Playwright and Chromium installed, run `node tests/editor.cjs <extracted-directory>/assets/editor`. Set CHROME for a custom Chromium executable. The [test](../tests/editor.cjs) blocks external requests and simulates the Android bridge. It checks clipboard denial, paste placement, pixel-exact layered Undo and Redo, [mesh editing](INPUT.md#mesh-editing), seam isolation, PNG cancellation and retry, queued binary and text exports, and autosave restoration of a mesh, texture and keyed animation. See [physical device results](STATUS.md#status) for the separate native storage check.
