param([string]$Version = '')
$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path $PSScriptRoot -Parent
if (!$Version) {
  $Version = (Get-Content (Join-Path $projectRoot 'package.json') -Raw | ConvertFrom-Json).version
}

$sdk = $env:ANDROID_SDK_ROOT
if (!$sdk) { $sdk = $env:ANDROID_HOME }
if (!$sdk -or !(Test-Path -LiteralPath $sdk)) {
  throw 'Set ANDROID_SDK_ROOT (or ANDROID_HOME) to an Android SDK with platform 35 and build-tools 35.0.0.'
}
$buildTools = Join-Path $sdk 'build-tools\35.0.0'
$platform = Join-Path $sdk 'platforms\android-35\android.jar'
foreach ($required in @($buildTools, $platform)) {
  if (!(Test-Path -LiteralPath $required)) { throw "Missing Android SDK component: $required" }
}

$jdk = $env:JAVA_HOME
if (!$jdk -or !(Test-Path -LiteralPath (Join-Path $jdk 'bin\javac.exe'))) {
  throw 'Set JAVA_HOME to a JDK 17 installation.'
}
$javac = Join-Path $jdk 'bin\javac.exe'
$java = Join-Path $jdk 'bin\java.exe'

$python = Get-Command python -ErrorAction SilentlyContinue
if (!$python) { throw 'Python 3 is required on PATH (used to add assets and classes.dex to the APK).' }

$build = Join-Path $PSScriptRoot 'build'
$assets = Join-Path $PSScriptRoot 'assets\www'
$output = Join-Path $projectRoot 'build\android'
foreach ($target in @($build, $assets)) {
  $resolved = [IO.Path]::GetFullPath($target)
  $allowed = [IO.Path]::GetFullPath($PSScriptRoot) + [IO.Path]::DirectorySeparatorChar
  if (!$resolved.StartsWith($allowed, [StringComparison]::OrdinalIgnoreCase)) {
    throw 'Build cleanup target outside Android workspace'
  }
  if (Test-Path -LiteralPath $resolved) { Remove-Item -LiteralPath $resolved -Recurse -Force }
}
New-Item -ItemType Directory -Path $build, (Join-Path $build 'gen'), (Join-Path $build 'classes'), (Join-Path $build 'dex'), $assets, $output -Force | Out-Null

# The shared app UI is copied into the APK assets.
Copy-Item -Path (Join-Path $projectRoot 'app\*') -Destination $assets -Recurse -Force

& (Join-Path $buildTools 'aapt2.exe') compile --dir (Join-Path $PSScriptRoot 'res') -o (Join-Path $build 'res.zip')
if ($LASTEXITCODE) { throw 'Android resources failed' }

& (Join-Path $buildTools 'aapt2.exe') link -o (Join-Path $build 'base.apk') -I $platform --manifest (Join-Path $PSScriptRoot 'AndroidManifest.xml') -R (Join-Path $build 'res.zip') --java (Join-Path $build 'gen') --auto-add-overlay --min-sdk-version 24 --target-sdk-version 35
if ($LASTEXITCODE) { throw 'Android resource linking failed' }

& $python.Source (Join-Path $PSScriptRoot 'add-assets.py') (Join-Path $build 'base.apk') (Join-Path $PSScriptRoot 'assets')
if ($LASTEXITCODE) { throw 'Android asset packaging failed' }

$sources = @(Get-ChildItem (Join-Path $PSScriptRoot 'src'), (Join-Path $build 'gen') -Recurse -Filter '*.java' | ForEach-Object FullName)
& $javac -J-Xmx128m -encoding UTF-8 -source 8 -target 8 -classpath $platform -d (Join-Path $build 'classes') $sources
if ($LASTEXITCODE) { throw 'Android Java compilation failed' }

$classes = @(Get-ChildItem (Join-Path $build 'classes') -Recurse -Filter '*.class' | ForEach-Object FullName)
& $java -Xmx192m -cp (Join-Path $buildTools 'lib\d8.jar') com.android.tools.r8.D8 --lib $platform --min-api 24 --output (Join-Path $build 'dex') $classes
if ($LASTEXITCODE) { throw 'Android DEX compilation failed' }

& $python.Source -c "import zipfile,sys; z=zipfile.ZipFile(sys.argv[1],'a',compression=zipfile.ZIP_DEFLATED); z.write(sys.argv[2],'classes.dex'); z.close()" (Join-Path $build 'base.apk') (Join-Path $build 'dex\classes.dex')
if ($LASTEXITCODE) { throw 'Android dex packaging failed' }

& (Join-Path $buildTools 'zipalign.exe') -f -p 4 (Join-Path $build 'base.apk') (Join-Path $build 'aligned.apk')
if ($LASTEXITCODE) { throw 'Android zip alignment failed' }

$apksigner = Join-Path $buildTools 'lib\apksigner.jar'
$keystore = $env:ANDROID_KEYSTORE
if ($keystore) {
  if (!(Test-Path -LiteralPath $keystore)) { throw "ANDROID_KEYSTORE not found: $keystore" }
  $alias = $env:ANDROID_KEY_ALIAS
  if (!$alias) { $alias = '936inference' }
  $passFile = $env:ANDROID_KEYSTORE_PASS_FILE
  $pass = $env:ANDROID_KEYSTORE_PASS
  if ($passFile) {
    if (!(Test-Path -LiteralPath $passFile)) { throw "ANDROID_KEYSTORE_PASS_FILE not found: $passFile" }
    $ksPass = 'file:' + $passFile
  } elseif ($pass) {
    $ksPass = 'pass:' + $pass
  } else {
    throw 'Set ANDROID_KEYSTORE_PASS_FILE or ANDROID_KEYSTORE_PASS for the signing key.'
  }
  $artifact = Join-Path $output "936-inference-service-$Version-android.apk"
  & $java -Xmx96m -jar $apksigner sign --ks $keystore --ks-key-alias $alias --ks-pass $ksPass --out $artifact (Join-Path $build 'aligned.apk')
  if ($LASTEXITCODE) { throw 'Android signing failed' }
  & $java -Xmx96m -jar $apksigner verify --verbose $artifact
  if ($LASTEXITCODE) { throw 'Android signature verification failed' }
  Get-Item -LiteralPath $artifact | Select-Object Name, Length
} else {
  $artifact = Join-Path $output "936-inference-service-$Version-android-unsigned.apk"
  Copy-Item -LiteralPath (Join-Path $build 'aligned.apk') -Destination $artifact -Force
  Write-Warning 'ANDROID_KEYSTORE is not set. Wrote an unsigned APK; sign it before installing.'
  Get-Item -LiteralPath $artifact | Select-Object Name, Length
}
