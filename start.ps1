<#
  start.ps1 — Chạy HTTT quản lý đề tài NCKH (Nhóm 13)

  Cách dùng (PowerShell, đứng trong thư mục src):
    .\start.ps1               # nạp CSDL nếu chưa có, build, chạy API (5280) + giao diện (5273)
    .\start.ps1 -TaoLaiCSDL   # xóa và tạo sạch lại CSDL từ 01_schema.sql + 02_seed.sql rồi chạy

  Nếu bị chặn chạy script:  powershell -ExecutionPolicy Bypass -File .\start.ps1
  Script KHÔNG tắt tiến trình nào; cổng bận thì báo và dừng.
#>
param(
    [switch]$TaoLaiCSDL
)

$ErrorActionPreference = 'Stop'
$goc         = $PSScriptRoot
$thuMucCsdl  = Join-Path $goc 'database'
$thuMucApi   = Join-Path $goc 'backend\NCKH.Api'
$thuMucGD    = Join-Path $goc 'frontend'
$mayChu      = '(localdb)\MSSQLLocalDB'
$tenCsdl     = 'QL_DeTai_NCKH_Nhom13'
$congApi     = 5280
$congGiaoDien = 5273

function Ghi-Buoc([string]$noiDung) { Write-Host "==> $noiDung" -ForegroundColor Cyan }
function Dung-Loi([string]$noiDung) { Write-Host "LỖI: $noiDung" -ForegroundColor Red; exit 1 }

# ---------- 1. Kiểm tra công cụ ----------
Ghi-Buoc 'Kiểm tra công cụ (sqlcmd, sqllocaldb, dotnet, node, npm)'
foreach ($lenh in 'sqlcmd', 'sqllocaldb', 'dotnet', 'node', 'npm') {
    if (-not (Get-Command $lenh -ErrorAction SilentlyContinue)) { Dung-Loi "Không tìm thấy '$lenh' trong PATH." }
}

# ---------- 2. Kiểm tra cổng (không tắt tiến trình khác) ----------
Ghi-Buoc "Kiểm tra cổng $congApi (API) và $congGiaoDien (giao diện)"
$congBan = $false
foreach ($cong in $congApi, $congGiaoDien) {
    $ketNoi = Get-NetTCPConnection -LocalPort $cong -State Listen -ErrorAction SilentlyContinue | Sort-Object OwningProcess -Unique
    foreach ($k in $ketNoi) {
        $tienTrinh = Get-Process -Id $k.OwningProcess -ErrorAction SilentlyContinue
        $duongDan = if ($tienTrinh -and $tienTrinh.Path) { $tienTrinh.Path } else { '(không đọc được đường dẫn)' }
        Write-Host ("   Cổng {0} đang bị chiếm bởi {1} (PID {2}): {3}" -f $cong, $tienTrinh.ProcessName, $k.OwningProcess, $duongDan) -ForegroundColor Yellow
        $congBan = $true
    }
}
if ($congBan) { Dung-Loi 'Hãy tự đóng chương trình đang dùng cổng trên rồi chạy lại. Script không tắt tiến trình của bạn.' }

# ---------- 3. CSDL ----------
Ghi-Buoc "Khởi động SQL Server LocalDB ($mayChu)"
sqllocaldb start MSSQLLocalDB | Out-Null

$coCsdl = (sqlcmd -S $mayChu -E -h -1 -W -Q "SET NOCOUNT ON; SELECT CASE WHEN DB_ID(N'$tenCsdl') IS NULL THEN 0 ELSE 1 END;" | Select-Object -First 1).Trim() -eq '1'
if ($TaoLaiCSDL -or -not $coCsdl) {
    if ($TaoLaiCSDL) { Ghi-Buoc "Tạo sạch lại CSDL $tenCsdl (01_schema.sql + 02_seed.sql)" }
    else             { Ghi-Buoc "Chưa có CSDL $tenCsdl — tạo mới (01_schema.sql + 02_seed.sql)" }
    foreach ($tep in '01_schema.sql', '02_seed.sql') {
        Write-Host "   sqlcmd -i $tep"
        sqlcmd -S $mayChu -E -I -b -f 65001 -i (Join-Path $thuMucCsdl $tep)
        if ($LASTEXITCODE -ne 0) { Dung-Loi "Chạy $tep thất bại (mã $LASTEXITCODE)." }
    }
} else {
    Ghi-Buoc "Đã có CSDL $tenCsdl — giữ nguyên dữ liệu (dùng -TaoLaiCSDL để tạo sạch lại)"
}

# ---------- 4. Build ----------
Ghi-Buoc 'Build backend (dotnet build)'
Push-Location $thuMucApi
try {
    dotnet build --nologo -v q
    if ($LASTEXITCODE -ne 0) { Dung-Loi 'dotnet build thất bại.' }
} finally { Pop-Location }

if (-not (Test-Path (Join-Path $thuMucGD 'node_modules'))) {
    Ghi-Buoc 'Cài gói giao diện (npm install)'
    Push-Location $thuMucGD
    try {
        npm install --no-audit --no-fund
        if ($LASTEXITCODE -ne 0) { Dung-Loi 'npm install thất bại.' }
    } finally { Pop-Location }
}

# ---------- 5. Chạy ----------
Ghi-Buoc "Mở cửa sổ API: http://localhost:$congApi (Swagger: /swagger)"
Start-Process powershell -WorkingDirectory $thuMucApi -ArgumentList @(
    '-NoExit', '-Command', "`$Host.UI.RawUI.WindowTitle = 'NCKH API $congApi'; dotnet run --no-build")

Ghi-Buoc "Mở cửa sổ giao diện: http://localhost:$congGiaoDien"
Start-Process powershell -WorkingDirectory $thuMucGD -ArgumentList @(
    '-NoExit', '-Command', "`$Host.UI.RawUI.WindowTitle = 'NCKH Giao dien $congGiaoDien'; npm run dev")

Ghi-Buoc 'Chờ API và giao diện sẵn sàng (tối đa 60 giây)'
$hetGio = (Get-Date).AddSeconds(60)
$sanSang = $false
while ((Get-Date) -lt $hetGio) {
    $apiChay = Get-NetTCPConnection -LocalPort $congApi -State Listen -ErrorAction SilentlyContinue
    $gdChay  = Get-NetTCPConnection -LocalPort $congGiaoDien -State Listen -ErrorAction SilentlyContinue
    if ($apiChay -and $gdChay) { $sanSang = $true; break }
    Start-Sleep -Milliseconds 500
}
if ($sanSang) {
    Start-Process "http://localhost:$congGiaoDien"
    Write-Host "Đã chạy. Mở http://localhost:$congGiaoDien — tài khoản mẫu xem README.md (mật khẩu 123456)." -ForegroundColor Green
} else {
    Write-Host 'Chưa thấy API hoặc giao diện mở cổng sau 60 giây — xem thông báo lỗi ở hai cửa sổ vừa mở.' -ForegroundColor Yellow
}
Write-Host 'Dừng chương trình: đóng hai cửa sổ "NCKH API" và "NCKH Giao dien" (hoặc Ctrl+C trong từng cửa sổ).'
