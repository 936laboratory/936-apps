# 936-inference-service

936 laboratory 的模型客户端。Windows 与 Linux 使用 Electron，Android 使用原生 WebView 壳，三端共用同一套聊天界面与对话逻辑。

- 账号登录：浏览器设备授权、邮箱验证码、S256 PKCE，7 天令牌，退出即撤销。
- 模型切换：顶栏下拉菜单，包含 `936-0.1（local）`、`936-0.5（local）` 与 `936 laboratory API models` 分组；未登录时 API 分组显示 `login`。
- 本地权重：按设备能力分级检查后下载 GGUF；Windows 与 Linux 客户端内置 llama.cpp 运行时，下载完成后可直接本地对话。Android 仅下载权重，对话使用在线模型。
- 在线模型：登录后使用 936 laboratory API。
- 会话存储：Electron 使用系统加密存储，Android 使用 Keystore 与 AES-GCM；不保留数据的账号不写历史。
- 1.2.0 起客户端不再提供 API Key 登录；API Key 仅用于直接调用平台接口。

`936-1-Hydrogen` 在 `app/assets/client.js` 的模型注册表中预留，未启用且不渲染。

## 目录

```
app/                 客户端界面（由 build-ui.js 生成，已提交）
desktop/             Electron 主进程、预加载脚本、认证与本地推理服务
android/             Android WebView 壳、资源与打包脚本
web-ui/              聊天界面源文件（网站版同源）
local-runtime/       llama.cpp 运行时说明与聊天模板（二进制需脚本下载）
scripts/             运行时下载与 Linux 打包脚本
build-ui.js          从 web-ui 生成 app/
```

## 开发

需要 Node.js 22 或更新版本。

```sh
npm install
npm run build:ui        # 从 web-ui 重新生成 app/index.html 与 app/assets/chat.js
npm run fetch:runtime   # Windows：下载 Windows 与 Linux 的 llama.cpp 运行时
npm start
```

Linux 上使用 `npm run fetch:runtime:unix` 获取 Linux 运行时。

`app/` 已包含生成后的界面文件。直接修改 `app/` 会在下次运行 `build:ui` 时被覆盖；界面改动请改 `web-ui/`，客户端专属样式改 `app/assets/client.css`。

## 构建

### Windows

```sh
npm run fetch:runtime
npm run dist:win
```

安装包输出到 `build/desktop/936-inference-service-<version>-windows-x64-setup.exe`。安装器为当前用户安装，未做 Authenticode 签名。

### Linux

```sh
npm run fetch:runtime:unix
npm run dist:linux
npm run package:linux
```

输出 `build/936-inference-service-<version>-linux-x64.tar.gz`。解压后运行 `install.sh`，安装到当前用户目录。需要 x64 桌面、兼容的 glibc 与 Chromium 沙箱支持；`install.sh` 会给 `llama-server` 补上可执行权限。

### Android

需要 JDK 17、Android SDK 35（platform 35 与 build-tools 35.0.0）、Python 3，以及一个签名密钥。

```powershell
$env:ANDROID_SDK_ROOT = 'C:\path\to\android-sdk'
$env:JAVA_HOME = 'C:\path\to\jdk-17'
$env:ANDROID_KEYSTORE = 'C:\path\to\release.jks'
$env:ANDROID_KEY_ALIAS = '936inference'
$env:ANDROID_KEYSTORE_PASS_FILE = 'C:\path\to\keystore-pass.txt'
powershell -File android\build.ps1
```

未设置 `ANDROID_KEYSTORE` 时会输出未签名 APK，仅供本地检查。输出在 `build/android/`。最低 Android 7，要求较新的系统 WebView 与外部浏览器。

生成密钥示例：

```sh
keytool -genkeypair -v -keystore release.jks -alias 936inference -keyalg RSA -keysize 2048 -validity 10000
```

不要把密钥、密码文件或账号数据提交到仓库。

## 平台端点

客户端连接以下服务：

- `https://api.936laboratory.com` 模型与对话接口
- `https://accounts.936laboratory.com` 账号授权
- `https://download.936laboratory.com` 开放权重下载

端点写在 `app/assets/client.js`、`desktop/service.js` 与 `android/src/com/lab936/inference/MainActivity.java`。自建服务时请一并修改，并确认服务端允许对应的客户端来源。

## 本地运行时

`llama-server` 来自 llama.cpp（MIT License），版本固定在 `b13002`。下载脚本见 `scripts/fetch-runtime.ps1` 与 `scripts/fetch-runtime.sh`，细节见 `local-runtime/README.md`。仓库不包含模型权重，权重由客户端在用户确认后下载到 Electron 的 `userData/models`。

## 许可

本项目使用 MIT License。Electron、llama.cpp 及其运行时组件遵循各自的许可证。
