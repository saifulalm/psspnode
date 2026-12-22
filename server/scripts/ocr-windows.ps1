# OCR satu gambar pakai mesin OCR bawaan Windows (gratis, tanpa unduhan).
# Pemakaian: powershell -File ocr-windows.ps1 -Gambar <path> [-Bahasa en-US]
param(
  [Parameter(Mandatory = $true)][string]$Gambar,
  [string]$Bahasa = ''
)

$ErrorActionPreference = 'Stop'

# Helper menunggu operasi WinRT (PowerShell 5.1 tidak punya AsTask).
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTaskGenerik = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and
    $_.GetParameters().Count -eq 1 -and
    $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
  })[0]

function Tunggu($operasi, $tipe) {
  $asTask = $asTaskGenerik.MakeGenericMethod($tipe)
  $tugas = $asTask.Invoke($null, @($operasi))
  $tugas.Wait(-1) | Out-Null
  $tugas.Result
}

# Muat tipe WinRT
[Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime] | Out-Null
[Windows.Graphics.Imaging.BitmapDecoder, Windows.Foundation, ContentType = WindowsRuntime] | Out-Null
[Windows.Storage.StorageFile, Windows.Foundation, ContentType = WindowsRuntime] | Out-Null
[Windows.Globalization.Language, Windows.Foundation, ContentType = WindowsRuntime] | Out-Null

# Mesin OCR
if ($Bahasa -ne '') {
  $lang = New-Object Windows.Globalization.Language $Bahasa
  $mesin = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($lang)
} else {
  $mesin = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
}
if ($null -eq $mesin) { Write-Error 'Mesin OCR tidak tersedia'; exit 2 }

# Buka berkas
$penuh = (Resolve-Path $Gambar).Path
$berkas = Tunggu ([Windows.Storage.StorageFile]::GetFileFromPathAsync($penuh)) ([Windows.Storage.StorageFile])
$aliran = Tunggu ($berkas.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
$dekoder = Tunggu ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($aliran)) ([Windows.Graphics.Imaging.BitmapDecoder])
$bitmap = Tunggu ($dekoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])

# OCR
$hasil = Tunggu ($mesin.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])

$baris = foreach ($l in $hasil.Lines) { $l.Text }
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$baris -join "`n"
