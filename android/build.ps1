$ErrorActionPreference='Stop'
$projectRoot=Split-Path $PSScriptRoot -Parent
$sdk='D:\1\tools\android\sdk';$buildTools=Join-Path $sdk 'build-tools\35.0.0'
$platform=Join-Path $sdk 'platforms\android-35\android.jar';$jdk='D:\1\tools\android\jdk-17.0.2'
$build=Join-Path $PSScriptRoot 'build';$assets=Join-Path $PSScriptRoot 'assets\www'
$privateSigning='D:\1\data\client-signing';$output=Join-Path $projectRoot 'build\android'
foreach($target in @($build,$assets)){
 $resolved=[IO.Path]::GetFullPath($target);$allowed=[IO.Path]::GetFullPath($PSScriptRoot)+[IO.Path]::DirectorySeparatorChar
 if(!$resolved.StartsWith($allowed,[StringComparison]::OrdinalIgnoreCase)){throw 'Build cleanup target outside Android workspace'}
 if(Test-Path -LiteralPath $resolved){Remove-Item -LiteralPath $resolved -Recurse -Force}
}
New-Item -ItemType Directory -Path $build,(Join-Path $build 'gen'),(Join-Path $build 'classes'),(Join-Path $build 'dex'),$assets,$output -Force|Out-Null
Copy-Item -Path (Join-Path $projectRoot 'app\*') -Destination $assets -Recurse -Force
& (Join-Path $buildTools 'aapt2.exe') compile --dir (Join-Path $PSScriptRoot 'res') -o (Join-Path $build 'res.zip')
if($LASTEXITCODE){throw 'Android resources failed'}
& (Join-Path $buildTools 'aapt2.exe') link -o (Join-Path $build 'base.apk') -I $platform --manifest (Join-Path $PSScriptRoot 'AndroidManifest.xml') -R (Join-Path $build 'res.zip') --java (Join-Path $build 'gen') --auto-add-overlay --min-sdk-version 24 --target-sdk-version 35
if($LASTEXITCODE){throw 'Android resource linking failed'}
& 'F:\Program Files\Python310\python.exe' (Join-Path $PSScriptRoot 'add-assets.py') (Join-Path $build 'base.apk') (Join-Path $PSScriptRoot 'assets')
if($LASTEXITCODE){throw 'Android asset packaging failed'}
$sources=@(Get-ChildItem (Join-Path $PSScriptRoot 'src'),(Join-Path $build 'gen') -Recurse -Filter '*.java'|ForEach-Object FullName)
& (Join-Path $jdk 'bin\javac.exe') -J-Xmx128m -encoding UTF-8 -source 8 -target 8 -classpath $platform -d (Join-Path $build 'classes') $sources
if($LASTEXITCODE){throw 'Android Java compilation failed'}
$classes=@(Get-ChildItem (Join-Path $build 'classes') -Recurse -Filter '*.class'|ForEach-Object FullName)
& (Join-Path $jdk 'bin\java.exe') -Xmx192m -cp (Join-Path $buildTools 'lib\d8.jar') com.android.tools.r8.D8 --lib $platform --min-api 24 --output (Join-Path $build 'dex') $classes
if($LASTEXITCODE){throw 'Android DEX compilation failed'}
& 'F:\Program Files\Python310\python.exe' -c "import zipfile,sys; z=zipfile.ZipFile(sys.argv[1],'a',compression=zipfile.ZIP_DEFLATED); z.write(sys.argv[2],'classes.dex'); z.close()" (Join-Path $build 'base.apk') (Join-Path $build 'dex\classes.dex')
if($LASTEXITCODE){throw 'Android dex packaging failed'}
& (Join-Path $buildTools 'zipalign.exe') -f -p 4 (Join-Path $build 'base.apk') (Join-Path $build 'aligned.apk')
if($LASTEXITCODE){throw 'Android zip alignment failed'}
$artifact=Join-Path $output '936-inference-service-1.3.0-android.apk'
$passFile=Join-Path $privateSigning 'android-pass.txt'
& (Join-Path $jdk 'bin\java.exe') -Xmx96m -jar (Join-Path $buildTools 'lib\apksigner.jar') sign --ks (Join-Path $privateSigning 'android.jks') --ks-key-alias 936inference --ks-pass ('file:'+$passFile) --out $artifact (Join-Path $build 'aligned.apk')
if($LASTEXITCODE){throw 'Android signing failed'}
& (Join-Path $jdk 'bin\java.exe') -Xmx96m -jar (Join-Path $buildTools 'lib\apksigner.jar') verify --verbose $artifact
if($LASTEXITCODE){throw 'Android signature verification failed'}
Get-Item -LiteralPath $artifact|Select-Object Name,Length
