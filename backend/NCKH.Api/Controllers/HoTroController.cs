using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NCKH.Api.BaoMat;
using NCKH.Api.DuLieu;
using NCKH.Api.MoHinh;
using NCKH.Api.NghiepVu;

namespace NCKH.Api.Controllers;

/// <summary>
/// M6 — Hỗ trợ ra quyết định: cảnh báo độ lệch tiến độ (vw_DoLechTienDo) và phiếu kiểm tra tại chỗ
/// (KIEMTRATAICHO). Mã chức năng 04.00.xx là mã TẠM, chờ nhóm chốt.
/// </summary>
[ApiController]
[Route("api/hotro")]
[Authorize(Roles = VaiTro.N1N2)]
public sealed class HoTroController : ControllerBase
{
    private static readonly string[] KienNghiHopLe = { "Tiếp tục", "Điều chỉnh", "Dừng" };
    private static readonly string[] MucCanhBaoHopLe = { "Đỏ", "Vàng", "Xanh", "Chưa đến hạn" };

    private readonly KetNoiCsdl _csdl;
    private readonly DichVuGhi _ghi;
    private readonly GhiNhatKy _nhatKy;

    public HoTroController(KetNoiCsdl csdl, DichVuGhi ghi, GhiNhatKy nhatKy)
    {
        _csdl = csdl;
        _ghi = ghi;
        _nhatKy = nhatKy;
    }

