# 一键发布到 GitHub Pages
# 用法：右键“使用 PowerShell 运行”，或在终端执行  powershell -ExecutionPolicy Bypass -File deploy.ps1

$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

# 1) 环境准备（Git / GitHub CLI 的默认安装路径）
foreach ($p in @('C:\Program Files\Git\cmd', 'C:\Program Files\GitHub CLI')) {
    if ((Test-Path $p) -and ($env:Path -notlike "*$p*")) { $env:Path = "$p;$env:Path" }
}

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    Write-Host "未找到 git，请先安装 Git for Windows。" -ForegroundColor Red
    Read-Host "按回车退出"; exit 1
}

# 2) 走本机代理（没有代理会自动跳过）
$proxy = (Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Internet Settings' -ErrorAction SilentlyContinue)
if ($proxy.ProxyEnable -eq 1 -and $proxy.ProxyServer) {
    $px = if ($proxy.ProxyServer -match '://') { $proxy.ProxyServer } else { "http://$($proxy.ProxyServer)" }
    git config --global http.https://github.com.proxy $px
}

# 3) 绑定远程仓库（已存在则跳过）
$remote = 'https://github.com/LingZhuZ/vocab-notebook.git'
$cur = (git remote get-url origin 2>$null)
if ($LASTEXITCODE -ne 0) {
    git remote add origin $remote
} elseif ($cur -ne $remote) {
    git remote set-url origin $remote
}

# 4) 提交并推送
$stamp = Get-Date -Format 'yyyy-MM-dd HH:mm'
git add -A
git -c core.quotepath=false commit -m "update $stamp"
if ($LASTEXITCODE -eq 0) {
    Write-Host "已提交本地修改，正在推送…" -ForegroundColor Cyan
} else {
    Write-Host "没有新的改动，直接推送…" -ForegroundColor DarkGray
}
git push origin main 2>&1 | Out-String | Write-Host

if ($LASTEXITCODE -eq 0) {
    Write-Host ""
    Write-Host "发布成功！" -ForegroundColor Green
    Write-Host "  在线访问：https://lingzhuz.github.io/vocab-notebook/" -ForegroundColor Green
    Write-Host "  （首次推送后需要等 30~60 秒，GitHub 才会完成部署）" -ForegroundColor DarkGray
} else {
    Write-Host ""
    Write-Host "推送失败。常见原因：" -ForegroundColor Yellow
    Write-Host "  1. 网络/代理问题：试着多跑一次本脚本" -ForegroundColor Yellow
    Write-Host "  2. 登录过期：在终端执行  gh auth login  重新授权" -ForegroundColor Yellow
}

Write-Host ""
Read-Host "按回车关闭窗口"
