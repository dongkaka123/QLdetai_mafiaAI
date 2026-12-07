using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NCKH.Api.BaoMat;
using NCKH.Api.DuLieu;
using NCKH.Api.NghiepVu;

namespace NCKH.Api.Controllers;

/// <summary>
/// M5 — Báo cáo MB05 (đăng ký), MB06 (tiến độ), MB07 (nghiệm thu) — 03.00.12 Truy xuất báo cáo (N1, N2).
/// Số liệu toàn Học viện (tài khoản không gắn phạm vi Khoa/Đơn vị); có bản xuất CSV UTF-8 BOM.
/// Xem trên màn hình: danh sách chi tiết phân trang; bảng tổng hợp và bản CSV luôn tính/xuất toàn bộ.
/// </summary>
[ApiController]
[Route("api/baocao")]
[Authorize(Roles = VaiTro.N1N2)]
public sealed class BaoCaoController : ControllerBase
{
    /// <summary>BP1, BP2 đều thuộc Ban QLKHQS: báo cáo luôn lập cho toàn Học viện.</summary>
    private const string PhamViBaoCao = "Toàn Học viện";

    private readonly KetNoiCsdl _csdl;
    private readonly GhiNhatKy _nhatKy;

    public BaoCaoController(KetNoiCsdl csdl, GhiNhatKy nhatKy)
    {
        _csdl = csdl;
        _nhatKy = nhatKy;
    }

    private static async Task<string> KiemTraNamHocAsync(System.Data.IDbConnection cn, string? idNamHoc) =>
        (await NamHoc.DocAsync(cn, null, DinhDang.Gon(idNamHoc))).ID_NamHoc;

    /// <summary>
    /// Danh sách chi tiết của báo cáo. pt có giá trị (xem trên màn hình): chỉ lấy một trang, tongSo đếm trên toàn tập.
    /// pt = null (xuất CSV): lấy toàn bộ. Bảng tổng hợp theo khoa/đơn vị luôn tính trên toàn tập, không phân trang.
    /// </summary>
    private static async Task<(IEnumerable<dynamic> DanhSach, int TongSo)> DanhSachAsync(System.Data.IDbConnection cn,
        string cte, string nguon, string sapXep, DynamicParameters p, ThamSoTrang? pt)
    {
        if (pt is { } t)
        {
            var (ds, tongSo, _) = await PhanTrang.TruyVanAsync(cn, t, nguon, sapXep, p, tienTo: cte);
            return (ds, tongSo);
        }
        var tatCa = (await cn.QueryAsync($"{cte}\nSELECT * FROM ({nguon}) AS Q ORDER BY {sapXep};", p)).ToList();
        return (tatCa, tatCa.Count);
    }

    /// <summary>Kết quả xem trên màn hình: ThongTin + bảng tổng hợp (toàn tập) + danh sách chi tiết đã phân trang.</summary>
    private static Dictionary<string, object?> KetQuaXem(ThamSoTrang pt, IEnumerable<dynamic> danhSach, int tongSo,
        params (string Ten, object? GiaTri)[] truongDau) =>
        PhanTrang.KetQua(danhSach, tongSo, pt,
            truongDau: truongDau.Select(x => new KeyValuePair<string, object?>(x.Ten, x.GiaTri)));

    // =====================================================================
    // MB05 — Báo cáo kết quả đăng ký
    // =====================================================================
    private sealed record DuLieuMB05(object ThongTin, IEnumerable<dynamic> TheoKhoa, IEnumerable<dynamic> TheoDonVi,
                                     IEnumerable<dynamic> DanhSach, int TongSo);

