$ErrorActionPreference = 'Stop'
$tag = 'b13002'
$root = Split-Path $PSScriptRoot -Parent
$runtime = Join-Path $root 'local-runtime'
$winDir = Join-Path $runtime 'win32-x64'
$linuxDir = Join-Path $runtime 'linux-x64'
$temp = Join-Path ([IO.Path]::GetTempPath()) ("936-llama-" + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force -Path $temp, $winDir, $linuxDir | Out-Null

function Get-File([string]$Url, [string]$Out) {
  if (Get-Command curl.exe -ErrorAction SilentlyContinue) {
    & curl.exe -L --fail --retry 3 -o $Out $Url
    if ($LASTEXITCODE) { throw "Download failed: $Url" }
  } else {
    Invoke-WebRequest -UseBasicParsing -Uri $Url -OutFile $Out
  }
}

function Copy-Templates([string]$Target) {
  Copy-Item (Join-Path $runtime 'chat-template-936.txt') $Target -Force
  Copy-Item (Join-Path $runtime 'chat-template-qwen.txt') $Target -Force
  Copy-Item (Join-Path $runtime 'LICENSE-llama.cpp.txt') $Target -Force
}

try {
  if (!(Test-Path (Join-Path $winDir 'llama-server.exe'))) {
    Write-Host "Downloading llama.cpp $tag for Windows..."
    $winZip = Join-Path $temp 'win.zip'
    Get-File "https://github.com/ggml-org/llama.cpp/releases/download/$tag/llama-$tag-bin-win-cpu-x64.zip" $winZip
    $winExtract = Join-Path $temp 'win'
    Expand-Archive -LiteralPath $winZip -DestinationPath $winExtract -Force
    $winServer = Get-ChildItem $winExtract -Recurse -Filter 'llama-server.exe' | Select-Object -First 1
    if (!$winServer) { throw 'llama-server.exe not found in the Windows archive.' }
    $winSource = $winServer.Directory.FullName
    Copy-Item (Join-Path $winSource 'llama-server.exe') $winDir -Force
    Get-ChildItem $winSource -Filter '*.dll' | Copy-Item -Destination $winDir -Force
  } else {
    Write-Host 'Windows runtime already present, skipping download.'
  }
  Copy-Templates $winDir

  if (!(Test-Path (Join-Path $linuxDir 'llama-server'))) {
    Write-Host "Downloading llama.cpp $tag for Linux..."
    $linuxTar = Join-Path $temp 'linux.tar.gz'
    Get-File "https://github.com/ggml-org/llama.cpp/releases/download/$tag/llama-$tag-bin-ubuntu-x64.tar.gz" $linuxTar
    $linuxExtract = Join-Path $temp 'linux'
    New-Item -ItemType Directory -Force -Path $linuxExtract | Out-Null
    Push-Location $temp
    try { & tar.exe --force-local -xzf 'linux.tar.gz' -C 'linux' } finally { Pop-Location }
    if ($LASTEXITCODE) { Write-Warning 'tar reported symlink warnings; continuing if llama-server was extracted.' }
    $linuxServer = Get-ChildItem $linuxExtract -Recurse -Filter 'llama-server' | Select-Object -First 1
    if (!$linuxServer) { throw 'llama-server not found in the Linux archive.' }
    $linuxSource = $linuxServer.Directory.FullName
    Copy-Item (Join-Path $linuxSource 'llama-server') $linuxDir -Force
    Get-ChildItem $linuxSource -Filter '*.so*' | Copy-Item -Destination $linuxDir -Force
  } else {
    Write-Host 'Linux runtime already present, skipping download.'
  }

  # Windows cannot create the Linux SONAME symlinks; duplicate them instead.
  $normalize = @{
    'libmtmd.so.1' = 'libmtmd.so.1.1.1'
    'libmtmd.so' = 'libmtmd.so.1.1.1'
    'libggml-base.so' = 'libggml-base.so.1.2.0'
    'libggml.so.1' = 'libggml.so.1.2.0'
    'libggml.so' = 'libggml.so.1.2.0'
    'libllama-common.so' = 'libllama-common.so.1.1.1'
  }
  foreach ($name in $normalize.Keys) {
    $target = Join-Path $linuxDir $name
    $source = Join-Path $linuxDir $normalize[$name]
    if (!(Test-Path $target) -and (Test-Path $source)) { Copy-Item $source $target -Force }
  }
  Copy-Templates $linuxDir

  Write-Host 'Runtime ready:'
  Get-ChildItem $winDir | Measure-Object Length -Sum | ForEach-Object { "  win32-x64: $($_.Count) files, $([math]::Round($_.Sum / 1MB, 1)) MB" }
  Get-ChildItem $linuxDir | Measure-Object Length -Sum | ForEach-Object { "  linux-x64: $($_.Count) files, $([math]::Round($_.Sum / 1MB, 1)) MB" }
} finally {
  Remove-Item $temp -Recurse -Force -ErrorAction SilentlyContinue
}
