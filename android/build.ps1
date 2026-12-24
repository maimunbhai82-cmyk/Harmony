$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$tools = Join-Path $PSScriptRoot '../../AndroidTools'
$bt = if ($env:ANDROID_HOME) { Join-Path $env:ANDROID_HOME 'build-tools/35.0.0' } else { (Get-ChildItem $tools -Recurse -Filter aapt2.exe | Select-Object -First 1).DirectoryName }
$platform = if ($env:ANDROID_HOME) { Join-Path $env:ANDROID_HOME 'platforms/android-35/android.jar' } else { (Get-ChildItem $tools -Recurse -Filter android.jar | Select-Object -First 1).FullName }
if(!$env:JAVA_HOME){$env:JAVA_HOME=(Get-ChildItem $tools -Recurse -Filter javac.exe | Select-Object -First 1).Directory.Parent.FullName}
$env:Path="$env:JAVA_HOME\bin;$bt;$env:Path"
function Invoke-BuildTool($exe) {
    & $exe @args
    if($LASTEXITCODE -ne 0){throw "$exe failed ($LASTEXITCODE)"}
}
$out='build'
New-Item -ItemType Directory -Force "$out/assets","$out/classes" | Out-Null
Copy-Item ../app.js,../rooms.js,../style.css,offline.js "$out/assets"
$html=(Get-Content ../index.html -Raw -Encoding UTF8).Replace('<script src=/rooms.js>', '<script src=/offline.js></script><script src=/rooms.js>')
[IO.File]::WriteAllText("$PSScriptRoot/build/assets/index.html",$html)
Invoke-BuildTool aapt2.exe compile --dir res -o build/res.zip
Invoke-BuildTool aapt2.exe link -o build/base.apk -I $platform --manifest AndroidManifest.xml -A build/assets build/res.zip
Invoke-BuildTool javac.exe -encoding UTF-8 -source 8 -target 8 -classpath $platform -d build/classes MainActivity.java
Invoke-BuildTool jar.exe cf build/classes.jar -C build/classes .
Invoke-BuildTool java.exe -cp "$bt/lib/d8.jar" com.android.tools.r8.D8 --min-api 26 --lib $platform --output build build/classes.jar
Invoke-BuildTool jar.exe uf build/base.apk -C build classes.dex
Invoke-BuildTool zipalign.exe -f 4 build/base.apk build/aligned.apk
if(!(Test-Path debug.jks)){
 Invoke-BuildTool keytool.exe -genkeypair -keystore debug.jks -storepass android -keypass android -alias debug -keyalg RSA -keysize 2048 -validity 10000 -dname 'CN=Harmony Debug'
}
Invoke-BuildTool java.exe -jar "$bt/lib/apksigner.jar" sign --ks debug.jks --ks-pass pass:android --out Harmony.apk build/aligned.apk
Invoke-BuildTool java.exe -jar "$bt/lib/apksigner.jar" verify --verbose Harmony.apk
