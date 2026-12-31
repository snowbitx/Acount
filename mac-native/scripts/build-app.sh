#!/bin/bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
NATIVE_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
REPO_DIR="$(cd "$NATIVE_DIR/.." && pwd)"
VERSION="${1:-1.0.9}"
OUT_DIR="${OUT_DIR:-$REPO_DIR/dist-native}"
APP_DIR="$OUT_DIR/Coffer.app"

source "$HOME/.cargo/env"

echo "==> Building Rust core (release)…"
(cd "$NATIVE_DIR/core" && cargo build --release --offline)

echo "==> Preparing icon…"
mkdir -p "$OUT_DIR/icon.iconset"
ICON_SRC="$REPO_DIR/build/icon.png"
if [ ! -f "$ICON_SRC" ]; then
    ICON_SRC="$REPO_DIR/docs/screenshots/01-accounts.png"
fi
# Prefer repo icon.png; fall back to generating a simple blue icon via Python if needed
if [ -f "$REPO_DIR/build/icon.png" ]; then
    sips -z 16 16 "$REPO_DIR/build/icon.png" --out "$OUT_DIR/icon.iconset/icon_16x16.png" >/dev/null
    sips -z 32 32 "$REPO_DIR/build/icon.png" --out "$OUT_DIR/icon.iconset/icon_16x16@2x.png" >/dev/null
    sips -z 32 32 "$REPO_DIR/build/icon.png" --out "$OUT_DIR/icon.iconset/icon_32x32.png" >/dev/null
    sips -z 64 64 "$REPO_DIR/build/icon.png" --out "$OUT_DIR/icon.iconset/icon_32x32@2x.png" >/dev/null
    sips -z 128 128 "$REPO_DIR/build/icon.png" --out "$OUT_DIR/icon.iconset/icon_128x128.png" >/dev/null
    sips -z 256 256 "$REPO_DIR/build/icon.png" --out "$OUT_DIR/icon.iconset/icon_128x128@2x.png" >/dev/null
    sips -z 256 256 "$REPO_DIR/build/icon.png" --out "$OUT_DIR/icon.iconset/icon_256x256.png" >/dev/null
    sips -z 512 512 "$REPO_DIR/build/icon.png" --out "$OUT_DIR/icon.iconset/icon_256x256@2x.png" >/dev/null
    sips -z 512 512 "$REPO_DIR/build/icon.png" --out "$OUT_DIR/icon.iconset/icon_512x512.png" >/dev/null
    sips -z 1024 1024 "$REPO_DIR/build/icon.png" --out "$OUT_DIR/icon.iconset/icon_512x512@2x.png" >/dev/null
    iconutil -c icns "$OUT_DIR/icon.iconset" -o "$OUT_DIR/AppIcon.icns"
fi

echo "==> Compiling SwiftUI app…"
rm -rf "$APP_DIR" 2>/dev/null || mv "$APP_DIR" "/tmp/Coffer-app-old-$(date +%s)"
mkdir -p "$APP_DIR/Contents/MacOS" "$APP_DIR/Contents/Resources"

CACHE_DIR="$OUT_DIR/module-cache"
mkdir -p "$CACHE_DIR"

swiftc -O \
    -target arm64-apple-macos14.0 \
    -sdk "$(xcrun --show-sdk-path)" \
    -module-cache-path "$CACHE_DIR" \
    -import-objc-header "$NATIVE_DIR/Sources/CofferApp/coffer_core.h" \
    "$NATIVE_DIR"/Sources/CofferApp/*.swift \
    "$NATIVE_DIR/core/target/release/libcoffer_core.a" \
    -framework AppKit -framework SwiftUI -framework LocalAuthentication -framework Security -framework UniformTypeIdentifiers \
    -o "$APP_DIR/Contents/MacOS/Coffer"

cp "$NATIVE_DIR/Info.plist" "$APP_DIR/Contents/Info.plist"
/usr/libexec/PlistBuddy -c "Set :CFBundleShortVersionString $VERSION" "$APP_DIR/Contents/Info.plist"
/usr/libexec/PlistBuddy -c "Set :CFBundleVersion $VERSION" "$APP_DIR/Contents/Info.plist"

if [ -f "$OUT_DIR/AppIcon.icns" ]; then
    cp "$OUT_DIR/AppIcon.icns" "$APP_DIR/Contents/Resources/AppIcon.icns"
fi

codesign --force --deep --sign - "$APP_DIR"
echo "==> Built $APP_DIR ($(du -sh "$APP_DIR" | awk '{print $1}'))"
