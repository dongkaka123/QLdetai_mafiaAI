using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NCKH.Api.BaoMat;
using NCKH.Api.DuLieu;
using NCKH.Api.MoHinh;
using NCKH.Api.NghiepVu;

namespace NCKH.Api.Controllers;

/// <summary>M4 — Phiếu kết quả nghiệm thu (MB04): N1 (BP1) lập cho Khoa/Viện được chọn, N2 (BP2) thẩm định. Xếp loại theo R9.</summary>
[ApiController]
[Route("api/nghiemthu")]
[Authorize(Roles = VaiTro.TatCa)]
public sealed class NghiemThuController : ControllerBase
{
    private readonly KetNoiCsdl _csdl;
    private readonly DichVuGhi _ghi;

    public NghiemThuController(KetNoiCsdl csdl, DichVuGhi ghi)
    {
        _csdl = csdl;
        _ghi = ghi;
    }

    /// <summary>Danh sách phiếu nghiệm thu toàn Học viện, phân trang (trang, kichThuoc); tongHop.SoChoThamDinh tính trên toàn tập lọc.</summary>
    [HttpGet]
    public async Task<IActionResult> DanhSach([FromQuery] string? idNamHoc, [FromQuery] string? tuKhoa, [FromQuery] string? idKVT,
                                              [FromQuery] string? trangThaiThamDinh,
                                              [FromQuery] int? trang, [FromQuery] int? kichThuoc)
    {
        var pt = PhanTrang.KiemTra(trang, kichThuoc);
        var trangThaiTD = LocPhieu.TrangThai(trangThaiThamDinh);
        await using var cn = _csdl.TaoKetNoi();
        var (ds, tongSo, tongHop) = await PhanTrang.TruyVanAsync(cn, pt, $@"
SELECT p.ID_PhieuNT, p.NgayLap, p.ID_KVT, k.TenKVT, p.ID_NguoiDung, p.TenNguoiDung,
       MIN(d.ID_NamHoc) AS ID_NamHoc,
       COUNT(c.ID_DeTai) AS SoDeTai,
       SUM(CASE WHEN c.KetLuanThamDinh = 'ChoThamDinh' THEN 1 ELSE 0 END) AS SoChoThamDinh,
       SUM(CASE WHEN c.KetLuanThamDinh = 'Dat' THEN 1 ELSE 0 END) AS SoDat,
       SUM(CASE WHEN c.KetLuanThamDinh = 'KhongDat' THEN 1 ELSE 0 END) AS SoKhongDat
  FROM dbo.PHIEUNGHIEMTHU AS p
  JOIN dbo.KHOAVIENTRUNGTAM AS k ON k.ID_KVT = p.ID_KVT
  LEFT JOIN dbo.CT_PHIEUNGHIEMTHU AS c ON c.ID_PhieuNT = p.ID_PhieuNT
  LEFT JOIN dbo.DETAI AS d ON d.ID_DeTai = c.ID_DeTai
 WHERE {LocPhieu.DieuKien(CacLoaiPhieu.NghiemThu, "ID_KVT")}
 GROUP BY p.ID_PhieuNT, p.NgayLap, p.ID_KVT, k.TenKVT, p.ID_NguoiDung, p.TenNguoiDung
HAVING (@idNamHoc IS NULL OR MIN(d.ID_NamHoc) = @idNamHoc){LocPhieu.DieuKienNhom}",
            "Q.NgayLap DESC, Q.ID_PhieuNT DESC",
            new { idNamHoc, tuKhoa = LocPhieu.TuKhoa(tuKhoa), locDonVi = DinhDang.Gon(idKVT), trangThaiTD },
            cotTongHop: "ISNULL(SUM(Q.SoChoThamDinh), 0) AS SoChoThamDinh");
        return Ok(PhanTrang.KetQua(ds, tongSo, pt, tongHop));
    }

