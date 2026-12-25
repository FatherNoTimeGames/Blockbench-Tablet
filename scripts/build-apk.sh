#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
sdk="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-}}"
: "${sdk:?Set ANDROID_SDK_ROOT or ANDROID_HOME}"
tools="${ANDROID_BUILD_TOOLS:-$sdk/build-tools/35.0.1}"
platform="$sdk/platforms/android-35/android.jar"
upstream_tag=v5.2.4
upstream_sha=a9603c8f144de07ef2fad03102fe0ef648ff014e
build="$root/build"
source_dir="$build/blockbench"

test -f "$platform"
for tool in aapt2 d8 zipalign apksigner; do test -x "$tools/$tool"; done
mkdir -p "$build"
if [[ ! -d "$source_dir" ]]; then
    git clone --depth 1 --branch "$upstream_tag" https://github.com/JannisX11/blockbench.git "$source_dir"
fi
(
    cd "$source_dir"
    test "$(git rev-parse HEAD)" = "$upstream_sha"
    git restore js/modeling/mesh/seam_tool.ts js/misc.js js/outliner/types/mesh.js js/interface/main_tools.ts js/preview/preview.ts js/file_system.ts js/interface/start_screen.ts js/preview/OrbitControls.js js/interface/setup_settings.js js/interface/toolbars.ts js/texturing/painter.js js/uv/uv.js js/texturing/textures.js js/formats/bbmodel.js js/io/project.ts js/modeling/transform/transform_gizmo.js js/interface/menu_bar.ts
    git apply --unidiff-zero "$root/patches/project-storage.patch"
    git apply --unidiff-zero "$root/patches/recent-projects.patch"
    git apply --unidiff-zero "$root/patches/tablet.patch"
    git apply --unidiff-zero "$root/patches/face-mirror.patch"
    git apply --unidiff-zero "$root/patches/tablet-files.patch"
    git apply --unidiff-zero "$root/patches/pixel-grid.patch"
    git apply --unidiff-zero "$root/patches/island-lock.patch"
    git apply --unidiff-zero "$root/patches/area-select.patch"
    git apply --unidiff-zero "$root/patches/paint-clipboard.patch"
    git apply --unidiff-zero "$root/patches/tablet-selection.patch"
    cp "$root/android/island-lock.js" js/texturing/tablet_island_lock.js
    cp "$root/android/face-mirror.js" js/texturing/tablet_face_mirror.js
    npm ci --ignore-scripts
    npm run build-web
)

stage="$(mktemp -d "$build/stage.XXXXXX")"
trap 'rm -rf "$stage"' EXIT
editor="$stage/assets/editor"
mkdir -p "$editor/dist" "$stage/classes" "$stage/dex"
for path in assets content css font keymaps lang lib themes index.html favicon.png icon_full.png icon_maskable.png manifest.webmanifest LICENSE.MD; do
    cp -r "$source_dir/$path" "$editor/"
done
cp "$source_dir/dist/bundle.js" "$editor/dist/"
cp "$root/android/tablet-files.js" "$root/android/tablet.js" "$editor/"
cp "$root/android/tablet-history.js" "$root/android/mesh-tools.js" "$root/android/uv-tools.js" "$root/android/unwrap.js" "$root/android/tablet-uv.js" "$editor/"
cp "$root/android/tablet-layout.js" "$root/android/tablet-layout.css" "$editor/"
cp -r "$root/android/sprites" "$editor/"
sed -i '/meta name="viewport"/a\    <script src="tablet.js"></script><script src="tablet-files.js"></script>' "$editor/index.html"
sed -i '/<script src="tablet.js"/a\    <link rel="stylesheet" href="tablet-layout.css">\n    <script src="tablet-layout.js" defer></script><script src="unwrap.js" defer></script><script src="tablet-uv.js" defer></script><script src="uv-tools.js" defer></script><script src="mesh-tools.js" defer></script><script src="tablet-history.js" defer></script>' "$editor/index.html"
sed -i '/<script src="tablet-layout.js"/a\    <link rel="stylesheet" href="sprites/baker.css"><script src="sprites/capture.js" defer></script><script src="sprites/motion.js" defer></script><script src="sprites/clips.js" defer></script><script src="sprites/baker.js" defer></script>' "$editor/index.html"
mapfile -t java_sources < <(find "$root/android/src" -type f -name '*.java' | sort)
javac -source 17 -target 17 -classpath "$platform" -d "$stage/classes" "${java_sources[@]}"
jar --create --file "$stage/classes.jar" -C "$stage/classes" .
"$tools/d8" --release --lib "$platform" --min-api 26 --output "$stage/dex" "$stage/classes.jar"
"$tools/aapt2" link -I "$platform" --manifest "$root/android/AndroidManifest.xml" \
    -A "$stage/assets" -o "$stage/unsigned.apk"
(cd "$stage/dex" && zip -q "$stage/unsigned.apk" classes.dex)
"$tools/zipalign" -f 4 "$stage/unsigned.apk" "$stage/aligned.apk"
keystore="$build/tablet-debug.keystore"
if [[ ! -e "$keystore" ]]; then
    keytool -genkeypair -keystore "$keystore" -storepass android -keypass android \
        -alias androiddebugkey -dname 'CN=Blockbench Tablet Debug' -keyalg RSA \
        -validity 10000
fi
"$tools/apksigner" sign --ks "$keystore" --ks-pass pass:android \
    --out "$build/Blockbench-Tablet.apk" "$stage/aligned.apk"
"$tools/apksigner" verify --verbose "$build/Blockbench-Tablet.apk"
"$tools/aapt2" dump badging "$build/Blockbench-Tablet.apk" | awk '/^(package|sdkVersion|targetSdkVersion|launchable-activity):/'
