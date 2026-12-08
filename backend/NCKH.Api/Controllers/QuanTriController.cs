using System.Text.RegularExpressions;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using NCKH.Api.BaoMat;
using NCKH.Api.DuLieu;
using NCKH.Api.MoHinh;
using NCKH.Api.NghiepVu;

namespace NCKH.Api.Controllers;

/// <summary>
/// M7 — Quản trị hệ thống (chỉ N3): tài khoản, nhóm quyền, phiên, danh mục Khoa/Đơn vị,
/// nhật ký, cấu hình nhật ký, lịch sử sao lưu.
/// </summary>
[ApiController]
[Route("api/quantri")]
[Authorize(Roles = VaiTro.N3)]
public sealed partial class QuanTriController : ControllerBase
{
    private const int DoDaiMatKhauToiThieu = 6;

    private readonly KetNoiCsdl _csdl;
    private readonly DichVuGhi _ghi;
    private readonly IConfiguration _cauHinh;
    private readonly IWebHostEnvironment _moiTruong;

    public QuanTriController(KetNoiCsdl csdl, DichVuGhi ghi, IConfiguration cauHinh, IWebHostEnvironment moiTruong)
    {
        _csdl = csdl;
        _ghi = ghi;
        _cauHinh = cauHinh;
        _moiTruong = moiTruong;
    }

    [GeneratedRegex(@"^[A-Za-z0-9._-]+$")]
    private static partial Regex MauMa();

    /// <summary>Cột VARCHAR (mã, tên đăng nhập) chỉ nhận ký tự không dấu để không bị mất ký tự khi lưu.</summary>
    private static string MaKhongDau(string? giaTri, string tenTruong, int doDaiToiDa)
    {
        var g = KiemTraNhap.BatBuoc(giaTri, tenTruong, doDaiToiDa);
        if (!MauMa().IsMatch(g))
            throw LoiNghiepVu.NhapSai($"{char.ToUpper(tenTruong[0]) + tenTruong[1..]} chỉ được gồm chữ không dấu, số, dấu chấm, gạch dưới, gạch ngang.");
        return g;
    }

    private static void KiemTraMatKhau(string? mk)
    {
        if (string.IsNullOrEmpty(mk) || mk.Length < DoDaiMatKhauToiThieu)
            throw LoiNghiepVu.NhapSai($"Mật khẩu phải có ít nhất {DoDaiMatKhauToiThieu} ký tự.");
    }

    private static string KiemTraNhom(string? nhomVao)
    {
        var nhom = DinhDang.Gon(nhomVao)?.ToUpperInvariant();
        if (nhom is not (VaiTro.N1 or VaiTro.N2 or VaiTro.N3))
            throw LoiNghiepVu.NhapSai("Nhóm người dùng chỉ được là N1, N2 hoặc N3.");
        return nhom;
    }

    // =====================================================================
    // Tài khoản (03.00.04), khóa/mở khóa (03.00.07)
    // =====================================================================

