#!/bin/sh
set -eu
root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
version=$(node -p "require('$root/package.json').version")
unpacked="$root/build/desktop/linux-unpacked"
if [ ! -d "$unpacked" ]; then
  echo "Run npm run dist:linux first (missing build/desktop/linux-unpacked)." >&2
  exit 1
fi

stage="$root/build/linux-stage"
app="$stage/936-inference-service"
rm -rf "$stage"
mkdir -p "$app/runtime"
cp -a "$unpacked/." "$app/runtime/"
cp "$root/install-linux.sh" "$app/install.sh"
cp "$root/README.md" "$app/README.md"
if [ ! -f "$app/runtime/resources/app-icon.png" ]; then
  cp "$root/app/assets/icon-512.png" "$app/runtime/resources/app-icon.png"
fi

out="$root/build/936-inference-service-$version-linux-x64.tar.gz"
tar --mode=755 -czf "$out" -C "$stage" 936-inference-service
echo "Created $out"
