[CmdletBinding()]
param([switch]$Restart, [switch]$Build, [string[]]$Keep = @(), [int]$Port = 6102)
# 冷光 COLDLIGHT 正式版：.\start.ps1 啟動；-Build 先重新建置；-Restart 重新啟動服務；-Keep m1 沿用線上那份關卡檔（那一關正在重烤、檔案還沒湊齊時用）；-Port 換連接埠
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
# 這台電腦自己的設定（不進版控）：.runtime\local.env 一行一個「名稱=值」，環境變數已經有值的不動；.runtime\before-start.ps1 有的話先執行，丟出錯誤就不啟動
$mine = Join-Path $PSScriptRoot '.runtime\local.env'
if (Test-Path -LiteralPath $mine) { foreach ($line in Get-Content -LiteralPath $mine -Encoding UTF8) { if ($line -match '^(COLD_\w+)=(.*)$' -and -not [Environment]::GetEnvironmentVariable($Matches[1])) { Set-Item -Path "Env:$($Matches[1])" -Value $Matches[2].Trim() } } }
$first = Join-Path $PSScriptRoot '.runtime\before-start.ps1'
if (Test-Path -LiteralPath $first) { & $first $Port }
$log = Join-Path $(if ($env:COLD_LOGS) { $env:COLD_LOGS } else { Join-Path $PSScriptRoot '.runtime\logs' }) 'aigame.log'
if ($Build) {
    # 先建到別處再換過去，正在玩的人不會讀到半套檔案。放 node_modules 底下是因為開發伺服器會監看專案其他資料夾，被監看的資料夾不能改名
    $next = Join-Path $PSScriptRoot 'node_modules\.dist_next'; $live = Join-Path $PSScriptRoot 'dist'; $old = Join-Path $PSScriptRoot 'node_modules\.dist_old'
    Push-Location $PSScriptRoot
    try { & npm.cmd run build -- --outDir node_modules/.dist_next --emptyOutDir; if ($LASTEXITCODE -ne 0) { throw '建置失敗，正式版沒有變動。' } } finally { Pop-Location }
    foreach ($x in 'm0', 't1') { $d = Join-Path $next "assets\levels\$x"; if (Test-Path -LiteralPath $d) { Remove-Item -LiteralPath $d -Recurse -Force } }   # 開發用的白模與測試關不上線
    foreach ($x in $Keep) { $d = Join-Path $next "assets\levels\$x"; $s = Join-Path $live "assets\levels\$x"; if (-not (Test-Path -LiteralPath $s)) { throw "線上沒有關卡 $x。" }; if (Test-Path -LiteralPath $d) { Remove-Item -LiteralPath $d -Recurse -Force }; Copy-Item -LiteralPath $s -Destination $d -Recurse }
    if (Test-Path -LiteralPath $old) { Remove-Item -LiteralPath $old -Recurse -Force }
    if (Test-Path -LiteralPath $live) { Move-Item -LiteralPath $live -Destination $old }
    Move-Item -LiteralPath $next -Destination $live
    if (Test-Path -LiteralPath $old) { Remove-Item -LiteralPath $old -Recurse -Force }
}
if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'dist\index.html'))) { throw '還沒有建置，請先執行 .\start.ps1 -Build' }
$node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
$server = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot 'server.mjs')).Path
$cmd = '"{0}" "{1}" {2}' -f $node, $server, $port
$lan = [Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces() | Where-Object { $_.OperationalStatus -eq 'Up' -and @($_.GetIPProperties().GatewayAddresses).Count } | ForEach-Object { $_.GetIPProperties().UnicastAddresses } | Where-Object { $_.Address.AddressFamily -eq 'InterNetwork' } | Select-Object -First 1
$url = "http://localhost:$port/"; if ($lan) { $url += "，同一個網路的手機開 http://$($lan.Address):$port/" }
function Get-Listener { Get-CimInstance -Namespace root/StandardCimv2 -ClassName MSFT_NetTCPConnection -Filter "LocalPort=$port AND State=2" }
$on = @(Get-Listener)
if ($on.Count -gt 1) { throw "連接埠 $port 有多個監聽者，未變更任何程序。" }
if ($on.Count -eq 1) {
    $id = $on[0].OwningProcess
    $own = Get-CimInstance -ClassName Win32_Process -Filter "ProcessId=$id"
    if ($own.CommandLine -notlike "*$server*") { throw "連接埠 $port 由其他程序使用 (PID $id)，未變更該程序。" }
    if (-not $Restart) { Write-Output "已在執行 $url (PID $id)"; return }
    Stop-Process -Id $id -ErrorAction Stop
    Wait-Process -Id $id -Timeout 5 -ErrorAction SilentlyContinue
}
# 由 WMI 建立隱藏的 Node 程序，服務不會隨終端機關閉；WMI 不會帶目前視窗的環境變數（COLD_LOGS、COLD_ROOMS），要自己傳；權杖、密碼這類的不帶進服務
$si = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ ShowWindow = [uint16]0; EnvironmentVariables = [string[]]@(Get-ChildItem Env: | Where-Object { $_.Name -notmatch 'TOKEN|SECRET|PASSW|API_?KEY|CREDENTIAL|^CLAUDE|^ANTHROPIC' } | ForEach-Object { "$($_.Name)=$($_.Value)" }) }
$new = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $cmd; CurrentDirectory = $PSScriptRoot; ProcessStartupInformation = $si }
if ($new.ReturnValue -ne 0) { throw "啟動失敗，錯誤碼 $($new.ReturnValue)。" }
for ($i = 0; $i -lt 40; $i++) {
    Start-Sleep -Milliseconds 200
    if ((Get-Listener | Select-Object -ExpandProperty OwningProcess) -eq $new.ProcessId) { Write-Output "已啟動 $url (PID $($new.ProcessId))，記錄檔 $log"; return }
}
throw "服務沒有成功監聽 $port，請看 $log。"
