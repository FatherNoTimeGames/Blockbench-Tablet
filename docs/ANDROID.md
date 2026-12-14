# Android prototype

The APK wraps Blockbench v5.2.4 at [the pinned upstream revision](https://github.com/JannisX11/blockbench/tree/a9603c8f144de07ef2fad03102fe0ef648ff014e). The wrapper serves bundled editor assets from a local WebView origin. Blockbench's normal Open Model action uses Android's document picker. The [project storage patch](../patches/project-storage.patch) sends text .bbmodel saves through Android's Create Document picker. It signals success to Blockbench after the document provider closes the stream.

## Build

Use Linux, Node.js 22, JDK 17 or newer, Android SDK Platform 35 and Build Tools 35.0.1. Set ANDROID_SDK_ROOT or ANDROID_HOME, then run `./scripts/build-apk.sh`. The signed debug APK is written to `build/Blockbench-Tablet.apk`. Local rebuilds reuse the keystore under `build/`. An APK signed with a different key requires a fresh install.

The pinned upstream source, the patch, the Android wrapper, and the build script together reproduce the app. The build bundles Blockbench's license.

## Tablet check

1. Download and install the APK, then turn on airplane mode before the first launch.
2. In Blockbench, start a Generic Model and add a cube. Use File → Save Project to save the .bbmodel to Downloads through Android's picker.
3. Close the app, reopen it in airplane mode, and use File → Open Model to open that .bbmodel. Verify the cube is intact.
4. Try canceling a save and verify that the editor still allows you to retry the save.

The prototype focuses on .bbmodel projects. Other exports still use Blockbench's web download path. Input and layout work are tracked in the [roadmap](ROADMAP.md).

## Recent projects

The start page now shows a **Recent Projects** list alongside the existing **Open Model** button. It keeps up to 20 local .bbmodel documents, ordered by last access. Saving a project or selecting one in the picker adds it when the provider grants persistent read access. A recent entry reopens the original document and moves to the top. If a document becomes unavailable, use **Open Model** to locate it again.

For the next tablet check, install the update, turn on airplane mode, save a cube locally, and close the app. Reopen that project from **Recent Projects**, then open another .bbmodel through the picker and verify that both names appear after restarting. Test with locally stored files because cloud-backed documents can require a connection.
