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
$phrases=[ordered]@{
 contact=@('敌人露头，注意接应。',0); contactA=@('诶点附近见敌。',0); contactB=@('比点附近见敌。',0)
 bombSeenA=@('确认西四在诶点。',0); bombSeenB=@('确认西四在比点。',0); bombDropped=@('看见西四落地。',0)
 bombPlanted=@('西四已经启动，先确认位置。',1); plantA=@('诶点已经下包，稳住。',0); plantB=@('比点已经下包，稳住。',0)
 timeLow=@('时间不多了，盯紧目标。',1); roundWin=@('这轮拿下，准备下一轮。',1); roundLoss=@('这轮丢了，下轮调整。',1)
}
$rate=12000
$out=[System.Collections.Generic.List[string]]::new()
$out.Add('// Generated offline from original Mandarin text with tools/render-team-radio.ps1.')
$out.Add('// PCM-16 source downsampled and companded to one byte per sample. No network or decoder is required.')
$out.Add('const TEAM_RADIO_SAMPLE_RATE=12000;')
$out.Add('const TEAM_RADIO_CLIPS=Object.freeze({')
try {
 foreach($key in $phrases.Keys){
  $sp.Voice=$voices[ [int]($phrases[$key][1] % $voices.Count) ]
  $op=$sp.SynthesizeTextToStreamAsync([string]$phrases[$key][0])
  $task=$as.MakeGenericMethod([Windows.Media.SpeechSynthesis.SpeechSynthesisStream]).Invoke($null,@($op));$task.Wait()
  $stream=[System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($task.Result)
  $m=[System.IO.MemoryStream]::new(); $stream.CopyTo($m);$b=$m.ToArray();$stream.Dispose();$m.Dispose()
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
  for($i=0;$i -lt $samples.Length;$i++){
   $first=[int][Math]::Floor($lo+$i*$inRate/$rate);$last=[int][Math]::Min($hi-1,[Math]::Floor($lo+($i+1)*$inRate/$rate))
   $sum=0;for($j=$first;$j -le $last;$j++){$sum+=[BitConverter]::ToInt16($b,$start+$j*2)}
   $edge=[Math]::Min(1,[Math]::Min($i,$samples.Length-1-$i)/72)
   $v=$sum*$edge*.86/(($last-$first+1)*$peak)
   $q=[Math]::Round(127*[Math]::Sign($v)*[Math]::Log(1+255*[Math]::Abs($v))/[Math]::Log(256))
   $samples[$i]=[byte](128+$q)
  }
  $out.Add('  '+$key+':"'+[Convert]::ToBase64String($samples)+'",')
  Write-Output ($key+': '+[Math]::Round($samples.Length/$rate,2)+' s')
 }
} finally { $sp.Dispose() }
$out.Add('});')
[IO.File]::WriteAllLines([IO.Path]::GetFullPath($Output),$out,[Text.UTF8Encoding]::new($false))

