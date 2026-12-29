# 특강 문자 보내기 켜기. 예약 작업 EngcoreSms 가 5분마다 부르고, 이미 돌고 있으면 새로 켜지 않는다.
# 키는 key.xml 에 이 컴퓨터의 이 사용자만 풀 수 있게 잠겨 있다(save-key.ps1).
$dir = Join-Path $env:USERPROFILE 'engcore-sms'
$keyFile = Join-Path $dir 'key.xml'
if (-not (Test-Path $keyFile)) { exit 0 }
$log = Join-Path $dir 'log.txt'
if ((Test-Path $log) -and (Get-Item $log).Length -gt 2MB) { Move-Item $log (Join-Path $dir 'log-old.txt') -Force }
$c = Import-Clixml $keyFile
$env:SOLAPI_API_KEY = $c.UserName
$env:SOLAPI_API_SECRET = $c.GetNetworkCredential().Password
$env:SOLAPI_SENDER = '010-8851-1196'
$env:SMS_ACADEMY = '79ea0a71-d148-46ac-8c8f-a3a3e4961838'
cmd /c "node `"$dir\worker.mjs`" >> `"$log`" 2>&1"
