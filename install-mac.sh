#!/bin/bash
# Installs or updates Kin and Kin Notch on a Mac with Apple Silicon.
#   bash install-mac.sh          both apps
#   bash install-mac.sh kin      only Kin
#   bash install-mac.sh notch    only Kin Notch
# It gets the newest releases from GitHub, checks each file, and copies the apps to /Applications.
# It needs no administrator password, no GitHub account and no developer tools. Your data stays.
set -euo pipefail

KIN_URL="${KIN_URL:-https://github.com/sinferous/kin/releases/latest/download}"
NOTCH_URL="${NOTCH_URL:-https://github.com/sinferous/kin-notch/releases/latest/download}"
APPS="${KIN_APPS_DIR:-/Applications}"
WHAT="${1:-all}"

stop() {
  echo "STOPPED: $*" >&2
  exit 1
}

case "$WHAT" in all | kin | notch) ;; *) stop "Use: install-mac.sh [kin|notch]" ;; esac
[ "$(uname -s)" = Darwin ] || stop "This script is for a Mac."
# uname says x86_64 in a terminal that runs under Rosetta, so ask for the processor itself.
[ "$(sysctl -n hw.optional.arm64 2>/dev/null || echo 0)" = 1 ] || stop "Kin needs a Mac with Apple Silicon (M1 or later)."
version="$(sw_vers -productVersion)"
major="${version%%.*}"
minor="$(echo "$version.0" | cut -d. -f2)"
if [ "$major" -lt 13 ] || { [ "$major" -eq 13 ] && [ "$minor" -lt 4 ]; }; then
  stop "Kin needs macOS 13.4 or later. This Mac has $version."
fi
[ -w "$APPS" ] || stop "You can not write to $APPS. Sign in as an administrator of this Mac."

# Kin closes its chats when it quits, so the user must quit it, not this script.
if [ "$WHAT" != notch ] && pgrep -f "^$APPS/Kin.app/Contents/MacOS/Kin" >/dev/null; then
  stop "Kin is open. Quit Kin (Cmd+Q), then run this again from Terminal, not from a terminal in Kin."
fi

work="$(mktemp -d)"
mounted=""
cleanup() {
  [ -z "$mounted" ] || hdiutil detach "$mounted" -force -quiet || true
  rm -rf "$work"
}
trap cleanup EXIT

# install <name> <url> <dmg> <bundle id>
install() {
  local name="$1" url="$2" dmg="$3" id="$4"
  local dir="$work/$dmg.d" app="$APPS/$1.app"
  mkdir -p "$dir/mount"
  echo "== $name: download"
  curl -fsSL --retry 3 -o "$dir/$dmg.sha256" "$url/$dmg.sha256" || stop "No release of $name at $url"
  curl -fL --retry 3 --progress-bar -o "$dir/$dmg" "$url/$dmg" || stop "The download of $name failed."
  (cd "$dir" && shasum -a 256 -c "$dmg.sha256") || stop "The file of $name is not the released one."

  echo "== $name: install"
  hdiutil attach "$dir/$dmg" -nobrowse -readonly -noautoopen -quiet -mountpoint "$dir/mount"
  mounted="$dir/mount"
  [ -d "$mounted/$name.app" ] || stop "$name.app is not in the disk image."
  # A complete copy first, so that a failure never leaves half an app.
  local fresh="$APPS/.$name.new.app"
  rm -rf "$fresh"
  ditto "$mounted/$name.app" "$fresh"
  hdiutil detach "$mounted" -quiet
  mounted=""
  [ "$(/usr/libexec/PlistBuddy -c 'Print CFBundleIdentifier' "$fresh/Contents/Info.plist")" = "$id" ] ||
    { rm -rf "$fresh"; stop "The app in the disk image is not $name."; }
  codesign --verify --deep "$fresh" || { rm -rf "$fresh"; stop "The copy of $name is damaged."; }
  # Without a paid Apple signature, macOS refuses an app that has the download mark.
  xattr -dr com.apple.quarantine "$fresh" 2>/dev/null || true
  if [ "$name" = "Kin Notch" ]; then
    pkill -f "^$app/Contents/MacOS/" 2>/dev/null && sleep 1 || true
  fi
  rm -rf "$app"
  mv "$fresh" "$app"
  open "$app"
  echo "== $name: installed in $app"
}

[ "$WHAT" = notch ] || install "Kin" "$KIN_URL" "Kin-arm64.dmg" "local.kin.app"
[ "$WHAT" = kin ] || install "Kin Notch" "$NOTCH_URL" "Kin-Notch-arm64.dmg" "app.kin.notch"
echo "DONE"
