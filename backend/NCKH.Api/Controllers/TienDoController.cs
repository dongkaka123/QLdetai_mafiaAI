using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NCKH.Api.BaoMat;
using NCKH.Api.DuLieu;
using NCKH.Api.MoHinh;
using NCKH.Api.NghiepVu;

namespace NCKH.Api.Controllers;

/// <summary>M3 — Phiếu kết quả tiến độ (MB03): N1 (BP1) lập theo đợt cho Khoa/Viện được chọn, N2 (BP2) thẩm định.</summary>
[ApiController]
[Route("api/tiendo")]
[Authorize(Roles = VaiTro.TatCa)]
public sealed class TienDoController : ControllerBase
{
    private readonly KetNoiCsdl _csdl;
    private readonly DichVuGhi _ghi;

    public TienDoController(KetNoiCsdl csdl, DichVuGhi ghi)
    {
        _csdl = csdl;
        _ghi = ghi;
    }

    /// <summary>
    /// Danh sách phiếu tiến độ toàn Học viện, phân trang (trang, kichThuoc). Lọc: năm học, đợt, tuKhoa (số phiếu, mã/tên đề tài),
    /// idKVT (Khoa/Viện), trangThaiThamDinh (ChoThamDinh | DaXong). tongHop.SoChoThamDinh tính trên toàn tập lọc.
    /// </summary>
    [HttpGet]
    public async Task<IActionResult> DanhSach([FromQuery] string? idNamHoc, [FromQuery] byte? dot,
                                              [FromQuery] string? tuKhoa, [FromQuery] string? idKVT,
                                              [FromQuery] string? trangThaiThamDinh,
                                              [FromQuery] int? trang, [FromQuery] int? kichThuoc)
    {
        var pt = PhanTrang.KiemTra(trang, kichThuoc);
        var trangThaiTD = LocPhieu.TrangThai(trangThaiThamDinh);
        await using var cn = _csdl.TaoKetNoi();
        var (ds, tongSo, tongHop) = await PhanTrang.TruyVanAsync(cn, pt, $@"
SELECT p.ID_PhieuTD, p.NgayLap, p.Dot, p.ID_KVT, k.TenKVT, p.ID_NguoiDung, p.TenNguoiDung,
       MIN(d.ID_NamHoc) AS ID_NamHoc,
       COUNT(c.ID_DeTai) AS SoDeTai,
       SUM(CASE WHEN c.KetLuanThamDinh = 'ChoThamDinh' THEN 1 ELSE 0 END) AS SoChoThamDinh,
       SUM(CASE WHEN c.KetLuanThamDinh = 'Dat' THEN 1 ELSE 0 END) AS SoDat,
       SUM(CASE WHEN c.KetLuanThamDinh = 'KhongDat' THEN 1 ELSE 0 END) AS SoKhongDat
  FROM dbo.PHIEUTIENDO AS p
  JOIN dbo.KHOAVIENTRUNGTAM AS k ON k.ID_KVT = p.ID_KVT
  LEFT JOIN dbo.CT_PHIEUTIENDO AS c ON c.ID_PhieuTD = p.ID_PhieuTD
  LEFT JOIN dbo.DETAI AS d ON d.ID_DeTai = c.ID_DeTai
 WHERE (@dot IS NULL OR p.Dot = @dot)
   AND {LocPhieu.DieuKien(CacLoaiPhieu.TienDo, "ID_KVT")}
 GROUP BY p.ID_PhieuTD, p.NgayLap, p.Dot, p.ID_KVT, k.TenKVT, p.ID_NguoiDung, p.TenNguoiDung
HAVING (@idNamHoc IS NULL OR MIN(d.ID_NamHoc) = @idNamHoc){LocPhieu.DieuKienNhom}",
            "Q.NgayLap DESC, Q.ID_PhieuTD DESC",
            new { idNamHoc, dot, tuKhoa = LocPhieu.TuKhoa(tuKhoa), locDonVi = DinhDang.Gon(idKVT), trangThaiTD },
            cotTongHop: "ISNULL(SUM(Q.SoChoThamDinh), 0) AS SoChoThamDinh");
        return Ok(PhanTrang.KetQua(ds, tongSo, pt, tongHop));
    }

