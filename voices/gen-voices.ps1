# Generates the voice lines (WAV) with the English voices installed on Windows.
# For male voices install the English (US) speech pack: Settings > Time & language > Speech > Add voices.
# Usage : powershell -ExecutionPolicy Bypass -File voices\gen-voices.ps1
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType = WindowsRuntime]
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
function Await($op, [type]$t) { $task = $asTask.MakeGenericMethod($t).Invoke($null, @($op)); $task.Wait() | Out-Null; $task.Result }

$synth = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
$rtVoices = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices | Where-Object { $_.Language -like 'en*' }
Add-Type -AssemblyName System.Speech
$sapi = New-Object System.Speech.Synthesis.SpeechSynthesizer
$sapiVoices = $sapi.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -like 'en*' } | ForEach-Object { $_.VoiceInfo }
$data = Get-Content -Raw -Encoding UTF8 (Join-Path $here 'lines.json') | ConvertFrom-Json
$used = @{}
foreach ($c in @($data.callers) + @($data.peds)) {
  $rt = $null; $sv = $null
  foreach ($want in $c.voice) {
    $rt = $rtVoices | Where-Object { $_.DisplayName -like "*$want*" } | Select-Object -First 1; if ($rt) { break }
    $sv = $sapiVoices | Where-Object { $_.Name -like "*$want*" } | Select-Object -First 1; if ($sv) { break }
  }
  if (-not $rt -and -not $sv) { throw "No English voice found for $($c.id)" }
  $used[$c.id] = if ($rt) { $rt.DisplayName } else { $sv.Name }
  foreach ($t in $c.lines.PSObject.Properties) {
    $i = 0
    foreach ($line in $t.Value) {
      $out = Join-Path $here ("{0}_{1}_{2}.wav" -f $c.id, $t.Name, $i)
      $txt = [System.Security.SecurityElement]::Escape($line)
      if ($rt) {
        $ssml = "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-US'><voice name='$($rt.DisplayName)'><prosody pitch='$($c.pitch)' rate='$($c.rate)'>$txt</prosody></voice></speak>"
        $stream = Await ($synth.SynthesizeSsmlToStreamAsync($ssml)) ([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
        $reader = New-Object Windows.Storage.Streams.DataReader($stream.GetInputStreamAt(0))
        $n = [uint32]$stream.Size
        Await ($reader.LoadAsync($n)) ([uint32]) | Out-Null
        $bytes = New-Object byte[] $n; $reader.ReadBytes($bytes)
        [IO.File]::WriteAllBytes($out, $bytes)
        Write-Host "$out [$($rt.DisplayName)]"
      } else {
        $rp = [int](([double]::Parse($c.rate, [Globalization.CultureInfo]::InvariantCulture) - 1) * 100); $rs = if ($rp -ge 0) { "+$rp%" } else { "$rp%" }
        $ssml = "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-US'><voice name='$($sv.Name)'><prosody pitch='$($c.pitch)' rate='$rs'>$txt</prosody></voice></speak>"
        $sapi.SetOutputToWaveFile($out); $sapi.SpeakSsml($ssml); $sapi.SetOutputToNull()
        Write-Host "$out [$($sv.Name)]"
      }
      $i++
    }
  }
}
# which voice each speaker got (the game deepens female-only fallbacks for male characters)
$used | ConvertTo-Json | Set-Content -Encoding UTF8 (Join-Path $here 'used.json')