    /// <summary>Chi tiết một phiếu nghiệm thu, kèm xếp loại R9.</summary>
    [HttpGet("{id}")]
    public async Task<IActionResult> ChiTiet(string id)
    {
        await using var cn = _csdl.TaoKetNoi();
        var dau = await cn.QuerySingleOrDefaultAsync(@"
SELECT p.*, k.TenKVT FROM dbo.PHIEUNGHIEMTHU AS p JOIN dbo.KHOAVIENTRUNGTAM AS k ON k.ID_KVT = p.ID_KVT
 WHERE p.ID_PhieuNT = @id;", new { id });
        if (dau == null) throw LoiNghiepVu.KhongTimThay($"Không tìm thấy phiếu nghiệm thu {id}.");
        var chiTiet = (await cn.QueryAsync<DongNghiemThuDoc>(@"
SELECT c.ID_DeTai, d.TenDeTai, d.CanBoHD, c.KetQuaNghiemThu, c.GhiChu, c.DiemTrungBinh,
       c.KetLuanThamDinh, c.NhanXetThamDinh
  FROM dbo.CT_PHIEUNGHIEMTHU AS c JOIN dbo.DETAI AS d ON d.ID_DeTai = c.ID_DeTai
 WHERE c.ID_PhieuNT = @id ORDER BY c.ID_DeTai;", new { id })).ToList();
        chiTiet.ForEach(c => c.XepLoai = DinhDang.XepLoai(c.DiemTrungBinh));
        return Ok(new { Phieu = dau, ChiTiet = chiTiet });
    }

    public sealed class DongNghiemThuDoc
    {
        public string ID_DeTai { get; set; } = "";
        public string TenDeTai { get; set; } = "";
        public string CanBoHD { get; set; } = "";
        public string? KetQuaNghiemThu { get; set; }
        public string? GhiChu { get; set; }
        public decimal? DiemTrungBinh { get; set; }
        public string? XepLoai { get; set; }
        public string KetLuanThamDinh { get; set; } = "";
        public string? NhanXetThamDinh { get; set; }
    }

    /// <summary>Đề tài của Khoa/Viện được chọn (idKVT) có thể nộp nghiệm thu: tiến độ đợt 1 và đợt 2 đều Đạt, chưa có dòng nghiệm thu chờ/đạt.</summary>
    [HttpGet("detai-co-the-nop")]
    [Authorize(Roles = VaiTro.N1)]
    public async Task<IActionResult> DeTaiCoTheNop([FromQuery] string? idKVT)
    {
        await using var cn = _csdl.TaoKetNoi();
        var (idKvt, _) = await ChonKhoaDonVi.KhoaAsync(cn, null, idKVT);
        var ds = await cn.QueryAsync(@"
SELECT d.ID_DeTai, d.TenDeTai, d.CanBoHD, d.ID_NamHoc, n.HanNghiemThu
  FROM dbo.DETAI AS d
  JOIN dbo.NAMHOC AS n ON n.ID_NamHoc = d.ID_NamHoc
  JOIN dbo.CT_PHIEUDEXUAT AS cdx ON cdx.ID_DeTai = d.ID_DeTai
  JOIN dbo.PHIEUDEXUAT AS pdx ON pdx.ID_PhieuDX = cdx.ID_PhieuDX
 WHERE pdx.ID_KVT = @idKvt
   AND (SELECT COUNT(DISTINCT p.Dot) FROM dbo.CT_PHIEUTIENDO AS c JOIN dbo.PHIEUTIENDO AS p ON p.ID_PhieuTD = c.ID_PhieuTD
         WHERE c.ID_DeTai = d.ID_DeTai AND c.KetLuanThamDinh = 'Dat') = 2
   AND NOT EXISTS (SELECT 1 FROM dbo.CT_PHIEUNGHIEMTHU AS x
                    WHERE x.ID_DeTai = d.ID_DeTai AND x.KetLuanThamDinh IN ('ChoThamDinh', 'Dat'))
 ORDER BY d.ID_DeTai;", new { idKvt });
        return Ok(ds);
    }

    /// <summary>
    /// Lập phiếu nghiệm thu (01.03.01) — N1 (BP1), chọn Khoa/Viện gửi hồ sơ (ID_KVT, bắt buộc). Đề tài phải thuộc khoa đã chọn, đủ 2 đợt tiến độ Đạt,
    /// chưa có dòng nghiệm thu chờ/đạt; điểm trung bình bắt buộc, 0–10.
    /// </summary>
    [HttpPost]
    [Authorize(Roles = VaiTro.N1)]
    public async Task<IActionResult> LapPhieu([FromBody] YeuCauLapNghiemThu yc)
    {
        var nd = HttpContext.NguoiDung();

        var kq = await _ghi.ThucHienAsync(nd, MaChucNang.LapPhieuNghiemThu, HanhDong.Them, "PHIEUNGHIEMTHU (mới)",
            async (cn, tx) =>
            {
                var (idKvt, tenKvt) = await ChonKhoaDonVi.KhoaAsync(cn, tx, yc.ID_KVT);
                KiemTraNhap.CoDanhSach(yc.DeTai, "đề tài");
                foreach (var d in yc.DeTai!) d.ID_DeTai = DinhDang.Gon(d.ID_DeTai);
                KiemTraNhap.MaDeTaiKhongLap(yc.DeTai.Select(d => d.ID_DeTai), "phiếu nghiệm thu");

                var dsMa = yc.DeTai.Select(d => d.ID_DeTai!).ToList();
                var (dsDeTai, idNamHoc) = await DeTaiLapPhieu.DocCungNamHocAsync(cn, tx, dsMa);

                ChonKhoaDonVi.DeTaiThuocKhoa(dsDeTai.Select(d => (d.ID_DeTai, d.ID_KVT)), idKvt, tenKvt);

                // Đủ 2 đợt tiến độ đạt
                var dotDat = (await cn.QueryAsync<(string ID_DeTai, byte Dot)>(@"
SELECT DISTINCT c.ID_DeTai, p.Dot
  FROM dbo.CT_PHIEUTIENDO AS c JOIN dbo.PHIEUTIENDO AS p ON p.ID_PhieuTD = c.ID_PhieuTD
 WHERE c.ID_DeTai IN @dsMa AND c.KetLuanThamDinh = 'Dat';", new { dsMa }, tx)).ToList();
                var thieuDot = dsMa.Select(m =>
                    {
                        var co = dotDat.Where(x => string.Equals(x.ID_DeTai, m, StringComparison.OrdinalIgnoreCase))
                                       .Select(x => x.Dot).ToHashSet();
                        var thieu = new[] { (byte)1, (byte)2 }.Where(dot => !co.Contains(dot)).ToList();
                        return (Ma: m, Thieu: thieu);
                    })
                    .Where(x => x.Thieu.Count > 0).ToList();
                if (thieuDot.Count > 0)
                    throw LoiNghiepVu.NhapSai("Đề tài chưa đủ 2 đợt tiến độ đạt, chưa được nghiệm thu: " +
                        string.Join("; ", thieuDot.Select(x => $"{x.Ma} (thiếu đợt {string.Join(", ", x.Thieu)})")) + ".");

                var daNop = (await cn.QueryAsync<(string ID_DeTai, string ID_PhieuNT)>(@"
SELECT ID_DeTai, ID_PhieuNT FROM dbo.CT_PHIEUNGHIEMTHU WITH (UPDLOCK, HOLDLOCK)
 WHERE ID_DeTai IN @dsMa AND KetLuanThamDinh IN ('ChoThamDinh', 'Dat');", new { dsMa }, tx)).ToList();
                if (daNop.Count > 0)
                    throw LoiNghiepVu.XungDot("Đề tài đã có phiếu nghiệm thu đang chờ thẩm định hoặc đã đạt: " +
                        string.Join(", ", daNop.Select(x => $"{x.ID_DeTai} (phiếu {x.ID_PhieuNT})")) + ".");

                var dong = yc.DeTai.Select(d => new
                {
                    d.ID_DeTai,
                    KetQuaNghiemThu = KiemTraNhap.TuyChon(d.KetQuaNghiemThu, $"kết quả nghiệm thu của đề tài {d.ID_DeTai}", 2000),
                    GhiChu = KiemTraNhap.TuyChon(d.GhiChu, $"ghi chú của đề tài {d.ID_DeTai}", 200),
                    DiemTrungBinh = KiemTraNhap.TrongKhoang(d.DiemTrungBinh, $"điểm trung bình nghiệm thu của đề tài {d.ID_DeTai}", 0, 10)
                }).ToList();

                var maPhieu = await CapMa.MaPhieuTiepAsync(cn, tx, "NT", idNamHoc);
                await cn.ExecuteAsync(@"
INSERT INTO dbo.PHIEUNGHIEMTHU (ID_PhieuNT, NgayLap, ID_KVT, ID_NguoiDung, TenNguoiDung)
VALUES (@maPhieu, @NgayLap, @idKvt, @ID_NguoiDung, @HoTen);",
                    new { maPhieu, NgayLap = KiemTraNhap.HomNay, idKvt, nd.ID_NguoiDung, nd.HoTen }, tx);
                foreach (var d in dong)
                    await cn.ExecuteAsync(@"
INSERT INTO dbo.CT_PHIEUNGHIEMTHU (ID_PhieuNT, ID_DeTai, KetQuaNghiemThu, GhiChu, DiemTrungBinh, KetLuanThamDinh)
VALUES (@maPhieu, @ID_DeTai, @KetQuaNghiemThu, @GhiChu, @DiemTrungBinh, 'ChoThamDinh');",
                        new { maPhieu, d.ID_DeTai, d.KetQuaNghiemThu, d.GhiChu, d.DiemTrungBinh }, tx);

                return new KetQuaGhi<object>(new
                    {
                        ID_PhieuNT = maPhieu,
                        DeTai = dong.Select(d => new { d.ID_DeTai, d.DiemTrungBinh, XepLoai = DinhDang.XepLoai(d.DiemTrungBinh) })
                    },
                    $"PHIEUNGHIEMTHU {maPhieu}",
                    $"Lập phiếu nghiệm thu năm học {idNamHoc} cho {tenKvt}: " +
                    string.Join(", ", dong.Select(d => $"{d.ID_DeTai} {DinhDang.Diem(d.DiemTrungBinh)}")) + ".");
            });
        return Ok(kq);
    }

    /// <summary>
    /// Sửa phiếu nghiệm thu (01.03.01, hành động Sửa) — N1. Chỉ sửa DiemTrungBinh, KetQuaNghiemThu, GhiChu của các dòng sẵn có;
    /// giữ nguyên số phiếu, Khoa/Viện và danh sách đề tài. Chỉ sửa được khi mọi dòng còn ChoThamDinh. Xếp loại (R9) tính lại theo điểm mới.
    /// </summary>
    [HttpPut("{id}")]
    [Authorize(Roles = VaiTro.N1)]
    public async Task<IActionResult> SuaPhieu(string id, [FromBody] YeuCauSuaNghiemThu yc)
    {
        var nd = HttpContext.NguoiDung();

        var kq = await _ghi.ThucHienAsync(nd, MaChucNang.LapPhieuNghiemThu, HanhDong.Sua, $"PHIEUNGHIEMTHU {id}",
            async (cn, tx) =>
            {
                KiemTraNhap.CoDanhSach(yc.DeTai, "đề tài");
                foreach (var d in yc.DeTai!) d.ID_DeTai = DinhDang.Gon(d.ID_DeTai);
                var dsMa = await SuaPhieuChung.KiemTraAsync(cn, tx, CacLoaiPhieu.NghiemThu, id, yc.DeTai.Select(d => d.ID_DeTai));

                var dong = yc.DeTai.Select(d => new
                {
                    d.ID_DeTai,
                    KetQuaNghiemThu = KiemTraNhap.TuyChon(d.KetQuaNghiemThu, $"kết quả nghiệm thu của đề tài {d.ID_DeTai}", 2000),
                    GhiChu = KiemTraNhap.TuyChon(d.GhiChu, $"ghi chú của đề tài {d.ID_DeTai}", 200),
                    DiemTrungBinh = KiemTraNhap.TrongKhoang(d.DiemTrungBinh, $"điểm trung bình nghiệm thu của đề tài {d.ID_DeTai}", 0, 10)
                }).ToList();

                foreach (var d in dong)
                    await cn.ExecuteAsync(@"
UPDATE dbo.CT_PHIEUNGHIEMTHU SET KetQuaNghiemThu = @KetQuaNghiemThu, GhiChu = @GhiChu, DiemTrungBinh = @DiemTrungBinh
 WHERE ID_PhieuNT = @id AND ID_DeTai = @ID_DeTai AND KetLuanThamDinh = 'ChoThamDinh';",
                        new { id, d.ID_DeTai, d.KetQuaNghiemThu, d.GhiChu, d.DiemTrungBinh }, tx);

                return new KetQuaGhi<object>(new
                    {
                        ID_PhieuNT = id,
                        DeTai = dong.Select(d => new { d.ID_DeTai, d.DiemTrungBinh, XepLoai = DinhDang.XepLoai(d.DiemTrungBinh) })
                    },
                    $"PHIEUNGHIEMTHU {id}",
                    $"Sửa phiếu nghiệm thu {id}: " +
                    string.Join(", ", dong.Select(d => $"{d.ID_DeTai} {DinhDang.Diem(d.DiemTrungBinh)}")) + ".");
            });
        return Ok(kq);
    }

    /// <summary>
    /// Thẩm định phiếu nghiệm thu (02.03.02) — N2. Chỉ kết luận được dòng đang chờ thẩm định.
    /// R9: không được kết luận Đạt khi điểm trung bình dưới 5 (xếp loại Không đạt).
    /// </summary>
    [HttpPost("{id}/thamdinh")]
    [Authorize(Roles = VaiTro.N2)]
    public async Task<IActionResult> ThamDinh(string id, [FromBody] YeuCauThamDinh yc)
    {
        var nd = HttpContext.NguoiDung();
        await _ghi.ThucHienAsync(nd, MaChucNang.ThamDinhNghiemThu, HanhDong.Sua, $"PHIEUNGHIEMTHU {id}",
            async (cn, tx) =>
            {
                var dsDat = (yc.KetQua ?? new())
                    .Where(d => d.KetLuanThamDinh == "Dat" && DinhDang.Gon(d.ID_DeTai) != null)
                    .Select(d => DinhDang.Gon(d.ID_DeTai)!).ToList();
                if (dsDat.Count > 0)
                {
                    var diemThap = (await cn.QueryAsync<(string ID_DeTai, decimal DiemTrungBinh)>(@"
SELECT ID_DeTai, DiemTrungBinh FROM dbo.CT_PHIEUNGHIEMTHU
 WHERE ID_PhieuNT = @id AND ID_DeTai IN @dsDat AND DiemTrungBinh < 5;", new { id, dsDat }, tx)).ToList();
                    if (diemThap.Count > 0)
                        throw LoiNghiepVu.NhapSai("R9: Không được kết luận Đạt cho đề tài có điểm trung bình dưới 5,00 (xếp loại Không đạt): " +
                            string.Join(", ", diemThap.Select(x => $"{x.ID_DeTai} ({DinhDang.Diem(x.DiemTrungBinh)})")) + ".");
                }

                var noiDung = await ThamDinhPhieu.ThucHienAsync(cn, tx, CacLoaiPhieu.NghiemThu, id, yc);
                return new KetQuaGhi<bool>(true, $"PHIEUNGHIEMTHU {id}", $"Thẩm định nghiệm thu: {noiDung}.");
            });
        return Ok(new { thongBao = $"Đã lưu kết luận thẩm định phiếu nghiệm thu {id}." });
    }
}


/* =====================================================================
 * MẪU THAM KHẢO CHỈNH NHANH BACKEND (NghiemThuController.cs)
 * ---------------------------------------------------------------------
 * 1) Validate thêm trường trong LapPhieu / SuaPhieu:
 *    - Bắt buộc nhập kết quả nghiệm thu: đổi TuyChon(d.KetQuaNghiemThu, ...) -> BatBuoc(...)
 *    - Chặn điểm ngoài miền hoặc đổi ngưỡng điểm đạt:
 *      if (d.DiemTrungBinh < 0 || d.DiemTrungBinh > 10)
 *          throw LoiNghiepVu.NhapSai("Điểm trung bình phải nằm trong khoảng 0 đến 10.");
 *
 * 2) Thêm tham số lọc mới ở DanhSach([FromQuery] ...): thêm vào WHERE + object tham số Dapper.
 * ===================================================================== */
