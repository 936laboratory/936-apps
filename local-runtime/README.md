# 本地推理运行时

Windows 与 Linux 客户端在本地对话时使用 [llama.cpp](https://github.com/ggml-org/llama.cpp) 的 `llama-server`（MIT License）。仓库不提交第三方二进制，首次构建前先下载：

```sh
# Windows
npm run fetch:runtime

# Linux / macOS
npm run fetch:runtime:unix
```

脚本会把运行时放到：

- `local-runtime/win32-x64/llama-server.exe` 以及同目录 DLL
- `local-runtime/linux-x64/llama-server` 以及同目录共享库

`chat-template-936.txt` 与 `chat-template-qwen.txt` 会复制到两个目录，供 `llama-server --chat-template-file` 使用。下载版本固定在 `b13002`；升级时同步修改 `scripts/fetch-runtime.ps1`、`scripts/fetch-runtime.sh` 和 `desktop/service.js` 中的模型配置。

权重不随客户端分发。用户可以在客户端里下载 `936-0.1-Final-Q4_K_M.gguf` 与 `936-0.5-exp-3-Q4_K_M.gguf`，文件保存在 Electron 的 `userData/models` 目录。
