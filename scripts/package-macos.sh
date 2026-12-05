#!/bin/bash
set -euo pipefail

root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
out="${1:-$root/dist}"
mkdir -p "$out"
out="$(cd -- "$out" && pwd)"
staging="$(mktemp -d "$out/.pkg-build.XXXXXX")"
trap 'rm -rf -- "$staging"' EXIT

verify_arches() {
    local archs
    archs=" $(/usr/bin/lipo -archs "$1") "
    if [[ "$archs" != *" arm64 "* || "$archs" != *" x86_64 "* ]]; then
        echo "安装包中的可执行文件需要同时支持 arm64 和 x86_64。" >&2
        exit 1
    fi
}

app="$staging/payload/圣诞树.app"
contents="$app/Contents"
resources="$contents/Resources"
info="$root/macos/Info.plist"
identifier="$(/usr/bin/plutil -extract CFBundleIdentifier raw -o - "$info")"
version="$(/usr/bin/plutil -extract CFBundleShortVersionString raw -o - "$info")"
minimum="$(/usr/bin/plutil -extract LSMinimumSystemVersion raw -o - "$info")"
if [[ "$version" != "$(cd "$root" && node -p "require('./package.json').version")" ]]; then
    echo "macOS Info.plist 与 package.json 的版本需要一致。" >&2
    exit 1
fi

mkdir -p "$contents/MacOS" "$resources" "$staging/module-cache"
node "$root/scripts/prepare-assets.js"
cp "$info" "$contents/Info.plist"
printf 'APPL????' > "$contents/PkgInfo"
/usr/bin/ditto --norsrc --noqtn "$root/public" "$resources/WebAssets"
cp "$root/macos/ChristmasTree.icns" "$resources/ChristmasTree.icns"
cp "$root/LICENSE" "$resources/LICENSE.txt"
(cd "$resources/WebAssets/hand" && /usr/bin/shasum -a 256 -c "$root/scripts/mediapipe.sha256")

sdk="$(/usr/bin/xcrun --sdk macosx --show-sdk-path)"
for arch in arm64 x86_64; do
    /usr/bin/xcrun --sdk macosx swiftc -swift-version 5 -O -parse-as-library \
        -sdk "$sdk" -target "${arch}-apple-macos${minimum}" \
        -module-cache-path "$staging/module-cache/$arch" \
        "$root"/macos/*.swift -o "$staging/ChristmasTree-$arch"
done
/usr/bin/lipo -create "$staging/ChristmasTree-arm64" "$staging/ChristmasTree-x86_64" \
    -output "$contents/MacOS/ChristmasTree"

if [[ -n "${MACOS_APP_SIGN_IDENTITY:-}" ]]; then
    /usr/bin/codesign --force --options runtime --timestamp --entitlements "$root/macos/Camera.entitlements" \
        --sign "$MACOS_APP_SIGN_IDENTITY" "$app"
else
    /usr/bin/codesign --force --sign - "$app"
fi
/usr/bin/codesign --verify --deep --strict --all-architectures --verbose=2 "$app"
verify_arches "$contents/MacOS/ChristmasTree"

/usr/bin/pkgbuild --analyze --root "$staging/payload" "$staging/components.plist"
if ! /usr/libexec/PlistBuddy -c 'Set :0:BundleIsRelocatable false' "$staging/components.plist" 2>/dev/null; then
    /usr/libexec/PlistBuddy -c 'Add :0:BundleIsRelocatable bool false' "$staging/components.plist"
fi
/usr/bin/pkgbuild --root "$staging/payload" --component-plist "$staging/components.plist" \
    --identifier "$identifier" --version "$version" --install-location /Applications --ownership recommended \
    "$staging/ChristmasTree-component.pkg"

/usr/bin/plutil -create xml1 "$staging/requirements.plist"
/usr/bin/plutil -insert os -json "[\"$minimum\"]" "$staging/requirements.plist"
/usr/bin/plutil -insert arch -json '["arm64","x86_64"]' "$staging/requirements.plist"
/usr/bin/plutil -insert home -bool NO "$staging/requirements.plist"
/usr/bin/productbuild --synthesize --product "$staging/requirements.plist" \
    --package "$staging/ChristmasTree-component.pkg" "$staging/Distribution.xml"

filename="christmas-tree-macos-$version.pkg"
if [[ -n "${MACOS_INSTALLER_SIGN_IDENTITY:-}" ]]; then
    /usr/bin/productbuild --distribution "$staging/Distribution.xml" --package-path "$staging" \
        --sign "$MACOS_INSTALLER_SIGN_IDENTITY" --timestamp "$staging/$filename"
else
    /usr/bin/productbuild --distribution "$staging/Distribution.xml" --package-path "$staging" "$staging/$filename"
fi

/usr/sbin/pkgutil --expand-full "$staging/$filename" "$staging/expanded"
package="$staging/expanded/ChristmasTree-component.pkg"
installed="$package/Payload/圣诞树.app"
[[ -d "$installed" ]]
/usr/bin/grep -Fq 'install-location="/Applications"' "$package/PackageInfo"
[[ ! -e "$package/Scripts" ]]
/usr/bin/codesign --verify --deep --strict --all-architectures "$installed"
verify_arches "$installed/Contents/MacOS/ChristmasTree"
(cd "$installed/Contents/Resources/WebAssets/hand" && /usr/bin/shasum -a 256 -c "$root/scripts/mediapipe.sha256" >/dev/null)

mv -f "$staging/$filename" "$out/$filename"
(cd "$out" && /usr/bin/shasum -a 256 "$filename" > "$filename.sha256")
printf 'Installer: %s\n' "$out/$filename"
