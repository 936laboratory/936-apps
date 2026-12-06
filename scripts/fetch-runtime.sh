#!/bin/sh
set -eu
root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
tag=b13002
runtime="$root/local-runtime"
out="$runtime/linux-x64"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

url="https://github.com/ggml-org/llama.cpp/releases/download/$tag/llama-$tag-bin-ubuntu-x64.tar.gz"
if command -v curl >/dev/null 2>&1; then
  curl -L --fail --retry 3 -o "$tmp/llama.tar.gz" "$url"
else
  wget -O "$tmp/llama.tar.gz" "$url"
fi
tar -xzf "$tmp/llama.tar.gz" -C "$tmp"
server=$(find "$tmp" -type f -name llama-server | head -n 1)
if [ -z "$server" ]; then
  echo "llama-server not found in the Linux archive" >&2
  exit 1
fi
src=$(dirname "$server")
mkdir -p "$out"
cp -a "$src/llama-server" "$out/"
cp -a "$src"/*.so* "$out/"
cp "$runtime/chat-template-936.txt" "$runtime/chat-template-qwen.txt" "$runtime/LICENSE-llama.cpp.txt" "$out/"
echo "Runtime ready: $out"
