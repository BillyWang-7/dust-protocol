# Run with Windows PowerShell 5.1; requires the locally installed zh-CN OneCore speech pack.
param([string]$Output='src/js/team-radio-audio.js')
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null=[Windows.Media.SpeechSynthesis.SpeechSynthesizer,Windows.Media.SpeechSynthesis,ContentType=WindowsRuntime]
$null=[Windows.Media.SpeechSynthesis.SpeechSynthesisStream,Windows.Media.SpeechSynthesis,ContentType=WindowsRuntime]
$as=[System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq ('IAsyncOperation'+[char]96+'1') } | Select-Object -First 1
$voices=@([Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices | Where-Object Language -eq 'zh-CN')
if(!$voices.Count){throw 'Install the local Mandarin (China) OneCore speech pack before rendering.'}
$sp=[Windows.Media.SpeechSynthesis.SpeechSynthesizer]::new()
$sp.Options.SpeakingRate=1.07
$tmp=Join-Path $env:TEMP ("dust-announcer-"+[guid]::NewGuid().ToString("N"))
[void][IO.Directory]::CreateDirectory($tmp)
$english=@'
$ErrorActionPreference="Stop"
Add-Type -AssemblyName System.Speech
$announcer=[System.Speech.Synthesis.SpeechSynthesizer]::new()
$voice=$announcer.GetInstalledVoices() | Where-Object {$_.VoiceInfo.Culture.Name -eq "en-US"} | Select-Object -First 1
if(!$voice){throw "A local English (United States) SAPI voice is required."}
$announcer.SelectVoice($voice.VoiceInfo.Name);$announcer.Rate=-1
Write-Output ("English: "+$voice.VoiceInfo.Name)
foreach($item in @( @("roundCTWin","Counter-Terrorists win."), @("roundTWin","Terrorists win.") )){
  $announcer.SetOutputToWaveFile((Join-Path $env:DUST_RADIO_TEMP ($item[0]+".wav")))
  $announcer.Speak($item[1]);$announcer.SetOutputToNull()
}
$announcer.Dispose()
'@
$env:DUST_RADIO_TEMP=$tmp
$encoded=[Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($english))
& pwsh.exe -NoProfile -EncodedCommand $encoded
if($LASTEXITCODE){throw "English SAPI render failed in PowerShell 7."}
Write-Output ("Mandarin: "+($voices.DisplayName -join ", "))
$phrases=[ordered]@{
 contact=@('发现敌人，准备接应。',0); contactA=@('A点有敌人。',0); contactB=@('B点有敌人。',0)
 bombSeenA=@('确认，炸弹在A点。',0); bombSeenB=@('确认，炸弹在B点。',0); bombDropped=@('炸弹掉了。',0)
 bombPlanted=@('炸弹已启动，先找位置。',1); plantA=@('A点下包了，守住。',0); plantB=@('B点下包了，守住。',0)
 timeLow=@('快没时间了，盯紧目标。',1); roundCTWin=@('Counter-Terrorists win.',-1); roundTWin=@('Terrorists win.',-1)
 reinforceA=@('我去支援A点。',0); reinforceB=@('我去支援B点。',0); support=@('我来掩护。',0); return=@('支援结束，我回原位。',0)
}
$phrases.Add("utilitySmoke",@("我先封烟。",0))
$phrases.Add("utilityFlash",@("闪光准备，别探头。",0))
$phrases.Add("utilityHE",@("手雷准备。",0))
$phrases.Add("utilityMolotov",@("我先铺火。",0))
$rate=16000
$out=[System.Collections.Generic.List[string]]::new()
$out.Add('// Generated offline from original Mandarin and English text with tools/render-team-radio.ps1.')
$out.Add('// PCM-16 source downsampled and companded to one byte per sample. No network or decoder is required.')
$out.Add('const TEAM_RADIO_SAMPLE_RATE=16000;')
$out.Add('const TEAM_RADIO_CLIPS=Object.freeze({')
try {
 foreach($key in $phrases.Keys){
  $m=[System.IO.MemoryStream]::new()
  if($phrases[$key][1] -eq -1){
   $e=[IO.File]::ReadAllBytes((Join-Path $tmp ($key+".wav")));$m.Write($e,0,$e.Length)
  } else {
   $sp.Voice=$voices[ [int]($phrases[$key][1] % $voices.Count) ]
   $op=$sp.SynthesizeTextToStreamAsync([string]$phrases[$key][0])
   $task=$as.MakeGenericMethod([Windows.Media.SpeechSynthesis.SpeechSynthesisStream]).Invoke($null,@($op));$task.Wait()
   $stream=[System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($task.Result)
   $stream.CopyTo($m);$stream.Dispose()
  }
  $b=$m.ToArray();$m.Dispose()
  $start=0;$count=0;$inRate=0
  for($i=12;$i -le $b.Length-8;){
   $n=[BitConverter]::ToInt32($b,$i+4);$tag=[Text.Encoding]::ASCII.GetString($b,$i,4)
   if($tag -eq 'fmt '){
    if([BitConverter]::ToUInt16($b,$i+8) -ne 1 -or [BitConverter]::ToUInt16($b,$i+10) -ne 1 -or [BitConverter]::ToUInt16($b,$i+22) -ne 16){throw 'Expected mono PCM16.'}
    $inRate=[BitConverter]::ToInt32($b,$i+12)
   }
   if($tag -eq 'data'){$start=$i+8;$count=[int]($n/2);break}
   $i+=8+$n+($n%2)
  }
  if(!$start -or !$count -or !$inRate){throw "Empty audio for $key"}
  $low=-1;$high=-1;$peak=0
  for($i=0;$i -lt $count;$i++){
   $v=[Math]::Abs([double]([BitConverter]::ToInt16($b,$start+$i*2)));$peak=[Math]::Max($peak,$v)
   if($v -gt 280){if($low -lt 0){$low=$i};$high=$i}
  }
  if($low -lt 0){throw "Silent rendered cue: $key"}
  $lo=[int][Math]::Max(0,$low-$inRate*.022);$hi=[int][Math]::Min($count,$high+$inRate*.084)
  $samples=[byte[]]::new([int][Math]::Floor(($hi-$lo)*$rate/$inRate))
  $power=0
  for($i=0;$i -lt $samples.Length;$i++){
   $first=[int][Math]::Floor($lo+$i*$inRate/$rate);$last=[int][Math]::Min($hi-1,[Math]::Floor($lo+($i+1)*$inRate/$rate))
   $sum=0;for($j=$first;$j -le $last;$j++){$sum+=[BitConverter]::ToInt16($b,$start+$j*2)}
   $edge=[Math]::Min(1,[Math]::Min($i,$samples.Length-1-$i)/72)
   $v=$sum*$edge*.79/(($last-$first+1)*$peak)
   $power+=$v*$v
   $q=[Math]::Round(127*[Math]::Sign($v)*[Math]::Log(1+255*[Math]::Abs($v))/[Math]::Log(256))
   $samples[$i]=[byte](128+$q)
  }
  $out.Add('  '+$key+':"'+[Convert]::ToBase64String($samples)+'",')
  Write-Output ($key+': '+[Math]::Round($samples.Length/$rate,2)+' s, RMS '+[Math]::Round([Math]::Sqrt($power/$samples.Length),3))
 }
} finally { $sp.Dispose(); Remove-Item -LiteralPath (Join-Path $tmp "roundCTWin.wav"),(Join-Path $tmp "roundTWin.wav") -ErrorAction SilentlyContinue; [IO.Directory]::Delete($tmp) }
$out.Add('});')
[IO.File]::WriteAllLines([IO.Path]::GetFullPath($Output),$out,[Text.UTF8Encoding]::new($false))

