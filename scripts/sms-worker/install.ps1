# 이 컴퓨터를 특강 문자 발송 컴퓨터로 만든다. 지우려면: Unregister-ScheduledTask EngcoreSms
$dir = Join-Path $env:USERPROFILE 'engcore-sms'
New-Item -ItemType Directory -Force $dir | Out-Null
Copy-Item (Join-Path $PSScriptRoot 'worker.mjs'), (Join-Path $PSScriptRoot 'run.ps1') $dir -Force
# 창이 깜박이지 않게 vbs 로 숨겨서 부르고, 끝날 때까지 기다려 예약 작업이 겹쳐 켜지지 않게 한다
Set-Content (Join-Path $dir 'run.vbs') "CreateObject(""WScript.Shell"").Run ""powershell -NoProfile -ExecutionPolicy Bypass -File """"$dir\run.ps1"""""", 0, True" -Encoding ascii
$action = New-ScheduledTaskAction -Execute 'wscript.exe' -Argument "`"$dir\run.vbs`""
$every = New-ScheduledTaskTrigger -Once -At (Get-Date).Date -RepetitionInterval (New-TimeSpan -Minutes 5)
$set = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit ([TimeSpan]::Zero)
Register-ScheduledTask -TaskName 'EngcoreSms' -Action $action -Trigger $every -Settings $set -Description '정수학원 특강 문자 보내기' -Force | Out-Null
'설치했습니다.'
