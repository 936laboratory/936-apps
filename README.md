# 936-inference-service

Desktop and mobile client for 936 laboratory, version 1.3.0.

The client no longer has an account system: 936 laboratory retired accounts on 2026-12-13. Signing in now means pasting a 936 laboratory API key. The key is stored with the operating system's encrypted storage (Electron `safeStorage`, Android Keystore AES-GCM) and is never written to disk in plaintext or to any log. Keys are free and self-service at <https://api.936laboratory.com/try-936-models>; they expire after 14 days.

## What changed in 1.3.0

- **API key auth instead of accounts.** The start screen offers "continue with the 936 laboratory API", which opens a single text field for the key. The field is a plain text input on purpose so the key can be pasted and read back; the note under it explains that API usage is not billed and that key-based authentication exists to keep 936 laboratory compute reasonably utilised, with a link to create a key.
- **Four-language UI, chosen automatically at startup.** Simplified Chinese, Traditional Chinese, English and Japanese are detected from the system locale (`navigator.languages`); there is no manual language switch, matching 1.2.0's interface. Missing or unknown locales fall back to English.
- **No hard-coded models.** Chat and embedding models come from `GET /v1/models`; downloadable local weights come from the new public `GET /v1/downloads`. 1.2.0's built-in `936-0.1` / `936-0.5` table is gone.
- **Embedding models work in the chat view.** Any model whose `/v1/models` entry has `type: "embedding"` is listed in the model menu; sending a message calls `/v1/embeddings` and prints the returned vector as `{"model","dimensions","embedding":[...]}`. `936-embedding-2` (the 1207 snapshot, 384 dimensions) and the alias `936-embedding-2-1207` are both accepted.
- Everything else — top bar, drawer, model menu, composer, local weights panel — is the 1.2.0 interface, unchanged.

## Layout

- `app/` — the whole renderer UI: `index.html`, `assets/i18n.js` (four dictionaries), `assets/client.js` (gate, native bridge, `/api/*` adapters), `assets/chat.js` (conversation UI), CSS, icons, service worker.
- `desktop/` — Electron main process, preload bridge and `service.js`, which performs the actual API calls, key storage and llama-server management.
- `android/` — WebView shell (`MainActivity.java` implements the same action table in Java), manifest, and a script-only build that uses the installed Android SDK and JDK.
- `local-runtime/` — llama.cpp `llama-server` plus chat templates for Windows and Linux, shipped as Electron `extraResources`.
- `scripts/` — runtime fetching and Linux packaging helpers.

`app/` is the authoritative UI. The 1.2.0 build step that regenerated it from the retired website chat front end (`build-ui.js`, `web-ui/`) has been removed.

## Native action contract

The renderer calls `invoke(action, payload)` and receives `{ ok: true, data }` or `{ ok: false, code, message }`. Codes (`E_KEY_INVALID`, `E_KEY_MISSING`, `E_NETWORK`, `E_RATE_LIMITED`, `E_TOO_LONG`, `E_MODEL_UNKNOWN`, `E_UPSTREAM`, `E_RESPONSE_TOO_LONG`, `E_BUSY`, `E_UNSUPPORTED`, `E_STORE`, `E_NO_LOCAL_WEIGHTS`, `E_LOCAL_UNAVAILABLE`, `E_LOCAL_START`, `E_LOCAL_TIMEOUT`) are translated by the renderer, so native code carries no user-facing language.

Actions: `status`, `keySave`, `keyClear`, `models`, `downloads`, `deviceInfo`, `localModels`, `localDownload`, `chatLocal`, `chat`, `embedding`, `historyLoad`, `historySave`.

Conversation history is stored locally in encrypted storage and is no longer tied to an account or to an opt-in retention flag.

## Local inference

On Windows and Linux the packaged app bundles the llama.cpp server under `local-runtime/` (about 43 MB on Windows, 80 MB on Linux) and manages it automatically after weights are downloaded from the download site. The weights panel checks the device per model (936-0.1: 2 GB / 2 cores, 936-0.5: 4 GB / 4 cores) before offering a download. Android and the browser version can only download weights and use the API.

## Build

Build sequentially on the current low-memory host:

1. `powershell -File android/build.ps1` (JDK 17, Android SDK 35, signing identity outside source) — produces `build/android/936-inference-service-1.3.0-android.apk`.
2. `electron-builder --win nsis --x64` — produces `build/desktop/936-inference-service-1.3.0-windows-x64-setup.exe`.
3. `electron-builder --linux dir --x64`, then `scripts/package-linux.sh` — produces `build/936-inference-service-1.3.0-linux-x64.tar.gz` with `runtime/` and `install.sh`; `install-linux.sh` marks `llama-server` executable after copying and writes a desktop entry.

Windows installers are Authenticode-signed with the project's self-signed code-signing certificate (SHA-256 digest, RFC 3161 timestamp), applied as a post-build step: `signtool sign /f 936-codesign.pfx /fd sha256 /tr http://timestamp.digicert.com /td sha256 build/desktop/936-inference-service-1.3.0-windows-x64-setup.exe`. The private key is not in this repository. Because the issuing root is our own, the certificate is not in the system trust store: the first run may report an unknown publisher, and importing `936-codesign.cer` from the download site into Trusted Root Certification Authorities makes the publisher show as 936 laboratory. Linux requires an x64 graphical desktop, compatible glibc and Chromium sandbox support; the installer is per-user and needs no root. Android requires Android 7 or newer with a current system WebView, plus a browser for weight downloads.

Browser access (`app/` opened over HTTPS) keeps the API key in memory only and uses the same UI; it never intercepts API requests through the service worker.

## Installers

- Windows: <https://download.936laboratory.com/downloads/936-inference-service/936-inference-service-1.3.0-windows-x64-setup.exe>
- Linux: <https://download.936laboratory.com/downloads/936-inference-service/936-inference-service-1.3.0-linux-x64.tar.gz>
- Android: <https://download.936laboratory.com/downloads/936-inference-service/936-inference-service-1.3.0-android.apk>

## Licence

MIT, see `LICENSE`. The bundled llama.cpp runtime keeps its own licence in `local-runtime/LICENSE-llama.cpp.txt`.