    private async Task<DuLieuMB05> LapMB05Async(string? idNamHocVao, ThamSoTrang? pt = null)
    {
        await using var cn = _csdl.TaoKetNoi();
        var idNamHoc = await KiemTraNamHocAsync(cn, idNamHocVao);
        var p = new DynamicParameters(new { idNamHoc });

        // Mỗi đề tài lấy dòng đăng ký đại diện: ưu tiên dòng còn hiệu lực, sau đó dòng mới nhất.
        var cte = @"
WITH DT AS (
    SELECT d.ID_DeTai, d.TenDeTai, d.CanBoHD, pdx.ID_KVT, pdx.TenKVT, cdx.KetLuanThamDinh AS KetLuanDeXuat
      FROM dbo.DETAI AS d
      JOIN dbo.CT_PHIEUDEXUAT AS cdx ON cdx.ID_DeTai = d.ID_DeTai
      JOIN dbo.PHIEUDEXUAT AS pdx ON pdx.ID_PhieuDX = cdx.ID_PhieuDX
     WHERE d.ID_NamHoc = @idNamHoc
), DK AS (
    SELECT c.ID_DeTai, c.ID_PhieuDK, c.ID_DonVi, c.HocVien, c.DiemTBNH, c.KetLuanThamDinh, c.NhanXetThamDinh,
           ROW_NUMBER() OVER (PARTITION BY c.ID_DeTai
                              ORDER BY CASE WHEN c.KetLuanThamDinh IN ('ChoThamDinh', 'Dat') THEN 0 ELSE 1 END,
                                       p.NgayLap DESC, p.ID_PhieuDK DESC) AS STT
      FROM dbo.CT_PHIEUDANGKY AS c JOIN dbo.PHIEUDANGKY AS p ON p.ID_PhieuDK = c.ID_PhieuDK
)";
        var theoKhoa = await cn.QueryAsync(cte + @"
SELECT DT.ID_KVT, DT.TenKVT,
       COUNT(*) AS SoDeTaiDeXuat,
       SUM(CASE WHEN DT.KetLuanDeXuat = 'Dat' THEN 1 ELSE 0 END) AS SoDeXuatDat,
       COUNT(DK.ID_DeTai) AS SoDeTaiDangKy,
       SUM(CASE WHEN DK.KetLuanThamDinh = 'Dat' THEN 1 ELSE 0 END) AS SoDuDieuKien,
       SUM(CASE WHEN DK.KetLuanThamDinh = 'KhongDat' THEN 1 ELSE 0 END) AS SoKhongDuDieuKien,
       SUM(CASE WHEN DK.KetLuanThamDinh = 'ChoThamDinh' THEN 1 ELSE 0 END) AS SoChoThamDinh
  FROM DT LEFT JOIN DK ON DK.ID_DeTai = DT.ID_DeTai AND DK.STT = 1
 GROUP BY DT.ID_KVT, DT.TenKVT
 ORDER BY DT.ID_KVT;", p);
        var theoDonVi = await cn.QueryAsync(cte + @"
SELECT DK.ID_DonVi, dv.TenDonVi,
       COUNT(*) AS SoDeTaiDangKy,
       SUM(CASE WHEN DK.KetLuanThamDinh = 'Dat' THEN 1 ELSE 0 END) AS SoDuDieuKien,
       SUM(CASE WHEN DK.KetLuanThamDinh = 'KhongDat' THEN 1 ELSE 0 END) AS SoKhongDuDieuKien,
       SUM(CASE WHEN DK.KetLuanThamDinh = 'ChoThamDinh' THEN 1 ELSE 0 END) AS SoChoThamDinh
  FROM DT JOIN DK ON DK.ID_DeTai = DT.ID_DeTai AND DK.STT = 1
  JOIN dbo.DONVI AS dv ON dv.ID_DonVi = DK.ID_DonVi
 GROUP BY DK.ID_DonVi, dv.TenDonVi
 ORDER BY DK.ID_DonVi;", p);
        var (danhSach, tongSo) = await DanhSachAsync(cn, cte, @"
SELECT DT.ID_KVT, DT.TenKVT, DT.ID_DeTai, DT.TenDeTai, DT.CanBoHD, DT.KetLuanDeXuat,
       DK.ID_PhieuDK, DK.ID_DonVi, dv.TenDonVi, DK.HocVien, DK.DiemTBNH,
       DK.KetLuanThamDinh AS KetLuanDangKy, DK.NhanXetThamDinh AS NhanXetDangKy
  FROM DT LEFT JOIN DK ON DK.ID_DeTai = DT.ID_DeTai AND DK.STT = 1
  LEFT JOIN dbo.DONVI AS dv ON dv.ID_DonVi = DK.ID_DonVi", "Q.ID_KVT, Q.ID_DeTai", p, pt);

        return new DuLieuMB05(new { MauBieu = "MB05", TenBaoCao = "Báo cáo kết quả đăng ký", ID_NamHoc = idNamHoc,
                                    PhamVi = PhamViBaoCao, NgayLap = KiemTraNhap.HomNay },
                              theoKhoa, theoDonVi, danhSach, tongSo);
    }

    /// <summary>
    /// MB05 — Báo cáo kết quả đăng ký (tổng hợp theo khoa và theo đơn vị, tính trên toàn tập);
    /// danh sách chi tiết phân trang (trang, kichThuoc).
    /// </summary>
    [HttpGet("mb05")]
    public async Task<IActionResult> MB05([FromQuery] string? idNamHoc, [FromQuery] int? trang, [FromQuery] int? kichThuoc)
    {
        var nd = HttpContext.NguoiDung();
        var pt = PhanTrang.KiemTra(trang, kichThuoc);
        var bc = await LapMB05Async(idNamHoc, pt);
        await GhiTruyXuat(nd, "MB05", idNamHoc, "xem");
        return Ok(KetQuaXem(pt, bc.DanhSach, bc.TongSo,
            ("ThongTin", bc.ThongTin), ("TheoKhoa", bc.TheoKhoa), ("TheoDonVi", bc.TheoDonVi)));
    }

    /// <summary>MB05 — xuất CSV.</summary>
    [HttpGet("mb05/csv")]
    public async Task<IActionResult> MB05Csv([FromQuery] string? idNamHoc)
    {
        var nd = HttpContext.NguoiDung();
        var bc = await LapMB05Async(idNamHoc);
        var tep = XuatCsv.Tao($"MB05 - Báo cáo kết quả đăng ký - Năm học {idNamHoc} - Phạm vi: {PhamViBaoCao}", new[]
        {
            new KhoiCsv("Tổng hợp theo khoa, viện, trung tâm", new[]
            {
                ("TenKVT", "Khoa, viện, trung tâm"), ("SoDeTaiDeXuat", "Số đề tài đề xuất"), ("SoDeXuatDat", "Số đề xuất đạt"),
                ("SoDeTaiDangKy", "Số đề tài đăng ký"), ("SoDuDieuKien", "Đủ điều kiện"),
                ("SoKhongDuDieuKien", "Không đủ điều kiện"), ("SoChoThamDinh", "Chờ thẩm định")
            }, bc.TheoKhoa),
            new KhoiCsv("Tổng hợp theo đơn vị quản lý học viên", new[]
            {
                ("TenDonVi", "Đơn vị"), ("SoDeTaiDangKy", "Số đề tài đăng ký"), ("SoDuDieuKien", "Đủ điều kiện"),
                ("SoKhongDuDieuKien", "Không đủ điều kiện"), ("SoChoThamDinh", "Chờ thẩm định")
            }, bc.TheoDonVi),
            new KhoiCsv("Danh sách đề tài", new[]
            {
                ("TenKVT", "Khoa, viện, trung tâm"), ("ID_DeTai", "Mã đề tài"), ("TenDeTai", "Tên đề tài"),
                ("CanBoHD", "Cán bộ hướng dẫn"), ("KetLuanDeXuat", "Kết luận đề xuất"), ("TenDonVi", "Đơn vị đăng ký"),
                ("HocVien", "Học viên"), ("DiemTBNH", "Điểm TBNH chủ trì"), ("KetLuanDangKy", "Kết luận đăng ký"),
                ("NhanXetDangKy", "Nhận xét")
            }, bc.DanhSach)
        });
        await GhiTruyXuat(nd, "MB05", idNamHoc, "xuất CSV");
        return File(tep, "text/csv; charset=utf-8", $"MB05_{idNamHoc}.csv");
    }

    // =====================================================================
    // MB06 — Báo cáo kết quả tiến độ (theo đợt)
    // =====================================================================
    private sealed record DuLieuMB06(object ThongTin, IEnumerable<dynamic> TheoKhoa, IEnumerable<dynamic> DanhSach, int TongSo);

    private async Task<DuLieuMB06> LapMB06Async(string? idNamHocVao, byte? dot, ThamSoTrang? pt = null)
    {
        if (dot is not (1 or 2)) throw LoiNghiepVu.NhapSai("Phải chọn đợt tiến độ 1 hoặc 2.");
        await using var cn = _csdl.TaoKetNoi();
        var idNamHoc = await KiemTraNamHocAsync(cn, idNamHocVao);
        var p = new DynamicParameters(new { idNamHoc, dot });

        var cte = @"
WITH TD AS (
    SELECT v.*, pdx.TenKVT, ctd.GhiChu,
           (SELECT TOP (1) c.HocVien FROM dbo.CT_PHIEUDANGKY AS c
             WHERE c.ID_DeTai = v.ID_DeTai AND c.KetLuanThamDinh = 'Dat') AS HocVien
      FROM dbo.vw_DoLechTienDo AS v
      JOIN dbo.CT_PHIEUDEXUAT AS cdx ON cdx.ID_DeTai = v.ID_DeTai
      JOIN dbo.PHIEUDEXUAT AS pdx ON pdx.ID_PhieuDX = cdx.ID_PhieuDX
      LEFT JOIN dbo.CT_PHIEUTIENDO AS ctd ON ctd.ID_PhieuTD = v.ID_PhieuTD AND ctd.ID_DeTai = v.ID_DeTai
     WHERE v.ID_NamHoc = @idNamHoc AND v.Dot = @dot
)";
        var theoKhoa = await cn.QueryAsync(cte + @"
SELECT ID_KVT, TenKVT,
       COUNT(*) AS SoDeTaiCoKeHoach,
       COUNT(ID_PhieuTD) AS SoDaNop,
       SUM(CASE WHEN ID_PhieuTD IS NOT NULL AND PhanTramThucTe < 30 THEN 1 ELSE 0 END) AS SoDuoi30,
       SUM(CASE WHEN PhanTramThucTe >= 30 THEN 1 ELSE 0 END) AS SoTu30TroLen,
       SUM(CASE WHEN KetLuanThamDinh = 'Dat' THEN 1 ELSE 0 END) AS SoDat,
       SUM(CASE WHEN KetLuanThamDinh = 'KhongDat' THEN 1 ELSE 0 END) AS SoKhongDat,
       SUM(CASE WHEN KetLuanThamDinh = 'ChoThamDinh' THEN 1 ELSE 0 END) AS SoChoThamDinh,
       SUM(CASE WHEN MucCanhBao = N'Đỏ' THEN 1 ELSE 0 END) AS SoDo,
       SUM(CASE WHEN MucCanhBao = N'Vàng' THEN 1 ELSE 0 END) AS SoVang,
       SUM(CASE WHEN MucCanhBao = N'Xanh' THEN 1 ELSE 0 END) AS SoXanh,
       SUM(CASE WHEN MucCanhBao = N'Chưa đến hạn' THEN 1 ELSE 0 END) AS SoChuaDenHan
  FROM TD GROUP BY ID_KVT, TenKVT ORDER BY ID_KVT;", p);
        var (danhSach, tongSo) = await DanhSachAsync(cn, cte, @"
SELECT ID_KVT, TenKVT, ID_DeTai, TenDeTai, HocVien, CanBoHD, Dot, HanNop, PhanTramKeHoach,
       ID_PhieuTD, NgayNop, PhanTramThucTe, KetLuanThamDinh, DoLech, MucCanhBao, LyDo, GhiChu
  FROM TD", "Q.ID_KVT, Q.ID_DeTai", p, pt);

        return new DuLieuMB06(new { MauBieu = "MB06", TenBaoCao = "Báo cáo kết quả tiến độ", ID_NamHoc = idNamHoc, Dot = dot,
                                    PhamVi = PhamViBaoCao, NgayLap = KiemTraNhap.HomNay },
                              theoKhoa, danhSach, tongSo);
    }

    /// <summary>
    /// MB06 — Báo cáo kết quả tiến độ theo đợt (nhóm &lt;30% / ≥30% theo R7, kèm mức cảnh báo);
    /// tổng hợp theo khoa tính trên toàn tập, danh sách chi tiết phân trang (trang, kichThuoc).
    /// </summary>
    [HttpGet("mb06")]
    public async Task<IActionResult> MB06([FromQuery] string? idNamHoc, [FromQuery] byte? dot,
                                          [FromQuery] int? trang, [FromQuery] int? kichThuoc)
    {
        var nd = HttpContext.NguoiDung();
        var pt = PhanTrang.KiemTra(trang, kichThuoc);
        var bc = await LapMB06Async(idNamHoc, dot, pt);
        await GhiTruyXuat(nd, "MB06", $"{idNamHoc} đợt {dot}", "xem");
        return Ok(KetQuaXem(pt, bc.DanhSach, bc.TongSo, ("ThongTin", bc.ThongTin), ("TheoKhoa", bc.TheoKhoa)));
    }

    /// <summary>MB06 — xuất CSV.</summary>
    [HttpGet("mb06/csv")]
    public async Task<IActionResult> MB06Csv([FromQuery] string? idNamHoc, [FromQuery] byte? dot)
    {
        var nd = HttpContext.NguoiDung();
        var bc = await LapMB06Async(idNamHoc, dot);
        var tep = XuatCsv.Tao($"MB06 - Báo cáo kết quả tiến độ đợt {dot} - Năm học {idNamHoc} - Phạm vi: {PhamViBaoCao}", new[]
        {
            new KhoiCsv("Tổng hợp theo khoa, viện, trung tâm", new[]
            {
                ("TenKVT", "Khoa, viện, trung tâm"), ("SoDeTaiCoKeHoach", "Số đề tài theo kế hoạch"), ("SoDaNop", "Số đã nộp báo cáo"),
                ("SoDuoi30", "Dưới 30%"), ("SoTu30TroLen", "Từ 30% trở lên"), ("SoDat", "Thẩm định đạt"),
                ("SoKhongDat", "Thẩm định không đạt"), ("SoChoThamDinh", "Chờ thẩm định"),
                ("SoDo", "Mức Đỏ"), ("SoVang", "Mức Vàng"), ("SoXanh", "Mức Xanh"), ("SoChuaDenHan", "Chưa đến hạn")
            }, bc.TheoKhoa),
            new KhoiCsv("Danh sách đề tài", new[]
            {
                ("TenKVT", "Khoa, viện, trung tâm"), ("ID_DeTai", "Mã đề tài"), ("TenDeTai", "Tên đề tài"),
                ("HocVien", "Chủ nhiệm đề tài (học viên)"), ("CanBoHD", "Cán bộ hướng dẫn"), ("HanNop", "Hạn nộp"),
                ("PhanTramKeHoach", "% kế hoạch"), ("NgayNop", "Ngày nộp"), ("PhanTramThucTe", "% thực tế"),
                ("DoLech", "Độ lệch (điểm %)"), ("KetLuanThamDinh", "Kết luận thẩm định"), ("MucCanhBao", "Mức cảnh báo"),
                ("LyDo", "Lý do"), ("GhiChu", "Ghi chú")
            }, bc.DanhSach)
        });
        await GhiTruyXuat(nd, "MB06", $"{idNamHoc} đợt {dot}", "xuất CSV");
        return File(tep, "text/csv; charset=utf-8", $"MB06_{idNamHoc}_dot{dot}.csv");
    }

    // =====================================================================
    // MB07 — Báo cáo kết quả nghiệm thu
    // =====================================================================
    private sealed record DuLieuMB07(object ThongTin, IEnumerable<dynamic> TheoKhoa, IEnumerable<dynamic> DanhSach, int TongSo);

    private async Task<DuLieuMB07> LapMB07Async(string? idNamHocVao, ThamSoTrang? pt = null)
    {
        await using var cn = _csdl.TaoKetNoi();
        var idNamHoc = await KiemTraNamHocAsync(cn, idNamHocVao);
        var p = new DynamicParameters(new { idNamHoc });

        // Đề tài đang thực hiện = đã có kế hoạch tiến độ (đã cập nhật đăng ký).
        // Mỗi đề tài lấy dòng nghiệm thu mới nhất. Xếp loại R9 theo điểm trung bình thang 10.
        var cte = @"
WITH DT AS (
    SELECT d.ID_DeTai, d.TenDeTai, d.CanBoHD, pdx.ID_KVT, pdx.TenKVT
      FROM dbo.DETAI AS d
      JOIN dbo.CT_PHIEUDEXUAT AS cdx ON cdx.ID_DeTai = d.ID_DeTai
      JOIN dbo.PHIEUDEXUAT AS pdx ON pdx.ID_PhieuDX = cdx.ID_PhieuDX
     WHERE d.ID_NamHoc = @idNamHoc
       AND EXISTS (SELECT 1 FROM dbo.KEHOACHTIENDO AS k WHERE k.ID_DeTai = d.ID_DeTai)
), NT AS (
    SELECT c.ID_DeTai, c.ID_PhieuNT, p.NgayLap, c.KetQuaNghiemThu, c.GhiChu, c.DiemTrungBinh,
           c.KetLuanThamDinh, c.NhanXetThamDinh,
           CASE WHEN c.DiemTrungBinh IS NULL THEN NULL
                WHEN c.DiemTrungBinh >= 9 THEN N'Xuất sắc'
                WHEN c.DiemTrungBinh >= 8 THEN N'Giỏi'
                WHEN c.DiemTrungBinh >= 7 THEN N'Khá'
                WHEN c.DiemTrungBinh >= 5 THEN N'Đạt'
                ELSE N'Không đạt' END AS XepLoai,
           ROW_NUMBER() OVER (PARTITION BY c.ID_DeTai ORDER BY p.NgayLap DESC, p.ID_PhieuNT DESC) AS STT
      FROM dbo.CT_PHIEUNGHIEMTHU AS c JOIN dbo.PHIEUNGHIEMTHU AS p ON p.ID_PhieuNT = c.ID_PhieuNT
)";
        var theoKhoa = await cn.QueryAsync(cte + @"
SELECT DT.ID_KVT, DT.TenKVT,
       COUNT(*) AS SoDeTaiThucHien,
       COUNT(NT.ID_DeTai) AS SoCoPhieuNghiemThu,
       SUM(CASE WHEN NT.KetLuanThamDinh IN ('Dat', 'KhongDat') THEN 1 ELSE 0 END) AS SoDaNghiemThu,
       SUM(CASE WHEN NT.KetLuanThamDinh = 'ChoThamDinh' THEN 1 ELSE 0 END) AS SoChoThamDinh,
       COUNT(*) - SUM(CASE WHEN NT.KetLuanThamDinh IN ('Dat', 'KhongDat') THEN 1 ELSE 0 END) AS SoChuaNghiemThu,
       SUM(CASE WHEN NT.KetLuanThamDinh IN ('Dat', 'KhongDat') AND NT.XepLoai = N'Xuất sắc' THEN 1 ELSE 0 END) AS SoXuatSac,
       SUM(CASE WHEN NT.KetLuanThamDinh IN ('Dat', 'KhongDat') AND NT.XepLoai = N'Giỏi' THEN 1 ELSE 0 END) AS SoGioi,
       SUM(CASE WHEN NT.KetLuanThamDinh IN ('Dat', 'KhongDat') AND NT.XepLoai = N'Khá' THEN 1 ELSE 0 END) AS SoKha,
       SUM(CASE WHEN NT.KetLuanThamDinh IN ('Dat', 'KhongDat') AND NT.XepLoai = N'Đạt' THEN 1 ELSE 0 END) AS SoDat,
       SUM(CASE WHEN NT.KetLuanThamDinh IN ('Dat', 'KhongDat') AND NT.XepLoai = N'Không đạt' THEN 1 ELSE 0 END) AS SoKhongDat
  FROM DT LEFT JOIN NT ON NT.ID_DeTai = DT.ID_DeTai AND NT.STT = 1
 GROUP BY DT.ID_KVT, DT.TenKVT ORDER BY DT.ID_KVT;", p);
        var (danhSach, tongSo) = await DanhSachAsync(cn, cte, @"
SELECT DT.ID_KVT, DT.TenKVT, DT.ID_DeTai, DT.TenDeTai, DT.CanBoHD,
       NT.ID_PhieuNT, NT.NgayLap, NT.DiemTrungBinh, NT.XepLoai, NT.KetLuanThamDinh, NT.KetQuaNghiemThu,
       NT.GhiChu, NT.NhanXetThamDinh
  FROM DT LEFT JOIN NT ON NT.ID_DeTai = DT.ID_DeTai AND NT.STT = 1", "Q.ID_KVT, Q.ID_DeTai", p, pt);

        return new DuLieuMB07(new { MauBieu = "MB07", TenBaoCao = "Báo cáo kết quả nghiệm thu", ID_NamHoc = idNamHoc,
                                    PhamVi = PhamViBaoCao, NgayLap = KiemTraNhap.HomNay },
                              theoKhoa, danhSach, tongSo);
    }

    /// <summary>
    /// MB07 — Báo cáo kết quả nghiệm thu (xếp loại XS/G/K/Đ/KĐ theo R9); tổng hợp theo khoa tính trên toàn tập,
    /// danh sách chi tiết phân trang (trang, kichThuoc).
    /// </summary>
    [HttpGet("mb07")]
    public async Task<IActionResult> MB07([FromQuery] string? idNamHoc, [FromQuery] int? trang, [FromQuery] int? kichThuoc)
    {
        var nd = HttpContext.NguoiDung();
        var pt = PhanTrang.KiemTra(trang, kichThuoc);
        var bc = await LapMB07Async(idNamHoc, pt);
        await GhiTruyXuat(nd, "MB07", idNamHoc, "xem");
        return Ok(KetQuaXem(pt, bc.DanhSach, bc.TongSo, ("ThongTin", bc.ThongTin), ("TheoKhoa", bc.TheoKhoa)));
    }

    /// <summary>MB07 — xuất CSV.</summary>
    [HttpGet("mb07/csv")]
    public async Task<IActionResult> MB07Csv([FromQuery] string? idNamHoc)
    {
        var nd = HttpContext.NguoiDung();
        var bc = await LapMB07Async(idNamHoc);
        var tep = XuatCsv.Tao($"MB07 - Báo cáo kết quả nghiệm thu - Năm học {idNamHoc} - Phạm vi: {PhamViBaoCao}", new[]
        {
            new KhoiCsv("Tổng hợp theo khoa, viện, trung tâm", new[]
            {
                ("TenKVT", "Khoa, viện, trung tâm"), ("SoDeTaiThucHien", "Số đề tài thực hiện"),
                ("SoCoPhieuNghiemThu", "Số đề tài đưa ra nghiệm thu"), ("SoDaNghiemThu", "Số đã nghiệm thu"),
                ("SoChoThamDinh", "Chờ thẩm định"), ("SoChuaNghiemThu", "Chưa nghiệm thu"),
                ("SoXuatSac", "XS"), ("SoGioi", "G"), ("SoKha", "K"), ("SoDat", "Đ"), ("SoKhongDat", "KĐ")
            }, bc.TheoKhoa),
            new KhoiCsv("Danh sách đề tài", new[]
            {
                ("TenKVT", "Khoa, viện, trung tâm"), ("ID_DeTai", "Mã đề tài"), ("TenDeTai", "Tên đề tài"),
                ("CanBoHD", "Cán bộ hướng dẫn"), ("ID_PhieuNT", "Phiếu nghiệm thu"), ("NgayLap", "Ngày lập"),
                ("DiemTrungBinh", "Điểm trung bình"), ("XepLoai", "Xếp loại"), ("KetLuanThamDinh", "Kết luận thẩm định"),
                ("KetQuaNghiemThu", "Kết quả nghiệm thu"), ("GhiChu", "Ghi chú"), ("NhanXetThamDinh", "Nhận xét")
            }, bc.DanhSach)
        });
        await GhiTruyXuat(nd, "MB07", idNamHoc, "xuất CSV");
        return File(tep, "text/csv; charset=utf-8", $"MB07_{idNamHoc}.csv");
    }

    private Task GhiTruyXuat(NguoiDungPhien nd, string mau, string? ky, string cach) =>
        _nhatKy.GhiTruyXuatAsync(nd.ID_NguoiDung, MaChucNang.TruyXuatBaoCao, $"{mau} {ky}",
            $"Truy xuất báo cáo {mau} kỳ {ky} ({cach}), phạm vi {PhamViBaoCao}.");
}
