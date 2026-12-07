using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NCKH.Api.BaoMat;
using NCKH.Api.DuLieu;
using NCKH.Api.MoHinh;
using NCKH.Api.NghiepVu;

namespace NCKH.Api.Controllers;

/// <summary>M0 — Xác thực và phiên (03.00.01).</summary>
[ApiController]
[Route("api/xacthuc")]
public sealed class XacThucController : ControllerBase
{
    /// <summary>Số lần sai liên tiếp thì khóa — khớp CK_TAIKHOAN_KhoaSai trong CSDL.</summary>
    private const int SoLanSaiToiDa = 5;
    private const int DoDaiMatKhauToiThieu = 6;

    private readonly KetNoiCsdl _csdl;
    private readonly GhiNhatKy _nhatKy;
    private readonly DichVuToken _token;
    private readonly DichVuGhi _ghi;
    private readonly IConfiguration _cauHinh;

    public XacThucController(KetNoiCsdl csdl, GhiNhatKy nhatKy, DichVuToken token, DichVuGhi ghi, IConfiguration cauHinh)
    {
        _csdl = csdl;
        _nhatKy = nhatKy;
        _token = token;
        _ghi = ghi;
        _cauHinh = cauHinh;
    }

    private sealed class DongTaiKhoan
    {
        public string ID_NguoiDung { get; set; } = "";
        public string TenDangNhap { get; set; } = "";
        public string HoTen { get; set; } = "";
        public string MatKhauBam { get; set; } = "";
        public bool BiKhoa { get; set; }
        public int LanSaiDangNhap { get; set; }
        public string? ID_Nhom { get; set; }
    }