    /// <summary>
    /// Danh sách cảnh báo toàn Học viện. Mặc định chỉ liệt kê mức Đỏ và Vàng (đề tài cần xử lý);
    /// truyền mucCanhBao (có thể lặp) để chọn mức khác: Đỏ, Vàng, Xanh, Chưa đến hạn. Phân trang (trang, kichThuoc);
    /// tongHop.SoDo/SoVang/SoXanh/SoChuaDenHan: số dòng theo mức trên toàn tập lọc.
    /// </summary>
    [HttpGet("canhbao")]
    public async Task<IActionResult> CanhBao([FromQuery] string? idNamHoc, [FromQuery] byte? dot,
                                             [FromQuery] string[]? mucCanhBao,
                                             [FromQuery] int? trang, [FromQuery] int? kichThuoc)
    {
        var nd = HttpContext.NguoiDung();
        var pt = PhanTrang.KiemTra(trang, kichThuoc);
        var dsMuc = (mucCanhBao ?? Array.Empty<string>()).Select(DinhDang.Gon).Where(m => m != null).Cast<string>().ToList();
        if (dsMuc.Count == 0) dsMuc = new() { "Đỏ", "Vàng" };
        var sai = dsMuc.FirstOrDefault(m => !MucCanhBaoHopLe.Contains(m));
        if (sai != null) throw LoiNghiepVu.NhapSai($"Mức cảnh báo \"{sai}\" không hợp lệ (chỉ: {string.Join(", ", MucCanhBaoHopLe)}).");
        if (dot is not (null or 1 or 2)) throw LoiNghiepVu.NhapSai("Đợt tiến độ chỉ được là 1 hoặc 2.");

        var p = new DynamicParameters(new { idNamHoc = DinhDang.Gon(idNamHoc), dot, dsMuc });
        await using var cn = _csdl.TaoKetNoi();
        var (ds, tongSo, tongHop) = await PhanTrang.TruyVanAsync(cn, pt, @"
SELECT v.*, pdx.TenKVT,
       (SELECT TOP (1) k.ID_KiemTra FROM dbo.KIEMTRATAICHO AS k
         WHERE k.ID_DeTai = v.ID_DeTai AND k.KetLuan IS NULL ORDER BY k.ID_KiemTra DESC) AS ID_KiemTraDangMo
  FROM dbo.vw_DoLechTienDo AS v
  JOIN dbo.CT_PHIEUDEXUAT AS cdx ON cdx.ID_DeTai = v.ID_DeTai
  JOIN dbo.PHIEUDEXUAT AS pdx ON pdx.ID_PhieuDX = cdx.ID_PhieuDX
 WHERE (@idNamHoc IS NULL OR v.ID_NamHoc = @idNamHoc)
   AND (@dot IS NULL OR v.Dot = @dot)
   AND v.MucCanhBao IN @dsMuc",
            "CASE Q.MucCanhBao WHEN N'Đỏ' THEN 1 WHEN N'Vàng' THEN 2 WHEN N'Xanh' THEN 3 ELSE 4 END, Q.DoLech DESC, Q.ID_DeTai, Q.Dot",
            p, cotTongHop: @"
       SUM(CASE WHEN Q.MucCanhBao = N'Đỏ' THEN 1 ELSE 0 END) AS SoDo,
       SUM(CASE WHEN Q.MucCanhBao = N'Vàng' THEN 1 ELSE 0 END) AS SoVang,
       SUM(CASE WHEN Q.MucCanhBao = N'Xanh' THEN 1 ELSE 0 END) AS SoXanh,
       SUM(CASE WHEN Q.MucCanhBao = N'Chưa đến hạn' THEN 1 ELSE 0 END) AS SoChuaDenHan");

        await _nhatKy.GhiTruyXuatAsync(nd.ID_NguoiDung, MaChucNang.XemCanhBao, "vw_DoLechTienDo",
            $"Xem cảnh báo mức {string.Join(", ", dsMuc)}; năm học {idNamHoc ?? "tất cả"}; đợt {dot?.ToString() ?? "tất cả"}.");
        return Ok(PhanTrang.KetQua(ds, tongSo, pt, tongHop));
    }

    /// <summary>
    /// Danh sách phiếu kiểm tra tại chỗ toàn Học viện (N1, N2 xem), kèm số tự báo để đối chiếu;
    /// phân trang (trang, kichThuoc).
    /// </summary>
    [HttpGet("kiemtra")]
    public async Task<IActionResult> DanhSachKiemTra([FromQuery] string? idDeTai, [FromQuery] bool? chuaKetLuan,
                                                     [FromQuery] int? trang, [FromQuery] int? kichThuoc)
    {
        var pt = PhanTrang.KiemTra(trang, kichThuoc);
        var p = new DynamicParameters(new { idDeTai = DinhDang.Gon(idDeTai), chuaKetLuan });
        await using var cn = _csdl.TaoKetNoi();
        var (ds, tongSo, _) = await PhanTrang.TruyVanAsync(cn, pt, @"
SELECT k.ID_KiemTra, k.ID_DeTai, d.TenDeTai, d.CanBoHD, k.Dot, k.NgayKiemTra, k.ID_NguoiDung, t.HoTen AS NguoiMoPhieu,
       v.PhanTramKeHoach, v.PhanTramThucTe AS PhanTramTuBao, k.PhanTramKiemTra,
       v.PhanTramThucTe - k.PhanTramKiemTra AS ChenhLechTuBao,
       v.MucCanhBao, k.KetLuan, k.KienNghi,
       CASE WHEN k.KetLuan IS NULL THEN N'Chưa kết luận' ELSE N'Đã kết luận' END AS TinhTrang
  FROM dbo.KIEMTRATAICHO AS k
  JOIN dbo.DETAI AS d ON d.ID_DeTai = k.ID_DeTai
  JOIN dbo.TAIKHOAN AS t ON t.ID_NguoiDung = k.ID_NguoiDung
  LEFT JOIN dbo.vw_DoLechTienDo AS v ON v.ID_DeTai = k.ID_DeTai AND v.Dot = k.Dot
 WHERE (@idDeTai IS NULL OR k.ID_DeTai = @idDeTai)
   AND (@chuaKetLuan IS NULL OR (@chuaKetLuan = 1 AND k.KetLuan IS NULL) OR (@chuaKetLuan = 0 AND k.KetLuan IS NOT NULL))",
            "Q.NgayKiemTra DESC, Q.ID_KiemTra DESC", p);
        return Ok(PhanTrang.KetQua(ds, tongSo, pt));
    }

    /// <summary>
    /// Mở phiếu kiểm tra tại chỗ — N2. Đề tài phải có kế hoạch của đợt; chặn mở phiếu thứ hai khi đề tài
    /// còn phiếu chưa kết luận.
    /// </summary>
    [HttpPost("kiemtra")]
    [Authorize(Roles = VaiTro.N2)]
    public async Task<IActionResult> MoKiemTra([FromBody] YeuCauMoKiemTra yc)
    {
        var nd = HttpContext.NguoiDung();
        var idDeTai = DinhDang.Gon(yc.ID_DeTai);
        var kq = await _ghi.ThucHienAsync(nd, MaChucNang.MoKiemTraTaiCho, HanhDong.Them, $"KIEMTRATAICHO (đề tài {idDeTai})",
            async (cn, tx) =>
            {
                if (idDeTai == null) throw LoiNghiepVu.NhapSai("Phải chọn đề tài cần kiểm tra.");
                if (yc.Dot is not (1 or 2)) throw LoiNghiepVu.NhapSai("Đợt kiểm tra chỉ được là 1 hoặc 2.");
                var ngay = (yc.NgayKiemTra ?? KiemTraNhap.HomNay).Date;
                if (ngay > KiemTraNhap.HomNay) throw LoiNghiepVu.NhapSai("Ngày kiểm tra không được sau ngày hiện tại.");

                var idNamHoc = await cn.ExecuteScalarAsync<string?>(
                    "SELECT ID_NamHoc FROM dbo.DETAI WHERE ID_DeTai = @idDeTai;", new { idDeTai }, tx)
                    ?? throw LoiNghiepVu.NhapSai($"Không tìm thấy đề tài {idDeTai}.");

                var coKeHoach = await cn.ExecuteScalarAsync<int>(
                    "SELECT COUNT(*) FROM dbo.KEHOACHTIENDO WHERE ID_DeTai = @idDeTai AND Dot = @Dot;", new { idDeTai, yc.Dot }, tx);
                if (coKeHoach == 0)
                    throw LoiNghiepVu.NhapSai($"Đề tài {idDeTai} chưa có kế hoạch tiến độ đợt {yc.Dot}, không mở được phiếu kiểm tra.");

                var dangMo = await cn.ExecuteScalarAsync<string?>(@"
SELECT TOP (1) ID_KiemTra FROM dbo.KIEMTRATAICHO WITH (UPDLOCK, HOLDLOCK)
 WHERE ID_DeTai = @idDeTai AND KetLuan IS NULL;", new { idDeTai }, tx);
                if (dangMo != null)
                    throw LoiNghiepVu.XungDot($"Đề tài {idDeTai} đang có phiếu kiểm tra {dangMo} chưa kết luận. " +
                                              "Phải kết luận phiếu đó trước khi mở phiếu mới.");

                var ma = await CapMa.MaPhieuTiepAsync(cn, tx, "KT", idNamHoc);
                await cn.ExecuteAsync(@"
INSERT INTO dbo.KIEMTRATAICHO (ID_KiemTra, ID_DeTai, Dot, NgayKiemTra, ID_NguoiDung)
VALUES (@ma, @idDeTai, @Dot, @ngay, @ID_NguoiDung);", new { ma, idDeTai, yc.Dot, ngay, nd.ID_NguoiDung }, tx);

                return new KetQuaGhi<object>(new { ID_KiemTra = ma, ID_DeTai = idDeTai, yc.Dot, NgayKiemTra = ngay },
                    $"KIEMTRATAICHO {ma}",
                    $"Mở phiếu kiểm tra tại chỗ đề tài {idDeTai} đợt {yc.Dot}, ngày {DinhDang.Ngay(ngay)}.");
            });
        return Ok(kq);
    }

    /// <summary>Kết luận phiếu kiểm tra tại chỗ — N2. Bắt buộc kết luận và kiến nghị (Tiếp tục/Điều chỉnh/Dừng); chỉ khi chưa kết luận.</summary>
    [HttpPut("kiemtra/{id}/ketluan")]
    [Authorize(Roles = VaiTro.N2)]
    public async Task<IActionResult> KetLuanKiemTra(string id, [FromBody] YeuCauKetLuanKiemTra yc)
    {
        var nd = HttpContext.NguoiDung();
        await _ghi.ThucHienAsync(nd, MaChucNang.KetLuanKiemTraTaiCho, HanhDong.Sua, $"KIEMTRATAICHO {id}",
            async (cn, tx) =>
            {
                var ketLuan = KiemTraNhap.BatBuoc(yc.KetLuan, "kết luận kiểm tra", 1000);
                var kienNghi = DinhDang.Gon(yc.KienNghi);
                if (kienNghi == null || !KienNghiHopLe.Contains(kienNghi))
                    throw LoiNghiepVu.NhapSai("Phải chọn kiến nghị: Tiếp tục, Điều chỉnh hoặc Dừng.");
                decimal? phanTram = yc.PhanTramKiemTra == null
                    ? null
                    : KiemTraNhap.TrongKhoang(yc.PhanTramKiemTra, "phần trăm kiểm tra", 0, 100);

                var soDong = await cn.ExecuteAsync(@"
UPDATE dbo.KIEMTRATAICHO SET PhanTramKiemTra = @phanTram, KetLuan = @ketLuan, KienNghi = @kienNghi
 WHERE ID_KiemTra = @id AND KetLuan IS NULL;", new { id, phanTram, ketLuan, kienNghi }, tx);
                if (soDong == 0)
                {
                    var tonTai = await cn.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.KIEMTRATAICHO WHERE ID_KiemTra = @id;", new { id }, tx);
                    throw tonTai == 0
                        ? LoiNghiepVu.KhongTimThay($"Không tìm thấy phiếu kiểm tra {id}.")
                        : LoiNghiepVu.XungDot($"Phiếu kiểm tra {id} đã được kết luận, không được ghi đè.");
                }
                return new KetQuaGhi<bool>(true, $"KIEMTRATAICHO {id}",
                    $"Kết luận kiểm tra: kiến nghị {kienNghi}; % kiểm tra {(phanTram == null ? "-" : DinhDang.PhanTram(phanTram.Value))}.");
            });
        return Ok(new { thongBao = $"Đã lưu kết luận phiếu kiểm tra {id}." });
    }
}


/* =====================================================================
 * MẪU THAM KHẢO CHỈNH NHANH BACKEND (HoTroController.cs)
 * ---------------------------------------------------------------------
 * 1) Thêm cột hiển thị ở bảng cảnh báo: bổ sung cột vào SELECT của CanhBao()
 *    (ví dụ d.CanBoHD, d.BoMon sau khi JOIN dbo.DETAI).
 *
 * 2) Validate thêm khi ghi kết luận kiểm tra tại chỗ (KetLuanKiemTra):
 *    if (ketLuan.Length < 10)
 *        throw LoiNghiepVu.NhapSai("Nội dung kết luận kiểm tra quá ngắn (tối thiểu 10 ký tự).");
 *
 * 3) Đổi ngưỡng cảnh báo 20 / 10 điểm %: chạy ALTER VIEW dbo.vw_DoLechTienDo trong SQL Server.
 * ===================================================================== */
