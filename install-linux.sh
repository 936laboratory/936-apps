#!/bin/sh
set -eu
base=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
destination="$HOME/.local/opt/936-inference-service"
mkdir -p "$destination" "$HOME/.local/share/applications" "$HOME/.local/bin"
cp -R "$base/runtime/." "$destination/"
chmod u+x "$destination/936-inference-service" "$destination/chrome_crashpad_handler"
if [ -f "$destination/resources/local-runtime/llama-server" ]; then
  chmod u+x "$destination/resources/local-runtime/llama-server"
fi
ln -sf "$destination/936-inference-service" "$HOME/.local/bin/936-inference-service"
desktop="$HOME/.local/share/applications/936-inference-service.desktop"
printf '%s\n' '[Desktop Entry]' 'Type=Application' 'Name=936-inference-service' "Exec=\"$destination/936-inference-service\"" "Icon=$destination/resources/app-icon.png" 'Terminal=false' 'Categories=Utility;' > "$desktop"
printf '%s\n' 'Installed for the current user. Open 936-inference-service from the application menu.'