    /// <summary>
    /// Danh sách tài khoản kèm nhóm, trạng thái khóa và số phiên còn hiệu lực; phân trang (trang, kichThuoc).
    /// Lọc: tuKhoa (mã người dùng, tên đăng nhập, họ tên), idNhom (N1/N2/N3), biKhoa (true/false).
    /// tongHop.SoBiKhoa, tongHop.SoPhienConHieuLuc tính trên toàn tập lọc.
    /// </summary>
    [HttpGet("taikhoan")]
    public async Task<IActionResult> DanhSachTaiKhoan([FromQuery] string? tuKhoa, [FromQuery] string? idNhom, [FromQuery] bool? biKhoa,
                                                      [FromQuery] int? trang, [FromQuery] int? kichThuoc)
    {
        var pt = PhanTrang.KiemTra(trang, kichThuoc);
        var locNhom = DinhDang.Gon(idNhom) == null ? null : KiemTraNhom(idNhom);
        await using var cn = _csdl.TaoKetNoi();
        var (ds, tongSo, tongHop) = await PhanTrang.TruyVanAsync(cn, pt, @"
SELECT t.ID_NguoiDung, t.TenDangNhap, t.HoTen, t.SDT, t.ChucVu, t.BiKhoa, t.LanSaiDangNhap, t.NgayDoiMatKhau,
       tn.ID_Nhom, n.TenNhom, tn.NgayCap, tn.ID_NguoiCap,
       (SELECT COUNT(*) FROM dbo.PHIEN_DANGNHAP AS p
         WHERE p.ID_NguoiDung = t.ID_NguoiDung AND p.DaThuHoi = 0 AND p.HetHan > SYSDATETIME()) AS SoPhienConHieuLuc
  FROM dbo.TAIKHOAN AS t
  LEFT JOIN dbo.TAIKHOAN_NHOM AS tn ON tn.ID_NguoiDung = t.ID_NguoiDung
  LEFT JOIN dbo.NHOMND AS n ON n.ID_Nhom = tn.ID_Nhom
 WHERE (@tuKhoa IS NULL OR t.ID_NguoiDung LIKE @tuKhoa OR t.TenDangNhap LIKE @tuKhoa OR t.HoTen LIKE @tuKhoa)
   AND (@locNhom IS NULL OR tn.ID_Nhom = @locNhom)
   AND (@biKhoa IS NULL OR t.BiKhoa = @biKhoa)",
            "Q.ID_NguoiDung", new { tuKhoa = LocPhieu.TuKhoa(tuKhoa), locNhom, biKhoa }, cotTongHop: @"
       ISNULL(SUM(CASE WHEN Q.BiKhoa = 1 THEN 1 ELSE 0 END), 0) AS SoBiKhoa,
       ISNULL(SUM(Q.SoPhienConHieuLuc), 0) AS SoPhienConHieuLuc");
        return Ok(PhanTrang.KetQua(ds, tongSo, pt, tongHop));
    }

    /// <summary>Tạo tài khoản và cấp nhóm (mã TKnn tự cấp; mật khẩu tối thiểu 6 ký tự, lưu dạng băm).</summary>
    [HttpPost("taikhoan")]
    public async Task<IActionResult> TaoTaiKhoan([FromBody] YeuCauTaoTaiKhoan yc)
    {
        var nd = HttpContext.NguoiDung();
        var kq = await _ghi.ThucHienAsync(nd, MaChucNang.QuanLyTaiKhoan, HanhDong.Them, $"TAIKHOAN (mới: {yc.TenDangNhap})",
            async (cn, tx) =>
            {
                var ten = MaKhongDau(yc.TenDangNhap, "tên đăng nhập", 50);
                KiemTraMatKhau(yc.MatKhau);
                var hoTen = KiemTraNhap.BatBuoc(yc.HoTen, "họ tên", 100);
                var sdt = KiemTraNhap.TuyChon(yc.SDT, "số điện thoại", 20);
                var chucVu = KiemTraNhap.TuyChon(yc.ChucVu, "chức vụ", 100);
                var nhom = KiemTraNhom(yc.ID_Nhom);

                if (await cn.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.TAIKHOAN WHERE TenDangNhap = @ten;", new { ten }, tx) > 0)
                    throw LoiNghiepVu.XungDot($"Tên đăng nhập \"{ten}\" đã tồn tại.");

                var id = await CapMa.MaTaiKhoanTiepAsync(cn, tx);
                var bay = KiemTraNhap.BayGio;
                await cn.ExecuteAsync(@"
INSERT INTO dbo.TAIKHOAN (ID_NguoiDung, TenDangNhap, MatKhauBam, HoTen, SDT, ChucVu, BiKhoa, LanSaiDangNhap, NgayDoiMatKhau)
VALUES (@id, @ten, @bam, @hoTen, @sdt, @chucVu, 0, 0, @bay);
INSERT INTO dbo.TAIKHOAN_NHOM (ID_NguoiDung, ID_Nhom, NgayCap, ID_NguoiCap) VALUES (@id, @nhom, @bay, @nguoiCap);",
                    new { id, ten, bam = BamMatKhau.Bam(yc.MatKhau!), hoTen, sdt, chucVu, bay, nhom, nguoiCap = nd.ID_NguoiDung }, tx);

                return new KetQuaGhi<object>(new { ID_NguoiDung = id, TenDangNhap = ten, ID_Nhom = nhom },
                    $"TAIKHOAN {id}", $"Tạo tài khoản {ten}, nhóm {nhom}.");
            });
        return Ok(kq);
    }

    /// <summary>Sửa thông tin tài khoản (họ tên, SĐT, chức vụ).</summary>
    [HttpPut("taikhoan/{id}")]
    public async Task<IActionResult> SuaTaiKhoan(string id, [FromBody] YeuCauSuaTaiKhoan yc)
    {
        var nd = HttpContext.NguoiDung();
        await _ghi.ThucHienAsync(nd, MaChucNang.QuanLyTaiKhoan, HanhDong.Sua, $"TAIKHOAN {id}",
            async (cn, tx) =>
            {
                var hoTen = KiemTraNhap.BatBuoc(yc.HoTen, "họ tên", 100);
                var sdt = KiemTraNhap.TuyChon(yc.SDT, "số điện thoại", 20);
                var chucVu = KiemTraNhap.TuyChon(yc.ChucVu, "chức vụ", 100);
                var soDong = await cn.ExecuteAsync(@"
UPDATE dbo.TAIKHOAN SET HoTen = @hoTen, SDT = @sdt, ChucVu = @chucVu
 WHERE ID_NguoiDung = @id;", new { id, hoTen, sdt, chucVu }, tx);
                if (soDong == 0) throw LoiNghiepVu.KhongTimThay($"Không tìm thấy tài khoản {id}.");
                return new KetQuaGhi<bool>(true, $"TAIKHOAN {id}", "Sửa thông tin tài khoản.");
            });
        return Ok(new { thongBao = $"Đã cập nhật tài khoản {id}." });
    }

    /// <summary>Khóa tài khoản (không tự khóa mình). Trigger CSDL thu hồi ngay mọi phiên của tài khoản.</summary>
    [HttpPost("taikhoan/{id}/khoa")]
    public async Task<IActionResult> KhoaTaiKhoan(string id)
    {
        var nd = HttpContext.NguoiDung();
        var kq = await _ghi.ThucHienAsync(nd, MaChucNang.KhoaTaiKhoan, HanhDong.Sua, $"TAIKHOAN {id}",
            async (cn, tx) =>
            {
                if (string.Equals(id, nd.ID_NguoiDung, StringComparison.OrdinalIgnoreCase))
                    throw LoiNghiepVu.NhapSai("Không được tự khóa tài khoản của chính mình.");
                var biKhoa = await cn.ExecuteScalarAsync<bool?>(
                    "SELECT BiKhoa FROM dbo.TAIKHOAN WITH (UPDLOCK) WHERE ID_NguoiDung = @id;", new { id }, tx)
                    ?? throw LoiNghiepVu.KhongTimThay($"Không tìm thấy tài khoản {id}.");
                if (biKhoa) throw LoiNghiepVu.XungDot($"Tài khoản {id} đang bị khóa.");
                var phienConHieuLuc = await cn.ExecuteScalarAsync<int>(
                    "SELECT COUNT(*) FROM dbo.PHIEN_DANGNHAP WHERE ID_NguoiDung = @id AND DaThuHoi = 0;", new { id }, tx);
                await cn.ExecuteAsync("UPDATE dbo.TAIKHOAN SET BiKhoa = 1 WHERE ID_NguoiDung = @id;", new { id }, tx);
                return new KetQuaGhi<object>(new { ID_NguoiDung = id, SoPhienBiThuHoi = phienConHieuLuc },
                    $"TAIKHOAN {id}", $"Khóa tài khoản; thu hồi {phienConHieuLuc} phiên.");
            });
        return Ok(kq);
    }

    /// <summary>Mở khóa tài khoản (đặt lại số lần đăng nhập sai về 0).</summary>
    [HttpPost("taikhoan/{id}/mokhoa")]
    public async Task<IActionResult> MoKhoaTaiKhoan(string id)
    {
        var nd = HttpContext.NguoiDung();
        await _ghi.ThucHienAsync(nd, MaChucNang.KhoaTaiKhoan, HanhDong.Sua, $"TAIKHOAN {id}",
            async (cn, tx) =>
            {
                var biKhoa = await cn.ExecuteScalarAsync<bool?>(
                    "SELECT BiKhoa FROM dbo.TAIKHOAN WITH (UPDLOCK) WHERE ID_NguoiDung = @id;", new { id }, tx)
                    ?? throw LoiNghiepVu.KhongTimThay($"Không tìm thấy tài khoản {id}.");
                if (!biKhoa) throw LoiNghiepVu.XungDot($"Tài khoản {id} đang không bị khóa.");
                await cn.ExecuteAsync("UPDATE dbo.TAIKHOAN SET BiKhoa = 0, LanSaiDangNhap = 0 WHERE ID_NguoiDung = @id;", new { id }, tx);
                return new KetQuaGhi<bool>(true, $"TAIKHOAN {id}", "Mở khóa tài khoản, đặt lại số lần sai về 0.");
            });
        return Ok(new { thongBao = $"Đã mở khóa tài khoản {id}." });
    }

    /// <summary>Đặt lại mật khẩu cho tài khoản (tối thiểu 6 ký tự).</summary>
    [HttpPost("taikhoan/{id}/datlaimatkhau")]
    public async Task<IActionResult> DatLaiMatKhau(string id, [FromBody] YeuCauDatLaiMatKhau yc)
    {
        var nd = HttpContext.NguoiDung();
        await _ghi.ThucHienAsync(nd, MaChucNang.QuanLyTaiKhoan, HanhDong.Sua, $"TAIKHOAN {id}",
            async (cn, tx) =>
            {
                KiemTraMatKhau(yc.MatKhauMoi);
                var soDong = await cn.ExecuteAsync(
                    "UPDATE dbo.TAIKHOAN SET MatKhauBam = @bam, NgayDoiMatKhau = @ngay WHERE ID_NguoiDung = @id;",
                    new { id, bam = BamMatKhau.Bam(yc.MatKhauMoi!), ngay = KiemTraNhap.BayGio }, tx);
                if (soDong == 0) throw LoiNghiepVu.KhongTimThay($"Không tìm thấy tài khoản {id}.");
                return new KetQuaGhi<bool>(true, $"TAIKHOAN {id}", "Đặt lại mật khẩu.");
            });
        return Ok(new { thongBao = $"Đã đặt lại mật khẩu tài khoản {id}." });
    }

    // =====================================================================
    // Nhóm quyền (03.00.05)
    // =====================================================================

    /// <summary>Danh sách nhóm người dùng và số tài khoản mỗi nhóm.</summary>
    [HttpGet("nhom")]
    public async Task<IActionResult> DanhSachNhom()
    {
        await using var cn = _csdl.TaoKetNoi();
        return Ok(await cn.QueryAsync(@"
SELECT n.ID_Nhom, n.TenNhom, n.MoTa, COUNT(tn.ID_NguoiDung) AS SoTaiKhoan
  FROM dbo.NHOMND AS n LEFT JOIN dbo.TAIKHOAN_NHOM AS tn ON tn.ID_Nhom = n.ID_Nhom
 GROUP BY n.ID_Nhom, n.TenNhom, n.MoTa ORDER BY n.ID_Nhom;"));
    }

    /// <summary>Đổi nhóm quyền của tài khoản (không tự đổi nhóm của mình). Có hiệu lực ngay ở yêu cầu kế tiếp.</summary>
    [HttpPut("taikhoan/{id}/nhom")]
    public async Task<IActionResult> DoiNhom(string id, [FromBody] YeuCauDoiNhom yc)
    {
        var nd = HttpContext.NguoiDung();
        await _ghi.ThucHienAsync(nd, MaChucNang.CapQuyen, HanhDong.Sua, $"TAIKHOAN_NHOM {id}",
            async (cn, tx) =>
            {
                if (string.Equals(id, nd.ID_NguoiDung, StringComparison.OrdinalIgnoreCase))
                    throw LoiNghiepVu.NhapSai("Không được tự đổi nhóm quyền của chính mình.");
                var nhomMoi = KiemTraNhom(yc.ID_Nhom);
                var nhomCu = await cn.ExecuteScalarAsync<string?>(
                    "SELECT ID_Nhom FROM dbo.TAIKHOAN_NHOM WITH (UPDLOCK) WHERE ID_NguoiDung = @id;", new { id }, tx);
                if (await cn.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.TAIKHOAN WHERE ID_NguoiDung = @id;", new { id }, tx) == 0)
                    throw LoiNghiepVu.KhongTimThay($"Không tìm thấy tài khoản {id}.");

                await cn.ExecuteAsync(@"
DELETE FROM dbo.TAIKHOAN_NHOM WHERE ID_NguoiDung = @id;
INSERT INTO dbo.TAIKHOAN_NHOM (ID_NguoiDung, ID_Nhom, NgayCap, ID_NguoiCap) VALUES (@id, @nhomMoi, @ngay, @nguoiCap);",
                    new { id, nhomMoi, ngay = KiemTraNhap.BayGio, nguoiCap = nd.ID_NguoiDung }, tx);
                return new KetQuaGhi<bool>(true, $"TAIKHOAN_NHOM {id}",
                    $"Đổi nhóm {nhomCu ?? "(chưa có)"} → {nhomMoi}.");
            });
        return Ok(new { thongBao = $"Đã cập nhật nhóm quyền của tài khoản {id}." });
    }

    // =====================================================================
    // Phiên đăng nhập (03.00.06)
    // =====================================================================

    /// <summary>Danh sách phiên đăng nhập (lọc còn hiệu lực / theo tài khoản); phân trang (trang, kichThuoc).</summary>
    [HttpGet("phien")]
    public async Task<IActionResult> DanhSachPhien([FromQuery] bool? conHieuLuc, [FromQuery] string? idNguoiDung,
                                                   [FromQuery] int? trang, [FromQuery] int? kichThuoc)
    {
        var pt = PhanTrang.KiemTra(trang, kichThuoc);
        await using var cn = _csdl.TaoKetNoi();
        var (ds, tongSo, _) = await PhanTrang.TruyVanAsync(cn, pt, @"
SELECT p.ID_Phien, p.ID_NguoiDung, t.TenDangNhap, t.HoTen, p.BatDau, p.HetHan, p.DaThuHoi,
       CASE WHEN p.DaThuHoi = 1 THEN N'Đã thu hồi' WHEN p.HetHan <= SYSDATETIME() THEN N'Hết hạn' ELSE N'Còn hiệu lực' END AS TinhTrang
  FROM dbo.PHIEN_DANGNHAP AS p JOIN dbo.TAIKHOAN AS t ON t.ID_NguoiDung = p.ID_NguoiDung
 WHERE (@idNguoiDung IS NULL OR p.ID_NguoiDung = @idNguoiDung)
   AND (@conHieuLuc IS NULL
        OR (@conHieuLuc = 1 AND p.DaThuHoi = 0 AND p.HetHan > SYSDATETIME())
        OR (@conHieuLuc = 0 AND (p.DaThuHoi = 1 OR p.HetHan <= SYSDATETIME())))",
            "Q.BatDau DESC, Q.ID_Phien", new { conHieuLuc, idNguoiDung = DinhDang.Gon(idNguoiDung) });
        return Ok(PhanTrang.KetQua(ds, tongSo, pt));
    }

    /// <summary>Thu hồi một phiên — token của phiên bị từ chối ngay ở yêu cầu kế tiếp.</summary>
    [HttpPost("phien/{id}/thuhoi")]
    public async Task<IActionResult> ThuHoiPhien(string id)
    {
        var nd = HttpContext.NguoiDung();
        await _ghi.ThucHienAsync(nd, MaChucNang.TheoDoiPhien, HanhDong.Sua, $"PHIEN_DANGNHAP {id}",
            async (cn, tx) =>
            {
                var soDong = await cn.ExecuteAsync(
                    "UPDATE dbo.PHIEN_DANGNHAP SET DaThuHoi = 1 WHERE ID_Phien = @id AND DaThuHoi = 0;", new { id }, tx);
                if (soDong == 0)
                {
                    var tonTai = await cn.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.PHIEN_DANGNHAP WHERE ID_Phien = @id;", new { id }, tx);
                    throw tonTai == 0
                        ? LoiNghiepVu.KhongTimThay($"Không tìm thấy phiên {id}.")
                        : LoiNghiepVu.XungDot($"Phiên {id} đã bị thu hồi trước đó.");
                }
                return new KetQuaGhi<bool>(true, $"PHIEN_DANGNHAP {id}", "Thu hồi phiên đăng nhập.");
            });
        return Ok(new { thongBao = "Đã thu hồi phiên." });
    }

    // =====================================================================
    // Danh mục khoa/viện/trung tâm (03.00.08) và đơn vị (03.00.09)
    // =====================================================================

    /// <summary>Danh mục khoa/viện/trung tâm (không phân trang). Lọc: tuKhoa (mã, tên, thủ trưởng).</summary>
    [HttpGet("khoa")]
    public async Task<IActionResult> DanhSachKhoa([FromQuery] string? tuKhoa)
    {
        await using var cn = _csdl.TaoKetNoi();
        return Ok(await cn.QueryAsync(@"
SELECT * FROM dbo.KHOAVIENTRUNGTAM
 WHERE @tuKhoa IS NULL OR ID_KVT LIKE @tuKhoa OR TenKVT LIKE @tuKhoa OR ThuTruongKVT LIKE @tuKhoa
 ORDER BY ID_KVT;", new { tuKhoa = LocPhieu.TuKhoa(tuKhoa) }));
    }

    /// <summary>Thêm khoa/viện/trung tâm.</summary>
    [HttpPost("khoa")]
    public async Task<IActionResult> ThemKhoa([FromBody] YeuCauKhoa yc)
    {
        var nd = HttpContext.NguoiDung();
        await _ghi.ThucHienAsync(nd, MaChucNang.DanhMucKhoa, HanhDong.Them, $"KHOAVIENTRUNGTAM {yc.ID_KVT}",
            async (cn, tx) =>
            {
                var ma = MaKhongDau(yc.ID_KVT, "mã khoa/viện/trung tâm", 20);
                var ten = KiemTraNhap.BatBuoc(yc.TenKVT, "tên khoa/viện/trung tâm", 150);
                var thuTruong = KiemTraNhap.TuyChon(yc.ThuTruongKVT, "thủ trưởng", 100);
                await cn.ExecuteAsync("INSERT INTO dbo.KHOAVIENTRUNGTAM (ID_KVT, TenKVT, ThuTruongKVT) VALUES (@ma, @ten, @thuTruong);",
                    new { ma, ten, thuTruong }, tx);
                return new KetQuaGhi<bool>(true, $"KHOAVIENTRUNGTAM {ma}", $"Thêm {ma} - {ten}.");
            });
        return Ok(new { thongBao = "Đã thêm khoa/viện/trung tâm." });
    }

    /// <summary>Sửa tên/thủ trưởng khoa/viện/trung tâm (không đổi mã).</summary>
    [HttpPut("khoa/{id}")]
    public async Task<IActionResult> SuaKhoa(string id, [FromBody] YeuCauKhoa yc)
    {
        var nd = HttpContext.NguoiDung();
        await _ghi.ThucHienAsync(nd, MaChucNang.DanhMucKhoa, HanhDong.Sua, $"KHOAVIENTRUNGTAM {id}",
            async (cn, tx) =>
            {
                var ten = KiemTraNhap.BatBuoc(yc.TenKVT, "tên khoa/viện/trung tâm", 150);
                var thuTruong = KiemTraNhap.TuyChon(yc.ThuTruongKVT, "thủ trưởng", 100);
                var soDong = await cn.ExecuteAsync("UPDATE dbo.KHOAVIENTRUNGTAM SET TenKVT = @ten, ThuTruongKVT = @thuTruong WHERE ID_KVT = @id;",
                    new { id, ten, thuTruong }, tx);
                if (soDong == 0) throw LoiNghiepVu.KhongTimThay($"Không tìm thấy khoa/viện/trung tâm {id}.");
                return new KetQuaGhi<bool>(true, $"KHOAVIENTRUNGTAM {id}", $"Sửa thành: {ten}.");
            });
        return Ok(new { thongBao = "Đã cập nhật khoa/viện/trung tâm." });
    }

    /// <summary>Xóa khoa/viện/trung tâm (CSDL chặn nếu đã có tài khoản hoặc phiếu tham chiếu).</summary>
    [HttpDelete("khoa/{id}")]
    public async Task<IActionResult> XoaKhoa(string id)
    {
        var nd = HttpContext.NguoiDung();
        await _ghi.ThucHienAsync(nd, MaChucNang.DanhMucKhoa, HanhDong.Xoa, $"KHOAVIENTRUNGTAM {id}",
            async (cn, tx) =>
            {
                var soDong = await cn.ExecuteAsync("DELETE FROM dbo.KHOAVIENTRUNGTAM WHERE ID_KVT = @id;", new { id }, tx);
                if (soDong == 0) throw LoiNghiepVu.KhongTimThay($"Không tìm thấy khoa/viện/trung tâm {id}.");
                return new KetQuaGhi<bool>(true, $"KHOAVIENTRUNGTAM {id}", "Xóa khoa/viện/trung tâm.");
            });
        return Ok(new { thongBao = "Đã xóa khoa/viện/trung tâm." });
    }

    /// <summary>Danh mục đơn vị quản lý học viên (không phân trang). Lọc: tuKhoa (mã, tên, thủ trưởng).</summary>
    [HttpGet("donvi")]
    public async Task<IActionResult> DanhSachDonVi([FromQuery] string? tuKhoa)
    {
        await using var cn = _csdl.TaoKetNoi();
        return Ok(await cn.QueryAsync(@"
SELECT * FROM dbo.DONVI
 WHERE @tuKhoa IS NULL OR ID_DonVi LIKE @tuKhoa OR TenDonVi LIKE @tuKhoa OR ThuTruongDV LIKE @tuKhoa
 ORDER BY ID_DonVi;", new { tuKhoa = LocPhieu.TuKhoa(tuKhoa) }));
    }

    /// <summary>Thêm đơn vị.</summary>
    [HttpPost("donvi")]
    public async Task<IActionResult> ThemDonVi([FromBody] YeuCauDonVi yc)
    {
        var nd = HttpContext.NguoiDung();
        await _ghi.ThucHienAsync(nd, MaChucNang.DanhMucDonVi, HanhDong.Them, $"DONVI {yc.ID_DonVi}",
            async (cn, tx) =>
            {
                var ma = MaKhongDau(yc.ID_DonVi, "mã đơn vị", 20);
                var ten = KiemTraNhap.BatBuoc(yc.TenDonVi, "tên đơn vị", 150);
                var thuTruong = KiemTraNhap.TuyChon(yc.ThuTruongDV, "thủ trưởng", 100);
                await cn.ExecuteAsync("INSERT INTO dbo.DONVI (ID_DonVi, TenDonVi, ThuTruongDV) VALUES (@ma, @ten, @thuTruong);",
                    new { ma, ten, thuTruong }, tx);
                return new KetQuaGhi<bool>(true, $"DONVI {ma}", $"Thêm {ma} - {ten}.");
            });
        return Ok(new { thongBao = "Đã thêm đơn vị." });
    }

    /// <summary>Sửa tên/thủ trưởng đơn vị (không đổi mã).</summary>
    [HttpPut("donvi/{id}")]
    public async Task<IActionResult> SuaDonVi(string id, [FromBody] YeuCauDonVi yc)
    {
        var nd = HttpContext.NguoiDung();
        await _ghi.ThucHienAsync(nd, MaChucNang.DanhMucDonVi, HanhDong.Sua, $"DONVI {id}",
            async (cn, tx) =>
            {
                var ten = KiemTraNhap.BatBuoc(yc.TenDonVi, "tên đơn vị", 150);
                var thuTruong = KiemTraNhap.TuyChon(yc.ThuTruongDV, "thủ trưởng", 100);
                var soDong = await cn.ExecuteAsync("UPDATE dbo.DONVI SET TenDonVi = @ten, ThuTruongDV = @thuTruong WHERE ID_DonVi = @id;",
                    new { id, ten, thuTruong }, tx);
                if (soDong == 0) throw LoiNghiepVu.KhongTimThay($"Không tìm thấy đơn vị {id}.");
                return new KetQuaGhi<bool>(true, $"DONVI {id}", $"Sửa thành: {ten}.");
            });
        return Ok(new { thongBao = "Đã cập nhật đơn vị." });
    }

    /// <summary>Xóa đơn vị (CSDL chặn nếu đã có tài khoản hoặc phiếu tham chiếu).</summary>
    [HttpDelete("donvi/{id}")]
    public async Task<IActionResult> XoaDonVi(string id)
    {
        var nd = HttpContext.NguoiDung();
        await _ghi.ThucHienAsync(nd, MaChucNang.DanhMucDonVi, HanhDong.Xoa, $"DONVI {id}",
            async (cn, tx) =>
            {
                var soDong = await cn.ExecuteAsync("DELETE FROM dbo.DONVI WHERE ID_DonVi = @id;", new { id }, tx);
                if (soDong == 0) throw LoiNghiepVu.KhongTimThay($"Không tìm thấy đơn vị {id}.");
                return new KetQuaGhi<bool>(true, $"DONVI {id}", "Xóa đơn vị.");
            });
        return Ok(new { thongBao = "Đã xóa đơn vị." });
    }

    // =====================================================================
    // Năm học (tham số điều hành) — mã chức năng TẠM 03.00.13
    // =====================================================================

    [GeneratedRegex(@"^(\d{4})-(\d{4})$")]
    private static partial Regex MauNamHoc();

    private static DateTime Ngay(DateTime? giaTri, string tenTruong) =>
        giaTri?.Date is { } d ? DateTime.SpecifyKind(d, DateTimeKind.Unspecified) : throw LoiNghiepVu.NhapSai($"Phải nhập {tenTruong}.");

    private static byte SoNguyenDuong(int? giaTri, string tenTruong)
    {
        if (giaTri == null) throw LoiNghiepVu.NhapSai($"Phải nhập {tenTruong}.");
        if (giaTri < 1 || giaTri > 255) throw LoiNghiepVu.NhapSai($"{char.ToUpper(tenTruong[0]) + tenTruong[1..]} phải là số nguyên từ 1 đến 255.");
        return (byte)giaTri.Value;
    }

    /// <summary>Kiểm tra các tham số năm học (bắt buộc và miền giá trị theo CHECK của NAMHOC).</summary>
    private static object ThamSoNamHoc(string idNamHoc, YeuCauNamHoc yc)
    {
        var ts = new
        {
            ID_NamHoc = idNamHoc,
            NgayBatDau = Ngay(yc.NgayBatDau, "ngày bắt đầu"),
            NgayKetThuc = Ngay(yc.NgayKetThuc, "ngày kết thúc"),
            HanDeXuat = Ngay(yc.HanDeXuat, "hạn đề xuất"),
            HanDangKy = Ngay(yc.HanDangKy, "hạn đăng ký"),
            SoDeTaiToiDaCBHD = SoNguyenDuong(yc.SoDeTaiToiDaCBHD, "định mức đề tài/cán bộ hướng dẫn (R2)"),
            SoThanhVienToiDa = SoNguyenDuong(yc.SoThanhVienToiDa, "số thành viên tối đa (R3)"),
            DiemToiThieu = KiemTraNhap.TrongKhoang(yc.DiemToiThieu, "điểm tối thiểu (R4)", 0, 10),
            KeHoachDot1 = KiemTraNhap.TrongKhoang(yc.KeHoachDot1, "kế hoạch tiến độ đợt 1 (%)", 1, 100),
            KeHoachDot2 = KiemTraNhap.TrongKhoang(yc.KeHoachDot2, "kế hoạch tiến độ đợt 2 (%)", 1, 100),
            HanTienDoDot1 = Ngay(yc.HanTienDoDot1, "hạn tiến độ đợt 1"),
            HanTienDoDot2 = Ngay(yc.HanTienDoDot2, "hạn tiến độ đợt 2"),
            HanNghiemThu = Ngay(yc.HanNghiemThu, "hạn nghiệm thu")
        };
        if (ts.NgayKetThuc <= ts.NgayBatDau) throw LoiNghiepVu.NhapSai("Ngày kết thúc năm học phải sau ngày bắt đầu.");
        if (ts.KeHoachDot2 < ts.KeHoachDot1) throw LoiNghiepVu.NhapSai("Kế hoạch tiến độ đợt 2 không được thấp hơn đợt 1.");
        return ts;
    }

    /// <summary>Danh sách năm học (không phân trang) kèm số đề tài của từng năm.</summary>
    [HttpGet("namhoc")]
    public async Task<IActionResult> DanhSachNamHoc()
    {
        await using var cn = _csdl.TaoKetNoi();
        return Ok(await cn.QueryAsync(@"
SELECT n.*, (SELECT COUNT(*) FROM dbo.DETAI AS d WHERE d.ID_NamHoc = n.ID_NamHoc) AS SoDeTai
  FROM dbo.NAMHOC AS n ORDER BY n.ID_NamHoc DESC;"));
    }

    /// <summary>
    /// Thêm năm học. DangMo = true: đặt làm năm đang mở (năm đang mở cũ tự về 0 trong cùng giao dịch).
    /// Nếu chưa có năm nào đang mở thì năm mới tự được mở, để luôn có đúng một năm DangMo = 1.
    /// </summary>
    [HttpPost("namhoc")]
    public async Task<IActionResult> ThemNamHoc([FromBody] YeuCauNamHoc yc)
    {
        var nd = HttpContext.NguoiDung();
        var ma = DinhDang.Gon(yc.ID_NamHoc);
        await _ghi.ThucHienAsync(nd, MaChucNang.QuanLyNamHoc, HanhDong.Them, $"NAMHOC {ma}",
            async (cn, tx) =>
            {
                if (ma == null) throw LoiNghiepVu.NhapSai("Phải nhập mã năm học.");
                var m = MauNamHoc().Match(ma);
                if (!m.Success || int.Parse(m.Groups[2].Value) != int.Parse(m.Groups[1].Value) + 1)
                    throw LoiNghiepVu.NhapSai("Mã năm học phải có dạng YYYY-YYYY, năm sau lớn hơn năm trước 1.");
                var ts = ThamSoNamHoc(ma, yc);

                var coNamMo = await cn.ExecuteScalarAsync<int>(
                    "SELECT COUNT(*) FROM dbo.NAMHOC WITH (UPDLOCK, HOLDLOCK) WHERE DangMo = 1;", transaction: tx) > 0;
                var mo = yc.DangMo == true || !coNamMo;
                if (mo) await cn.ExecuteAsync("UPDATE dbo.NAMHOC SET DangMo = 0 WHERE DangMo = 1;", transaction: tx);

                var p = new DynamicParameters(ts);
                p.Add("DangMo", mo);
                await cn.ExecuteAsync(@"
INSERT INTO dbo.NAMHOC (ID_NamHoc, NgayBatDau, NgayKetThuc, HanDeXuat, HanDangKy, SoDeTaiToiDaCBHD, SoThanhVienToiDa,
                        DiemToiThieu, KeHoachDot1, KeHoachDot2, HanTienDoDot1, HanTienDoDot2, HanNghiemThu, DangMo)
VALUES (@ID_NamHoc, @NgayBatDau, @NgayKetThuc, @HanDeXuat, @HanDangKy, @SoDeTaiToiDaCBHD, @SoThanhVienToiDa,
        @DiemToiThieu, @KeHoachDot1, @KeHoachDot2, @HanTienDoDot1, @HanTienDoDot2, @HanNghiemThu, @DangMo);", p, tx);
                return new KetQuaGhi<bool>(true, $"NAMHOC {ma}", $"Thêm năm học {ma}{(mo ? ", đặt làm năm đang mở" : "")}.");
            });
        return Ok(new { thongBao = $"Đã thêm năm học {ma}." });
    }

    /// <summary>
    /// Sửa tham số năm học (không đổi mã). DangMo = true: chuyển năm đang mở sang năm này (năm cũ tự về 0);
    /// DangMo = false với năm đang mở bị từ chối (phải mở năm khác); bỏ trống: giữ nguyên.
    /// </summary>
    [HttpPut("namhoc/{id}")]
    public async Task<IActionResult> SuaNamHoc(string id, [FromBody] YeuCauNamHoc yc)
    {
        var nd = HttpContext.NguoiDung();
        await _ghi.ThucHienAsync(nd, MaChucNang.QuanLyNamHoc, HanhDong.Sua, $"NAMHOC {id}",
            async (cn, tx) =>
            {
                var dangMo = await cn.QuerySingleOrDefaultAsync<bool?>(
                    "SELECT DangMo FROM dbo.NAMHOC WITH (UPDLOCK, HOLDLOCK) WHERE ID_NamHoc = @id;", new { id }, tx)
                    ?? throw LoiNghiepVu.KhongTimThay($"Không tìm thấy năm học {id}.");
                var ts = ThamSoNamHoc(id, yc);
                if (yc.DangMo == false && dangMo)
                    throw LoiNghiepVu.NhapSai($"Năm học {id} đang mở. Phải luôn có một năm học đang mở: hãy đặt năm học khác làm năm đang mở.");
                var moMoi = yc.DangMo == true && !dangMo;
                if (moMoi) await cn.ExecuteAsync("UPDATE dbo.NAMHOC SET DangMo = 0 WHERE DangMo = 1;", transaction: tx);

                var p = new DynamicParameters(ts);
                p.Add("DangMo", dangMo || moMoi);
                await cn.ExecuteAsync(@"
UPDATE dbo.NAMHOC
   SET NgayBatDau = @NgayBatDau, NgayKetThuc = @NgayKetThuc, HanDeXuat = @HanDeXuat, HanDangKy = @HanDangKy,
       SoDeTaiToiDaCBHD = @SoDeTaiToiDaCBHD, SoThanhVienToiDa = @SoThanhVienToiDa, DiemToiThieu = @DiemToiThieu,
       KeHoachDot1 = @KeHoachDot1, KeHoachDot2 = @KeHoachDot2, HanTienDoDot1 = @HanTienDoDot1,
       HanTienDoDot2 = @HanTienDoDot2, HanNghiemThu = @HanNghiemThu, DangMo = @DangMo
 WHERE ID_NamHoc = @ID_NamHoc;", p, tx);
                return new KetQuaGhi<bool>(true, $"NAMHOC {id}",
                    $"Sửa tham số năm học {id}{(moMoi ? ", chuyển thành năm đang mở" : "")}.");
            });
        return Ok(new { thongBao = $"Đã cập nhật năm học {id}." });
    }

    /// <summary>Xóa năm học: chỉ xóa được năm chưa có đề tài và đang không mở.</summary>
    [HttpDelete("namhoc/{id}")]
    public async Task<IActionResult> XoaNamHoc(string id)
    {
        var nd = HttpContext.NguoiDung();
        await _ghi.ThucHienAsync(nd, MaChucNang.QuanLyNamHoc, HanhDong.Xoa, $"NAMHOC {id}",
            async (cn, tx) =>
            {
                var dangMo = await cn.QuerySingleOrDefaultAsync<bool?>(
                    "SELECT DangMo FROM dbo.NAMHOC WITH (UPDLOCK, HOLDLOCK) WHERE ID_NamHoc = @id;", new { id }, tx)
                    ?? throw LoiNghiepVu.KhongTimThay($"Không tìm thấy năm học {id}.");
                if (dangMo)
                    throw LoiNghiepVu.NhapSai($"Không được xóa năm học {id} vì đang là năm học đang mở.");
                var soDeTai = await cn.ExecuteScalarAsync<int>(
                    "SELECT COUNT(*) FROM dbo.DETAI WITH (UPDLOCK, HOLDLOCK) WHERE ID_NamHoc = @id;", new { id }, tx);
                if (soDeTai > 0)
                    throw LoiNghiepVu.XungDot($"Không được xóa năm học {id} vì đã có {soDeTai} đề tài.");
                await cn.ExecuteAsync("DELETE FROM dbo.NAMHOC WHERE ID_NamHoc = @id;", new { id }, tx);
                return new KetQuaGhi<bool>(true, $"NAMHOC {id}", $"Xóa năm học {id}.");
            });
        return Ok(new { thongBao = $"Đã xóa năm học {id}." });
    }

    // =====================================================================
    // Nhật ký (03.00.03) và cấu hình nhật ký
    // =====================================================================

    /// <summary>Xem nhật ký có lọc và phân trang (trang, kichThuoc), mới nhất trước.</summary>
    [HttpGet("nhatky")]
    public async Task<IActionResult> XemNhatKy([FromQuery] DateTime? tuNgay, [FromQuery] DateTime? denNgay,
        [FromQuery] string? idNguoiDung, [FromQuery] string? maChucNang, [FromQuery] string? hanhDong,
        [FromQuery] string? ketQua, [FromQuery] int? trang, [FromQuery] int? kichThuoc)
    {
        var pt = PhanTrang.KiemTra(trang, kichThuoc);
        var p = new
        {
            tuNgay = tuNgay?.Date,
            denNgaySau = denNgay?.Date.AddDays(1),
            idNguoiDung = DinhDang.Gon(idNguoiDung),
            maChucNang = DinhDang.Gon(maChucNang),
            hanhDong = DinhDang.Gon(hanhDong),
            ketQua = DinhDang.Gon(ketQua)
        };
        await using var cn = _csdl.TaoKetNoi();
        var (ds, tongSo, _) = await PhanTrang.TruyVanAsync(cn, pt, @"
SELECT n.ID_NhatKy, n.ThoiGian, n.ID_NguoiDung, t.TenDangNhap, n.MaChucNang, n.DoiTuong, n.HanhDong, n.KetQua, n.NoiDung
  FROM dbo.NHATKY AS n LEFT JOIN dbo.TAIKHOAN AS t ON t.ID_NguoiDung = n.ID_NguoiDung
 WHERE (@tuNgay IS NULL OR n.ThoiGian >= @tuNgay)
   AND (@denNgaySau IS NULL OR n.ThoiGian < @denNgaySau)
   AND (@idNguoiDung IS NULL OR n.ID_NguoiDung = @idNguoiDung)
   AND (@maChucNang IS NULL OR n.MaChucNang = @maChucNang)
   AND (@hanhDong IS NULL OR n.HanhDong = @hanhDong)
   AND (@ketQua IS NULL OR n.KetQua = @ketQua)", "Q.ID_NhatKy DESC", p);
        return Ok(PhanTrang.KetQua(ds, tongSo, pt));
    }

    /// <summary>Xem cấu hình nhật ký (MucGhi, SoNgayLuu, GhiTruyXuat).</summary>
    [HttpGet("cauhinh-nhatky")]
    public async Task<IActionResult> XemCauHinhNhatKy()
    {
        await using var cn = _csdl.TaoKetNoi();
        return Ok(await cn.QueryAsync(@"
SELECT c.MaCauHinh, c.GiaTri, c.NgayCapNhat, c.ID_NguoiCapNhat, t.HoTen AS NguoiCapNhat
  FROM dbo.CAUHINH_NHATKY AS c JOIN dbo.TAIKHOAN AS t ON t.ID_NguoiDung = c.ID_NguoiCapNhat
 ORDER BY c.MaCauHinh;"));
    }

    /// <summary>Sửa một tham số cấu hình nhật ký đã có. SoNgayLuu: số nguyên dương; GhiTruyXuat: 0 hoặc 1.</summary>
    [HttpPut("cauhinh-nhatky/{ma}")]
    public async Task<IActionResult> SuaCauHinhNhatKy(string ma, [FromBody] YeuCauCauHinhNhatKy yc)
    {
        var nd = HttpContext.NguoiDung();
        await _ghi.ThucHienAsync(nd, MaChucNang.GhiNhatKy, HanhDong.Sua, $"CAUHINH_NHATKY {ma}",
            async (cn, tx) =>
            {
                var giaTri = KiemTraNhap.BatBuoc(yc.GiaTri, "giá trị cấu hình", 100);
                switch (ma)
                {
                    case "SoNgayLuu" when !int.TryParse(giaTri, out var soNgay) || soNgay <= 0:
                        throw LoiNghiepVu.NhapSai("SoNgayLuu phải là số nguyên dương.");
                    case "GhiTruyXuat" when giaTri is not ("0" or "1"):
                        throw LoiNghiepVu.NhapSai("GhiTruyXuat chỉ nhận 0 (không ghi thao tác xem) hoặc 1 (có ghi).");
                }
                var cu = await cn.ExecuteScalarAsync<string?>(
                    "SELECT GiaTri FROM dbo.CAUHINH_NHATKY WITH (UPDLOCK) WHERE MaCauHinh = @ma;", new { ma }, tx)
                    ?? throw LoiNghiepVu.KhongTimThay($"Không có tham số cấu hình nhật ký {ma}.");
                await cn.ExecuteAsync(@"
UPDATE dbo.CAUHINH_NHATKY SET GiaTri = @giaTri, NgayCapNhat = @ngay, ID_NguoiCapNhat = @nguoi WHERE MaCauHinh = @ma;",
                    new { ma, giaTri, ngay = KiemTraNhap.BayGio, nguoi = nd.ID_NguoiDung }, tx);
                return new KetQuaGhi<bool>(true, $"CAUHINH_NHATKY {ma}", $"{ma}: {cu} → {giaTri}.");
            });
        return Ok(new { thongBao = $"Đã cập nhật cấu hình {ma}." });
    }

    // =====================================================================
    // Sao lưu (03.00.10)
    // =====================================================================

    /// <summary>Lịch sử sao lưu, mới nhất trước; phân trang (trang, kichThuoc).</summary>
    [HttpGet("saoluu")]
    public async Task<IActionResult> LichSuSaoLuu([FromQuery] int? trang, [FromQuery] int? kichThuoc)
    {
        var pt = PhanTrang.KiemTra(trang, kichThuoc);
        await using var cn = _csdl.TaoKetNoi();
        var (ds, tongSo, _) = await PhanTrang.TruyVanAsync(cn, pt, @"
SELECT s.*, t1.HoTen AS NguoiThucHien, t2.HoTen AS NguoiKiemTra
  FROM dbo.LICHSU_SAOLUU AS s
  JOIN dbo.TAIKHOAN AS t1 ON t1.ID_NguoiDung = s.ID_NguoiThucHien
  LEFT JOIN dbo.TAIKHOAN AS t2 ON t2.ID_NguoiDung = s.ID_NguoiKiemTra", "Q.ThoiGian DESC, Q.ID_BanSao DESC", null);
        return Ok(PhanTrang.KetQua(ds, tongSo, pt));
    }

    private string ThuMucSaoLuu()
    {
        var cauHinh = _cauHinh["SaoLuu:ThuMuc"] ?? "SaoLuu";
        var duongDan = Path.IsPathRooted(cauHinh) ? cauHinh : Path.Combine(_moiTruong.ContentRootPath, cauHinh);
        Directory.CreateDirectory(duongDan);
        return duongDan;
    }

    /// <summary>Thực hiện sao lưu CSDL (BACKUP DATABASE ... WITH CHECKSUM) và ghi lịch sử.</summary>
    [HttpPost("saoluu")]
    public async Task<IActionResult> SaoLuu()
    {
        var nd = HttpContext.NguoiDung();
        var kq = await _ghi.ThucHienAsync(nd, MaChucNang.KiemTraSaoLuu, HanhDong.Them, "LICHSU_SAOLUU (mới)",
            async (cn, tx) =>
            {
                var bay = KiemTraNhap.BayGio;
                bay = bay.AddTicks(-(bay.Ticks % TimeSpan.TicksPerSecond));
                var tep = Path.Combine(ThuMucSaoLuu(), $"{cn.Database}_{bay:yyyyMMdd_HHmmss}.bak");

                // BACKUP không chạy được trong giao dịch: dùng kết nối riêng.
                await using (var cnSaoLuu = await _csdl.MoKetNoiAsync())
                {
                    await cnSaoLuu.ExecuteAsync(
                        "DECLARE @sql NVARCHAR(MAX) = N'BACKUP DATABASE ' + QUOTENAME(DB_NAME()) + N' TO DISK = @tep WITH INIT, CHECKSUM';" +
                        "EXEC sys.sp_executesql @sql, N'@tep NVARCHAR(500)', @tep = @tep;",
                        new { tep }, commandTimeout: 600);
                }

                var ma = await CapMa.MaSaoLuuTiepAsync(cn, tx, bay);
                await cn.ExecuteAsync(@"
INSERT INTO dbo.LICHSU_SAOLUU (ID_BanSao, TepSaoLuu, ThoiGian, ID_NguoiThucHien)
VALUES (@ma, @tep, @bay, @nguoi);", new { ma, tep, bay, nguoi = nd.ID_NguoiDung }, tx);
                return new KetQuaGhi<object>(new { ID_BanSao = ma, TepSaoLuu = tep, ThoiGian = bay },
                    $"LICHSU_SAOLUU {ma}", $"Sao lưu CSDL ra tệp {tep}.");
            });
        return Ok(kq);
    }

    /// <summary>Kiểm tra bản sao lưu bằng RESTORE VERIFYONLY và ghi kết quả vào lịch sử.</summary>
    [HttpPost("saoluu/{id}/kiemtra")]
    public async Task<IActionResult> KiemTraSaoLuu(string id)
    {
        var nd = HttpContext.NguoiDung();
        var kq = await _ghi.ThucHienAsync(nd, MaChucNang.KiemTraSaoLuu, HanhDong.Sua, $"LICHSU_SAOLUU {id}",
            async (cn, tx) =>
            {
                var tep = await cn.ExecuteScalarAsync<string?>(
                    "SELECT TepSaoLuu FROM dbo.LICHSU_SAOLUU WITH (UPDLOCK) WHERE ID_BanSao = @id;", new { id }, tx)
                    ?? throw LoiNghiepVu.KhongTimThay($"Không tìm thấy bản sao lưu {id}.");

                string ketQua;
                if (!System.IO.File.Exists(tep))
                    ketQua = "Lỗi: không tìm thấy tệp sao lưu";
                else
                {
                    try
                    {
                        await using var cnKiemTra = await _csdl.MoKetNoiAsync();
                        await cnKiemTra.ExecuteAsync("RESTORE VERIFYONLY FROM DISK = @tep WITH CHECKSUM;", new { tep }, commandTimeout: 600);
                        ketQua = "Hợp lệ (RESTORE VERIFYONLY)";
                    }
                    catch (SqlException ex)
                    {
                        ketQua = ("Lỗi: " + ex.Message).Length > 200 ? ("Lỗi: " + ex.Message)[..200] : "Lỗi: " + ex.Message;
                    }
                }

                var ngay = KiemTraNhap.BayGio;
                await cn.ExecuteAsync(@"
UPDATE dbo.LICHSU_SAOLUU SET KetQuaKiemTra = @ketQua, NgayKiemTra = @ngay, ID_NguoiKiemTra = @nguoi WHERE ID_BanSao = @id;",
                    new { id, ketQua, ngay, nguoi = nd.ID_NguoiDung }, tx);
                return new KetQuaGhi<object>(new { ID_BanSao = id, KetQuaKiemTra = ketQua, NgayKiemTra = ngay },
                    $"LICHSU_SAOLUU {id}", $"Kiểm tra bản sao lưu: {ketQua}.");
            });
        return Ok(kq);
    }
}


/* =====================================================================
 * MẪU THAM KHẢO CHỈNH NHANH BACKEND (QuanTriController.cs)
 * ---------------------------------------------------------------------
 * 1) Validate thêm cho Tài khoản (TaoTaiKhoan / SuaTaiKhoan):
 *    - Kiểm tra định dạng số điện thoại:
 *      if (sdt != null && !Regex.IsMatch(sdt, @"^0\d{9,10}$"))
 *          throw LoiNghiepVu.NhapSai("Số điện thoại phải gồm 10–11 chữ số và bắt đầu bằng 0.");
 *    - Đổi độ dài mật khẩu tối thiểu: sửa điều kiện matKhau.Length < 6 -> < 8.
 *
 * 2) Validate thêm cho Khoa / Đơn vị / Năm học:
 *    - Dùng KiemTraNhap.BatBuoc(...) hoặc throw LoiNghiepVu.NhapSai("...").
 *
 * 3) Thêm tham số lọc mới ở DanhSachTaiKhoan / XemNhatKy:
 *    - Thêm [FromQuery] string? locMoi, thêm AND (@locMoi IS NULL OR ...) vào WHERE.
 * ===================================================================== */
