# Programı geçici klasörde derler ve masaüstündeki "İşyurdu Satın Alma" klasörüne koyar. Kayıtlara (Veri) dokunmaz.
$ErrorActionPreference = 'Stop'
$hedef = Join-Path ([Environment]::GetFolderPath('Desktop')) 'İşyurdu Satın Alma'
$gecici = Join-Path $env:TEMP 'bakim-takip-derleme'
Set-Location $PSScriptRoot
& .\.venv\Scripts\pyinstaller.exe --noconfirm --log-level WARN --onefile --windowed --name Bakim-Takip --icon "$PSScriptRoot\simge.ico" --distpath $gecici --workpath "$gecici\ara" --specpath $gecici --add-data "$PSScriptRoot\web;web" --hidden-import openpyxl --hidden-import xlrd baslat.py
if ($LASTEXITCODE) { throw 'Derleme başarısız.' }
New-Item -ItemType Directory -Force "$PSScriptRoot\yayin" | Out-Null
$kurulum = "$PSScriptRoot\yayin\İşyurdu Satın Alma Kurulum.exe"
Copy-Item "$gecici\Bakim-Takip.exe" $kurulum -Force
Get-Item $kurulum | Select-Object FullName, Length
& .\.venv\Scripts\python.exe -B guncelle.py $kurulum "$PSScriptRoot\surum.json"  # exe ile birlikte GitHub'a yüklenir; exe'nin depodaki adı Bakim-Takip-Kurulum.exe kalmalı
if (-not (Test-Path -LiteralPath $hedef)) { 'Masaüstünde program klasörü yok, yalnız kurulum dosyası hazırlandı.'; return }
if (Get-Process | Where-Object { $_.Path -like "$hedef\*" }) { throw 'Masaüstündeki program açık. Kapatıp tekrar deneyin.' }
Copy-Item "$gecici\Bakim-Takip.exe" "$hedef\İşyurdu Satın Alma.exe" -Force
Get-Item "$hedef\İşyurdu Satın Alma.exe" | Select-Object FullName, Length