    /// <summary>Chi tiết một phiếu tiến độ (kèm kế hoạch của đợt để so sánh).</summary>
    [HttpGet("{id}")]
    public async Task<IActionResult> ChiTiet(string id)
    {
        await using var cn = _csdl.TaoKetNoi();
        var dau = await cn.QuerySingleOrDefaultAsync(@"
SELECT p.*, k.TenKVT FROM dbo.PHIEUTIENDO AS p JOIN dbo.KHOAVIENTRUNGTAM AS k ON k.ID_KVT = p.ID_KVT
 WHERE p.ID_PhieuTD = @id;", new { id });
        if (dau == null) throw LoiNghiepVu.KhongTimThay($"Không tìm thấy phiếu tiến độ {id}.");
        var chiTiet = await cn.QueryAsync(@"
SELECT c.ID_DeTai, d.TenDeTai, d.CanBoHD, c.KetQuaTienDo, c.GhiChu, c.PhanTramThucTe,
       kh.PhanTramKeHoach, kh.HanNop, c.KetLuanThamDinh, c.NhanXetThamDinh
  FROM dbo.CT_PHIEUTIENDO AS c
  JOIN dbo.PHIEUTIENDO AS p ON p.ID_PhieuTD = c.ID_PhieuTD
  JOIN dbo.DETAI AS d ON d.ID_DeTai = c.ID_DeTai
  LEFT JOIN dbo.KEHOACHTIENDO AS kh ON kh.ID_DeTai = c.ID_DeTai AND kh.Dot = p.Dot
 WHERE c.ID_PhieuTD = @id ORDER BY c.ID_DeTai;", new { id });
        return Ok(new { Phieu = dau, ChiTiet = chiTiet });
    }

    /// <summary>Đề tài của Khoa/Viện được chọn (idKVT) có thể nộp tiến độ đợt n: đã có kế hoạch đợt n, chưa có dòng tiến độ chờ/đạt của đợt đó.</summary>
    [HttpGet("detai-co-the-nop")]
    [Authorize(Roles = VaiTro.N1)]
    public async Task<IActionResult> DeTaiCoTheNop([FromQuery] string? idKVT, [FromQuery] byte dot)
    {
        if (dot is not (1 or 2)) throw LoiNghiepVu.NhapSai("Đợt tiến độ chỉ được là 1 hoặc 2.");
        await using var cn = _csdl.TaoKetNoi();
        var (idKvt, _) = await ChonKhoaDonVi.KhoaAsync(cn, null, idKVT);
        var ds = await cn.QueryAsync(@"
SELECT d.ID_DeTai, d.TenDeTai, d.CanBoHD, d.ID_NamHoc, kh.Dot, kh.HanNop, kh.PhanTramKeHoach
  FROM dbo.KEHOACHTIENDO AS kh
  JOIN dbo.DETAI AS d ON d.ID_DeTai = kh.ID_DeTai
  JOIN dbo.CT_PHIEUDEXUAT AS cdx ON cdx.ID_DeTai = d.ID_DeTai
  JOIN dbo.PHIEUDEXUAT AS pdx ON pdx.ID_PhieuDX = cdx.ID_PhieuDX
 WHERE kh.Dot = @dot AND pdx.ID_KVT = @idKvt
   AND NOT EXISTS (SELECT 1 FROM dbo.CT_PHIEUTIENDO AS c JOIN dbo.PHIEUTIENDO AS p ON p.ID_PhieuTD = c.ID_PhieuTD
                    WHERE c.ID_DeTai = d.ID_DeTai AND p.Dot = @dot AND c.KetLuanThamDinh IN ('ChoThamDinh', 'Dat'))
 ORDER BY d.ID_DeTai;", new { dot, idKvt });
        return Ok(ds);
    }

    /// <summary>
    /// Lập phiếu tiến độ (01.02.01) — N1 (BP1), chọn Khoa/Viện gửi hồ sơ (ID_KVT, bắt buộc). Đề tài phải thuộc khoa đã chọn, đã có kế hoạch của đợt
    /// (đã cập nhật đăng ký), chưa có dòng tiến độ đang chờ/đạt của cùng đợt; phần trăm 0–100.
    /// </summary>
    [HttpPost]
    [Authorize(Roles = VaiTro.N1)]
    public async Task<IActionResult> LapPhieu([FromBody] YeuCauLapTienDo yc)
    {
        var nd = HttpContext.NguoiDung();

        var kq = await _ghi.ThucHienAsync(nd, MaChucNang.LapPhieuTienDo, HanhDong.Them, "PHIEUTIENDO (mới)",
            async (cn, tx) =>
            {
                var (idKvt, tenKvt) = await ChonKhoaDonVi.KhoaAsync(cn, tx, yc.ID_KVT);
                if (yc.Dot is not (1 or 2)) throw LoiNghiepVu.NhapSai("Đợt tiến độ chỉ được là 1 hoặc 2.");
                var dot = yc.Dot.Value;
                KiemTraNhap.CoDanhSach(yc.DeTai, "đề tài");
                foreach (var d in yc.DeTai!) d.ID_DeTai = DinhDang.Gon(d.ID_DeTai);
                KiemTraNhap.MaDeTaiKhongLap(yc.DeTai.Select(d => d.ID_DeTai), "phiếu tiến độ");

                var dsMa = yc.DeTai.Select(d => d.ID_DeTai!).ToList();
                var (dsDeTai, idNamHoc) = await DeTaiLapPhieu.DocCungNamHocAsync(cn, tx, dsMa);

                ChonKhoaDonVi.DeTaiThuocKhoa(dsDeTai.Select(d => (d.ID_DeTai, d.ID_KVT)), idKvt, tenKvt);

                var coKeHoach = (await cn.QueryAsync<string>(
                    "SELECT ID_DeTai FROM dbo.KEHOACHTIENDO WHERE Dot = @dot AND ID_DeTai IN @dsMa;", new { dot, dsMa }, tx))
                    .ToHashSet(StringComparer.OrdinalIgnoreCase);
                var chuaCoKeHoach = dsMa.Where(m => !coKeHoach.Contains(m)).ToList();
                if (chuaCoKeHoach.Count > 0)
                    throw LoiNghiepVu.NhapSai($"Đề tài chưa có kế hoạch tiến độ đợt {dot} (chưa được cập nhật đăng ký): " +
                                              $"{string.Join(", ", chuaCoKeHoach)}.");

                var daNop = (await cn.QueryAsync<(string ID_DeTai, string ID_PhieuTD)>(@"
SELECT c.ID_DeTai, c.ID_PhieuTD
  FROM dbo.CT_PHIEUTIENDO AS c WITH (UPDLOCK, HOLDLOCK)
  JOIN dbo.PHIEUTIENDO AS p ON p.ID_PhieuTD = c.ID_PhieuTD
 WHERE p.Dot = @dot AND c.ID_DeTai IN @dsMa AND c.KetLuanThamDinh IN ('ChoThamDinh', 'Dat');",
                    new { dot, dsMa }, tx)).ToList();
                if (daNop.Count > 0)
                    throw LoiNghiepVu.XungDot($"Đề tài đã có phiếu tiến độ đợt {dot} đang chờ thẩm định hoặc đã đạt: " +
                        string.Join(", ", daNop.Select(x => $"{x.ID_DeTai} (phiếu {x.ID_PhieuTD})")) + ".");

                var dong = yc.DeTai.Select(d => new
                {
                    d.ID_DeTai,
                    KetQuaTienDo = KiemTraNhap.TuyChon(d.KetQuaTienDo, $"kết quả tiến độ của đề tài {d.ID_DeTai}", 2000),
                    GhiChu = KiemTraNhap.TuyChon(d.GhiChu, $"ghi chú của đề tài {d.ID_DeTai}", 200),
                    PhanTramThucTe = KiemTraNhap.TrongKhoang(d.PhanTramThucTe, $"phần trăm thực tế của đề tài {d.ID_DeTai}", 0, 100)
                }).ToList();

                var maPhieu = await CapMa.MaPhieuTiepAsync(cn, tx, "TD", idNamHoc);
                await cn.ExecuteAsync(@"
INSERT INTO dbo.PHIEUTIENDO (ID_PhieuTD, NgayLap, ID_KVT, ID_NguoiDung, TenNguoiDung, Dot)
VALUES (@maPhieu, @NgayLap, @idKvt, @ID_NguoiDung, @HoTen, @dot);",
                    new { maPhieu, NgayLap = KiemTraNhap.HomNay, idKvt, nd.ID_NguoiDung, nd.HoTen, dot }, tx);
                foreach (var d in dong)
                    await cn.ExecuteAsync(@"
INSERT INTO dbo.CT_PHIEUTIENDO (ID_PhieuTD, ID_DeTai, KetQuaTienDo, GhiChu, PhanTramThucTe, KetLuanThamDinh)
VALUES (@maPhieu, @ID_DeTai, @KetQuaTienDo, @GhiChu, @PhanTramThucTe, 'ChoThamDinh');",
                        new { maPhieu, d.ID_DeTai, d.KetQuaTienDo, d.GhiChu, d.PhanTramThucTe }, tx);

                return new KetQuaGhi<object>(new { ID_PhieuTD = maPhieu, Dot = dot, DeTai = dsMa },
                    $"PHIEUTIENDO {maPhieu}",
                    $"Lập phiếu tiến độ đợt {dot} năm học {idNamHoc} cho {tenKvt}: " +
                    string.Join(", ", dong.Select(d => $"{d.ID_DeTai} {DinhDang.PhanTram(d.PhanTramThucTe)}%")) + ".");
            });
        return Ok(kq);
    }

    /// <summary>
    /// Sửa phiếu tiến độ (01.02.01, hành động Sửa) — N1. Chỉ sửa PhanTramThucTe, KetQuaTienDo, GhiChu của các dòng sẵn có;
    /// giữ nguyên số phiếu, Khoa/Viện, đợt và danh sách đề tài. Chỉ sửa được khi mọi dòng còn ChoThamDinh.
    /// </summary>
    [HttpPut("{id}")]
    [Authorize(Roles = VaiTro.N1)]
    public async Task<IActionResult> SuaPhieu(string id, [FromBody] YeuCauSuaTienDo yc)
    {
        var nd = HttpContext.NguoiDung();

        var kq = await _ghi.ThucHienAsync(nd, MaChucNang.LapPhieuTienDo, HanhDong.Sua, $"PHIEUTIENDO {id}",
            async (cn, tx) =>
            {
                KiemTraNhap.CoDanhSach(yc.DeTai, "đề tài");
                foreach (var d in yc.DeTai!) d.ID_DeTai = DinhDang.Gon(d.ID_DeTai);
                var dsMa = await SuaPhieuChung.KiemTraAsync(cn, tx, CacLoaiPhieu.TienDo, id, yc.DeTai.Select(d => d.ID_DeTai));
                var dot = await cn.ExecuteScalarAsync<byte>("SELECT Dot FROM dbo.PHIEUTIENDO WHERE ID_PhieuTD = @id;", new { id }, tx);

                var dong = yc.DeTai.Select(d => new
                {
                    d.ID_DeTai,
                    KetQuaTienDo = KiemTraNhap.TuyChon(d.KetQuaTienDo, $"kết quả tiến độ của đề tài {d.ID_DeTai}", 2000),
                    GhiChu = KiemTraNhap.TuyChon(d.GhiChu, $"ghi chú của đề tài {d.ID_DeTai}", 200),
                    PhanTramThucTe = KiemTraNhap.TrongKhoang(d.PhanTramThucTe, $"phần trăm thực tế của đề tài {d.ID_DeTai}", 0, 100)
                }).ToList();

                foreach (var d in dong)
                    await cn.ExecuteAsync(@"
UPDATE dbo.CT_PHIEUTIENDO SET KetQuaTienDo = @KetQuaTienDo, GhiChu = @GhiChu, PhanTramThucTe = @PhanTramThucTe
 WHERE ID_PhieuTD = @id AND ID_DeTai = @ID_DeTai AND KetLuanThamDinh = 'ChoThamDinh';",
                        new { id, d.ID_DeTai, d.KetQuaTienDo, d.GhiChu, d.PhanTramThucTe }, tx);

                return new KetQuaGhi<object>(new { ID_PhieuTD = id, Dot = dot, DeTai = dsMa },
                    $"PHIEUTIENDO {id}",
                    $"Sửa phiếu tiến độ {id} đợt {dot}: " +
                    string.Join(", ", dong.Select(d => $"{d.ID_DeTai} {DinhDang.PhanTram(d.PhanTramThucTe)}%")) + ".");
            });
        return Ok(kq);
    }

    /// <summary>Thẩm định phiếu tiến độ (02.02.02) — N2. Chỉ kết luận được dòng đang chờ thẩm định.</summary>
    [HttpPost("{id}/thamdinh")]
    [Authorize(Roles = VaiTro.N2)]
    public async Task<IActionResult> ThamDinh(string id, [FromBody] YeuCauThamDinh yc)
    {
        var nd = HttpContext.NguoiDung();
        await _ghi.ThucHienAsync(nd, MaChucNang.ThamDinhTienDo, HanhDong.Sua, $"PHIEUTIENDO {id}",
            async (cn, tx) =>
            {
                var noiDung = await ThamDinhPhieu.ThucHienAsync(cn, tx, CacLoaiPhieu.TienDo, id, yc);
                return new KetQuaGhi<bool>(true, $"PHIEUTIENDO {id}", $"Thẩm định tiến độ: {noiDung}.");
            });
        return Ok(new { thongBao = $"Đã lưu kết luận thẩm định phiếu tiến độ {id}." });
    }
}


/* =====================================================================
 * MẪU THAM KHẢO CHỈNH NHANH BACKEND (TienDoController.cs)
 * ---------------------------------------------------------------------
 * 1) Validate thêm trường trong LapPhieu / SuaPhieu:
 *    - Bắt buộc nhập nội dung tiến độ: đổi TuyChon(d.KetQuaTienDo, ...) -> BatBuoc(d.KetQuaTienDo, ...)
 *    - Ràng buộc phần trăm:
 *      if (d.PhanTramThucTe < 0 || d.PhanTramThucTe > 100)
 *          throw LoiNghiepVu.NhapSai("Phần trăm thực tế phải nằm trong khoảng 0 đến 100.");
 *
 * 2) Thêm tham số lọc mới ở DanhSach([FromQuery] ...): thêm vào WHERE + object tham số Dapper.
 * ===================================================================== */
