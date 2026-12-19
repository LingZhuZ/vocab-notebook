param([switch]$Force)
$ErrorActionPreference = "Stop"
$root = $PSScriptRoot
$wordsPath = Join-Path $root "words.json"
$audioDir = Join-Path $root "audio"
New-Item -ItemType Directory -Force -Path $audioDir | Out-Null

$data = Get-Content -LiteralPath $wordsPath -Raw -Encoding UTF8 | ConvertFrom-Json
Add-Type -AssemblyName System.Speech
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$voice = $synth.GetInstalledVoices() | Where-Object { $_.VoiceInfo.Culture.Name -eq "en-US" -and $_.Enabled } | Select-Object -First 1
if (-not $voice) { throw "No enabled en-US voice found" }
$synth.SelectVoice($voice.VoiceInfo.Name)
$synth.Rate = -1
$synth.Volume = 100
$format = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(22050, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)

$created = 0; $skipped = 0
foreach ($item in $data.words) {
  $word = [string]$item.word
  if (-not $word) { continue }
  $fileName = ($word.ToLowerInvariant() -replace '\s+', '_') + ".wav"
  $path = Join-Path $audioDir $fileName
  if ((Test-Path -LiteralPath $path) -and -not $Force) { $skipped++; continue }
  $synth.SetOutputToWaveFile($path, $format)
  $synth.Speak($word)
  $synth.SetOutputToNull()
  $created++
  Write-Output ("  {0} ({1} bytes)" -f $fileName, (Get-Item -LiteralPath $path).Length)
}
$synth.Dispose()
Write-Output ("Generated {0} audio file(s), skipped {1}, voice: {2}" -f $created, $skipped, $voice.VoiceInfo.Name)
