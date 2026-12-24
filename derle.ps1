# Programı geçici klasörde derler ve masaüstündeki "Bakım Takip" klasörüne koyar. Kayıtlara (Veri) dokunmaz.
$ErrorActionPreference = 'Stop'
$hedef = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Bakım Takip'
$gecici = Join-Path $env:TEMP 'bakim-takip-derleme'
Set-Location $PSScriptRoot
& .\.venv\Scripts\pyinstaller.exe --noconfirm --log-level WARN --onefile --windowed --name Bakim-Takip --icon "$PSScriptRoot\simge.ico" --distpath $gecici --workpath "$gecici\ara" --specpath $gecici --add-data "$PSScriptRoot\web;web" --hidden-import openpyxl --hidden-import xlrd baslat.py
if ($LASTEXITCODE) { throw 'Derleme başarısız.' }
$kurulum = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Bakim-Takip-Kurulum.exe'
Copy-Item "$gecici\Bakim-Takip.exe" $kurulum -Force
Get-Item $kurulum | Select-Object FullName, Length
& .\.venv\Scripts\python.exe -B guncelle.py $kurulum "$PSScriptRoot\surum.json"  # exe ile birlikte GitHub'a yüklenir
if (Get-Process Bakim-Takip -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$hedef\*" }) { throw 'Masaüstündeki program açık. Kapatıp tekrar deneyin.' }
Copy-Item "$gecici\Bakim-Takip.exe" $hedef -Force
Get-Item "$hedef\Bakim-Takip.exe" | Select-Object FullName, Length