    /// <summary>Đăng nhập. Sai mật khẩu 5 lần liên tiếp thì khóa tài khoản.</summary>
    [AllowAnonymous]
    [HttpPost("dangnhap")]
    public async Task<IActionResult> DangNhap([FromBody] YeuCauDangNhap yc)
    {
        var ten = DinhDang.Gon(yc.TenDangNhap);
        if (ten == null || string.IsNullOrEmpty(yc.MatKhau))
            throw LoiNghiepVu.NhapSai("Phải nhập tên đăng nhập và mật khẩu.");

        await using var cn = await _csdl.MoKetNoiAsync();
        var tk = await cn.QuerySingleOrDefaultAsync<DongTaiKhoan>(@"
SELECT t.ID_NguoiDung, t.TenDangNhap, t.HoTen, t.MatKhauBam, t.BiKhoa, t.LanSaiDangNhap, tn.ID_Nhom
  FROM dbo.TAIKHOAN AS t
  LEFT JOIN dbo.TAIKHOAN_NHOM AS tn ON tn.ID_NguoiDung = t.ID_NguoiDung
 WHERE t.TenDangNhap = @ten;", new { ten });

        const string saiChung = "Tên đăng nhập hoặc mật khẩu không đúng.";
        if (tk == null)
        {
            await _nhatKy.GhiRiengAsync(null, MaChucNang.XacThuc, ten, HanhDong.DangNhap, "Thất bại",
                "Tên đăng nhập không tồn tại.");
            throw new LoiNghiepVu(401, saiChung);
        }

        if (tk.BiKhoa)
        {
            await _nhatKy.GhiRiengAsync(tk.ID_NguoiDung, MaChucNang.XacThuc, tk.TenDangNhap, HanhDong.DangNhap,
                "Thất bại", "Tài khoản đang bị khóa.");
            throw new LoiNghiepVu(403, "Tài khoản đã bị khóa. Vui lòng liên hệ quản trị hệ thống.");
        }

        if (!BamMatKhau.KiemTra(yc.MatKhau, tk.MatKhauBam))
        {
            await using var txSai = cn.BeginTransaction();
            await cn.ExecuteAsync(@"
UPDATE dbo.TAIKHOAN
   SET LanSaiDangNhap = LanSaiDangNhap + 1,
       BiKhoa = CASE WHEN LanSaiDangNhap + 1 >= @SoLanSaiToiDa THEN 1 ELSE BiKhoa END
 WHERE ID_NguoiDung = @ID_NguoiDung AND BiKhoa = 0;",
                new { tk.ID_NguoiDung, SoLanSaiToiDa }, txSai);
            var sau = await cn.QuerySingleAsync<(int LanSai, bool BiKhoa)>(
                "SELECT LanSaiDangNhap, BiKhoa FROM dbo.TAIKHOAN WHERE ID_NguoiDung = @ID_NguoiDung;",
                new { tk.ID_NguoiDung }, txSai);
            await _nhatKy.GhiAsync(cn, txSai, tk.ID_NguoiDung, MaChucNang.XacThuc, tk.TenDangNhap, HanhDong.DangNhap,
                "Thất bại", $"Sai mật khẩu (lần {sau.LanSai}/{SoLanSaiToiDa}).");
            if (sau.BiKhoa)
                await _nhatKy.GhiAsync(cn, txSai, tk.ID_NguoiDung, MaChucNang.KhoaTaiKhoan, tk.TenDangNhap, HanhDong.Sua,
                    "Thành công", $"Tự động khóa tài khoản do nhập sai mật khẩu {SoLanSaiToiDa} lần liên tiếp.");
            await txSai.CommitAsync();

            if (sau.BiKhoa)
                throw new LoiNghiepVu(403, $"Bạn đã nhập sai mật khẩu {SoLanSaiToiDa} lần. Tài khoản đã bị khóa, vui lòng liên hệ quản trị hệ thống.");
            throw new LoiNghiepVu(401, saiChung);
        }

        string? loiQuyen = tk.ID_Nhom == null
            ? "Tài khoản chưa được cấp nhóm quyền. Vui lòng liên hệ quản trị hệ thống."
            : null;
        if (loiQuyen != null)
        {
            await _nhatKy.GhiRiengAsync(tk.ID_NguoiDung, MaChucNang.XacThuc, tk.TenDangNhap, HanhDong.DangNhap,
                "Thất bại", loiQuyen);
            throw new LoiNghiepVu(403, loiQuyen);
        }

        var soGio = _cauHinh.GetValue("BaoMat:SoGioPhien", 8);
        var batDau = KiemTraNhap.BayGio;
        batDau = batDau.AddTicks(-(batDau.Ticks % TimeSpan.TicksPerSecond)); // DATETIME2(0)
        var hetHan = batDau.AddHours(soGio);
        var idPhien = Guid.NewGuid().ToString();

        await using (var tx = cn.BeginTransaction())
        {
            await cn.ExecuteAsync("UPDATE dbo.TAIKHOAN SET LanSaiDangNhap = 0 WHERE ID_NguoiDung = @ID_NguoiDung;",
                new { tk.ID_NguoiDung }, tx);
            await cn.ExecuteAsync(@"
INSERT INTO dbo.PHIEN_DANGNHAP (ID_Phien, ID_NguoiDung, BatDau, HetHan, DaThuHoi)
VALUES (@idPhien, @ID_NguoiDung, @batDau, @hetHan, 0);", new { idPhien, tk.ID_NguoiDung, batDau, hetHan }, tx);
            await _nhatKy.GhiAsync(cn, tx, tk.ID_NguoiDung, MaChucNang.XacThuc, $"PHIEN_DANGNHAP {idPhien}",
                HanhDong.DangNhap, "Thành công", $"Đăng nhập, phiên hết hạn {DinhDang.NgayGio(hetHan)}.");
            await tx.CommitAsync();
        }

        var thongTin = await DocThongTinAsync(cn, tk.ID_NguoiDung);
        return Ok(new
        {
            Token = _token.Phat(tk.ID_NguoiDung, idPhien, batDau, hetHan),
            HetHan = hetHan,
            NguoiDung = thongTin
        });
    }

    private static Task<dynamic> DocThongTinAsync(System.Data.IDbConnection cn, string idNguoiDung) =>
        cn.QuerySingleAsync(@"
SELECT t.ID_NguoiDung, t.TenDangNhap, t.HoTen, t.ChucVu, tn.ID_Nhom, n.TenNhom
  FROM dbo.TAIKHOAN AS t
  JOIN dbo.TAIKHOAN_NHOM AS tn ON tn.ID_NguoiDung = t.ID_NguoiDung
  JOIN dbo.NHOMND AS n ON n.ID_Nhom = tn.ID_Nhom
 WHERE t.ID_NguoiDung = @idNguoiDung;", new { idNguoiDung });

    /// <summary>Thông tin người dùng và nhóm quyền của phiên hiện tại.</summary>
    [Authorize]
    [HttpGet("toi")]
    public async Task<IActionResult> Toi()
    {
        var nd = HttpContext.NguoiDung();
        await using var cn = _csdl.TaoKetNoi();
        var thongTin = await DocThongTinAsync(cn, nd.ID_NguoiDung);
        return Ok(new { NguoiDung = thongTin, nd.ID_Phien, nd.HetHan });
    }

    /// <summary>Đăng xuất: thu hồi phiên ngay (token cũ bị từ chối từ yêu cầu kế tiếp).</summary>
    [Authorize]
    [HttpPost("dangxuat")]
    public async Task<IActionResult> DangXuat()
    {
        var nd = HttpContext.NguoiDung();
        await _ghi.ThucHienAsync(nd, MaChucNang.XacThuc, HanhDong.DangXuat, $"PHIEN_DANGNHAP {nd.ID_Phien}",
            async (cn, tx) =>
            {
                await cn.ExecuteAsync("UPDATE dbo.PHIEN_DANGNHAP SET DaThuHoi = 1 WHERE ID_Phien = @ID_Phien;",
                    new { nd.ID_Phien }, tx);
                return new KetQuaGhi<bool>(true, $"PHIEN_DANGNHAP {nd.ID_Phien}", "Đăng xuất, thu hồi phiên.");
            });
        return Ok(new { thongBao = "Đã đăng xuất." });
    }

    /// <summary>Tự đổi mật khẩu (mật khẩu mới tối thiểu 6 ký tự).</summary>
    [Authorize]
    [HttpPost("doimatkhau")]
    public async Task<IActionResult> DoiMatKhau([FromBody] YeuCauDoiMatKhau yc)
    {
        var nd = HttpContext.NguoiDung();
        await _ghi.ThucHienAsync(nd, MaChucNang.QuanLyTaiKhoan, HanhDong.Sua, $"TAIKHOAN {nd.ID_NguoiDung}",
            async (cn, tx) =>
            {
                if (string.IsNullOrEmpty(yc.MatKhauCu) || string.IsNullOrEmpty(yc.MatKhauMoi))
                    throw LoiNghiepVu.NhapSai("Phải nhập mật khẩu cũ và mật khẩu mới.");
                if (yc.MatKhauMoi.Length < DoDaiMatKhauToiThieu)
                    throw LoiNghiepVu.NhapSai($"Mật khẩu mới phải có ít nhất {DoDaiMatKhauToiThieu} ký tự.");
                var bamCu = await cn.ExecuteScalarAsync<string?>(
                    "SELECT MatKhauBam FROM dbo.TAIKHOAN WITH (UPDLOCK) WHERE ID_NguoiDung = @ID_NguoiDung;",
                    new { nd.ID_NguoiDung }, tx);
                if (bamCu == null || !BamMatKhau.KiemTra(yc.MatKhauCu, bamCu))
                    throw LoiNghiepVu.NhapSai("Mật khẩu cũ không đúng.");
                await cn.ExecuteAsync(@"
UPDATE dbo.TAIKHOAN SET MatKhauBam = @bam, NgayDoiMatKhau = @ngay WHERE ID_NguoiDung = @ID_NguoiDung;",
                    new { bam = BamMatKhau.Bam(yc.MatKhauMoi), ngay = KiemTraNhap.BayGio, nd.ID_NguoiDung }, tx);
                return new KetQuaGhi<bool>(true, $"TAIKHOAN {nd.ID_NguoiDung}", "Tự đổi mật khẩu.");
            });
        return Ok(new { thongBao = "Đã đổi mật khẩu." });
    }
}
