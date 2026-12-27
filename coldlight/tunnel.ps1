[CmdletBinding()]
param([switch]$Stop, [switch]$Renew)
# 冷光 COLDLIGHT 對外網址（Cloudflare 臨時隧道，https）：.\tunnel.ps1 開啟或查網址；-Renew 換一個新網址；-Stop 關閉
# 網址只有拿到的人才知道；隧道重開會換網址，遊戲更新（start.ps1 -Build -Restart）不會換
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$port = 6102
$exe = 'C:\Program Files (x86)\cloudflared\cloudflared.exe'
$dir = Join-Path $PSScriptRoot '.runtime'
$state = Join-Path $dir 'tunnel.json'
$conf = Join-Path $dir 'tunnel.yml'
$log = Join-Path $dir 'tunnel.log'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
function Get-Mine {
    if (-not (Test-Path -LiteralPath $state)) { return }
    $s = Get-Content -LiteralPath $state -Raw -Encoding UTF8 | ConvertFrom-Json
    $p = Get-CimInstance -ClassName Win32_Process -Filter "ProcessId=$($s.pid)"
    if ($p -and $p.CommandLine -like "*$conf*") { return $s }
}
$mine = Get-Mine
if ($Stop -or $Renew) {
    if ($mine) { Stop-Process -Id $mine.pid -Force }
    Remove-Item -LiteralPath $state -Force -ErrorAction SilentlyContinue
    if ($Stop) { Write-Output '對外網址已關閉。'; return }
} elseif ($mine) { Write-Output "已在執行 $($mine.url) (PID $($mine.pid))"; return }
# 只准公開編譯好的 dist：專案檔只要有一個讀得到，就表示那個埠不是正式伺服器（例如開發伺服器），不開隧道
foreach ($f in 'package.json', 'server.mjs', 'src/main.js', 'LEDGER.md', '.git/config', '@vite/client') {
    $code = & curl.exe -s -o NUL -m 8 -w '%{http_code}' "http://127.0.0.1:$port/$f"
    if ($code -ne '404') { throw "不開隧道：http://127.0.0.1:$port/$f 回應 $code，預期是 404。伺服器沒在跑，或這個埠讀得到專案檔。" }
}
# 一定要用專屬設定檔：不指定的話會讀到 ~/.cloudflared/config.yml，所有請求都會變成 404
[IO.File]::WriteAllText($conf, "url: http://127.0.0.1:$port`n")
Remove-Item -LiteralPath $log -Force -ErrorAction SilentlyContinue
$cmd = '"{0}" tunnel --no-autoupdate --config "{1}" --logfile "{2}" --loglevel info' -f $exe, $conf, $log
$si = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ ShowWindow = [uint16]0 }
$new = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $cmd; CurrentDirectory = $dir; ProcessStartupInformation = $si }
if ($new.ReturnValue -ne 0) { throw "啟動失敗，錯誤碼 $($new.ReturnValue)。" }
for ($i = 0; $i -lt 90; $i++) {
    Start-Sleep -Milliseconds 700
    $t = if (Test-Path -LiteralPath $log) { Get-Content -LiteralPath $log -Raw -ErrorAction SilentlyContinue } else { '' }
    if ($t -match 'https://[a-z0-9]+(?:-[a-z0-9]+)+\.[a-z]+\.com' -and $t -match 'Registered tunnel connection') {
        $url = [regex]::Match($t, 'https://[a-z0-9]+(?:-[a-z0-9]+)+\.[a-z]+\.com').Value
        [IO.File]::WriteAllText($state, (@{ pid = [int]$new.ProcessId; url = $url; at = (Get-Date).ToString('s') } | ConvertTo-Json))
        Write-Output "對外網址 $url (PID $($new.ProcessId))"; return
    }
    if (-not (Get-Process -Id $new.ProcessId -ErrorAction SilentlyContinue)) { throw "cloudflared 已結束，請看 $log" }
}
throw "60 秒內沒有拿到網址，請看 $log"
