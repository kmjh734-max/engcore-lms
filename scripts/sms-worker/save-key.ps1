# 클립보드에 복사해 둔 솔라피 값을 잠가서 저장한다. 값은 화면에 찍지 않는다.
# save-key.ps1 key  → API KEY 를 복사한 뒤 / save-key.ps1 secret → API SECRET 을 복사한 뒤
param([Parameter(Mandatory)][ValidateSet('key', 'secret')][string]$part)
$dir = Join-Path $env:USERPROFILE 'engcore-sms'
New-Item -ItemType Directory -Force $dir | Out-Null
$v = (Get-Clipboard -Raw).Trim()
if ($v -notmatch '^[A-Za-z0-9]{12,64}$') { "클립보드 값이 키 모양이 아닙니다(길이 $($v.Length))"; exit 1 }
$tmp = Join-Path $dir 'key-id.txt'
if ($part -eq 'key') { Set-Content $tmp $v -Encoding ascii; "키 저장(길이 $($v.Length))" }
else {
  $id = (Get-Content $tmp -Raw).Trim()
  if ($id -eq $v) { '키와 시크릿이 같은 값입니다'; exit 1 }
  New-Object PSCredential($id, (ConvertTo-SecureString $v -AsPlainText -Force)) | Export-Clixml (Join-Path $dir 'key.xml')
  Remove-Item $tmp
  "시크릿 저장(길이 $($v.Length))"
}
Set-Clipboard -Value ' '
