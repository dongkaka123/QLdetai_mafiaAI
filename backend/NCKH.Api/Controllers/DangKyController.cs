using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NCKH.Api.BaoMat;
using NCKH.Api.DuLieu;
using NCKH.Api.MoHinh;
using NCKH.Api.NghiepVu;

namespace NCKH.Api.Controllers;

/// <summary>M2 — Phiếu đăng ký đề tài (MB02): N1 (BP1) lập theo Tiểu đoàn được chọn, N2 (BP2) thẩm định và cập nhật đăng ký.</summary>
[ApiController]
[Route("api/dangky")]
[Authorize(Roles = VaiTro.TatCa)]
public sealed class DangKyController : ControllerBase
{
    private readonly KetNoiCsdl _csdl;
    private readonly DichVuGhi _ghi;

    public DangKyController(KetNoiCsdl csdl, DichVuGhi ghi)
    {
        _csdl = csdl;
        _ghi = ghi;
    }

    /// <summary>Danh sách phiếu đăng ký toàn Học viện, phân trang (trang, kichThuoc); tongHop.SoChoThamDinh tính trên toàn tập lọc.</summary>
    [HttpGet]
    public async Task<IActionResult> DanhSach([FromQuery] string? idNamHoc, [FromQuery] string? tuKhoa, [FromQuery] string? idDonVi,
                                              [FromQuery] string? trangThaiThamDinh,
                                              [FromQuery] int? trang, [FromQuery] int? kichThuoc)
    {
        var pt = PhanTrang.KiemTra(trang, kichThuoc);
        var trangThaiTD = LocPhieu.TrangThai(trangThaiThamDinh);
        await using var cn = _csdl.TaoKetNoi();
        var (ds, tongSo, tongHop) = await PhanTrang.TruyVanAsync(cn, pt, $@"
SELECT p.ID_PhieuDK, p.NgayLap, p.ID_DonVi, dv.TenDonVi, p.ID_NguoiDung, p.TenNguoiDung,
       MIN(d.ID_NamHoc) AS ID_NamHoc,
       COUNT(c.ID_DeTai) AS SoDeTai,
       SUM(CASE WHEN c.KetLuanThamDinh = 'ChoThamDinh' THEN 1 ELSE 0 END) AS SoChoThamDinh,
       SUM(CASE WHEN c.KetLuanThamDinh = 'Dat' THEN 1 ELSE 0 END) AS SoDat,
       SUM(CASE WHEN c.KetLuanThamDinh = 'KhongDat' THEN 1 ELSE 0 END) AS SoKhongDat,
       SUM(CASE WHEN c.KetLuanThamDinh = 'Dat' AND kh.ID_DeTai IS NULL THEN 1 ELSE 0 END) AS SoDatChuaCapNhat
  FROM dbo.PHIEUDANGKY AS p
  JOIN dbo.DONVI AS dv ON dv.ID_DonVi = p.ID_DonVi
  LEFT JOIN dbo.CT_PHIEUDANGKY AS c ON c.ID_PhieuDK = p.ID_PhieuDK
  LEFT JOIN dbo.DETAI AS d ON d.ID_DeTai = c.ID_DeTai
  LEFT JOIN (SELECT DISTINCT ID_DeTai FROM dbo.KEHOACHTIENDO) AS kh ON kh.ID_DeTai = c.ID_DeTai
 WHERE {LocPhieu.DieuKien(CacLoaiPhieu.DangKy, "ID_DonVi")}
 GROUP BY p.ID_PhieuDK, p.NgayLap, p.ID_DonVi, dv.TenDonVi, p.ID_NguoiDung, p.TenNguoiDung
HAVING (@idNamHoc IS NULL OR MIN(d.ID_NamHoc) = @idNamHoc){LocPhieu.DieuKienNhom}",
            "Q.NgayLap DESC, Q.ID_PhieuDK DESC",
            new { idNamHoc, tuKhoa = LocPhieu.TuKhoa(tuKhoa), locDonVi = DinhDang.Gon(idDonVi), trangThaiTD },
            cotTongHop: "ISNULL(SUM(Q.SoChoThamDinh), 0) AS SoChoThamDinh");
        return Ok(PhanTrang.KetQua(ds, tongSo, pt, tongHop));
    }

    /// <summary>Chi tiết một phiếu đăng ký.</summary>
    [HttpGet("{id}")]
    public async Task<IActionResult> ChiTiet(string id)
    {
        await using var cn = _csdl.TaoKetNoi();
        var dau = await cn.QuerySingleOrDefaultAsync(@"
SELECT p.*, dv.TenDonVi FROM dbo.PHIEUDANGKY AS p JOIN dbo.DONVI AS dv ON dv.ID_DonVi = p.ID_DonVi
 WHERE p.ID_PhieuDK = @id;", new { id });
        if (dau == null) throw LoiNghiepVu.KhongTimThay($"Không tìm thấy phiếu đăng ký {id}.");
        var chiTiet = await cn.QueryAsync(@"
SELECT c.ID_DeTai, d.TenDeTai, d.CanBoHD, d.ID_NamHoc, c.HocVien, c.DiemTBNH,
       c.KetLuanThamDinh, c.NhanXetThamDinh,
       CASE WHEN EXISTS (SELECT 1 FROM dbo.KEHOACHTIENDO AS k WHERE k.ID_DeTai = c.ID_DeTai)
            THEN CAST(1 AS BIT) ELSE CAST(0 AS BIT) END AS DaCapNhatKeHoach
  FROM dbo.CT_PHIEUDANGKY AS c JOIN dbo.DETAI AS d ON d.ID_DeTai = c.ID_DeTai
 WHERE c.ID_PhieuDK = @id ORDER BY c.ID_DeTai;", new { id });
        return Ok(new { Phieu = dau, ChiTiet = chiTiet });
    }

    /// <summary>
    /// Đề tài có thể đăng ký: đề xuất đã Đạt (R6) và chưa có dòng đăng ký đang chờ thẩm định hoặc đã đạt.
    /// </summary>
    [HttpGet("detai-co-the-dang-ky")]
    public async Task<IActionResult> DeTaiCoTheDangKy([FromQuery] string? idNamHoc)
    {
        await using var cn = _csdl.TaoKetNoi();
        var ds = await cn.QueryAsync(@"
SELECT d.ID_DeTai, d.TenDeTai, d.CanBoHD, d.BoMon, d.ID_NamHoc, p.ID_KVT, p.TenKVT,
       n.HanDangKy, n.SoThanhVienToiDa, n.DiemToiThieu
  FROM dbo.DETAI AS d
  JOIN dbo.CT_PHIEUDEXUAT AS c ON c.ID_DeTai = d.ID_DeTai AND c.KetLuanThamDinh = 'Dat'
  JOIN dbo.PHIEUDEXUAT AS p ON p.ID_PhieuDX = c.ID_PhieuDX
  JOIN dbo.NAMHOC AS n ON n.ID_NamHoc = d.ID_NamHoc
 WHERE (@idNamHoc IS NULL OR d.ID_NamHoc = @idNamHoc)
   AND NOT EXISTS (SELECT 1 FROM dbo.CT_PHIEUDANGKY AS k
                    WHERE k.ID_DeTai = d.ID_DeTai AND k.KetLuanThamDinh IN ('ChoThamDinh', 'Dat'))
 ORDER BY d.ID_DeTai;", new { idNamHoc });
        return Ok(ds);
    }

    /// <summary>
    /// Lập phiếu đăng ký (01.01.04) — N1 (BP1), chọn Tiểu đoàn gửi hồ sơ (ID_DonVi, bắt buộc, phải tồn tại). Kiểm tra: R1 hạn đăng ký,
    /// R6 đề tài đã duyệt, chặn trùng đăng ký, R3 số học viên, R4 điểm TBNH của học viên chủ trì.
    /// </summary>
    [HttpPost]
    [Authorize(Roles = VaiTro.N1)]
    public async Task<IActionResult> LapPhieu([FromBody] YeuCauLapDangKy yc)
    {
        var nd = HttpContext.NguoiDung();

        var kq = await _ghi.ThucHienAsync(nd, MaChucNang.LapPhieuDangKy, HanhDong.Them, "PHIEUDANGKY (mới)",
            async (cn, tx) =>
            {
                var (idDonVi, tenDonVi) = await ChonKhoaDonVi.DonViAsync(cn, tx, yc.ID_DonVi);
                KiemTraNhap.CoDanhSach(yc.DeTai, "đề tài đăng ký");
                foreach (var d in yc.DeTai!) d.ID_DeTai = DinhDang.Gon(d.ID_DeTai);
                KiemTraNhap.MaDeTaiKhongLap(yc.DeTai.Select(d => d.ID_DeTai), "phiếu đăng ký");

                var dsMa = yc.DeTai.Select(d => d.ID_DeTai!).ToList();
                var (dsDeTai, idNamHoc) = await DeTaiLapPhieu.DocCungNamHocAsync(cn, tx, dsMa);
                var nam = await NamHoc.DocAsync(cn, tx, idNamHoc);

                // R1 — thời hạn đăng ký
                if (KiemTraNhap.HomNay > nam.HanDangKy)
                    throw LoiNghiepVu.NhapSai($"R1: Đã quá hạn đăng ký đề tài của năm học {nam.ID_NamHoc} " +
                                              $"(hạn {DinhDang.Ngay(nam.HanDangKy)}).");

                // R6 — chỉ đăng ký đề tài đã được duyệt ở bước đề xuất
                var chuaDuyet = dsDeTai.Where(d => d.KetLuanDeXuat != "Dat").Select(d => d.ID_DeTai).ToList();
                if (chuaDuyet.Count > 0)
                    throw LoiNghiepVu.NhapSai($"R6: Đề tài chưa được duyệt ở bước đề xuất, không được đăng ký: {string.Join(", ", chuaDuyet)}.");

                // Chặn trùng: đề tài đã có đăng ký đang chờ thẩm định hoặc đã đạt
                var daDangKy = (await cn.QueryAsync<(string ID_DeTai, string ID_PhieuDK)>(@"
SELECT ID_DeTai, ID_PhieuDK FROM dbo.CT_PHIEUDANGKY WITH (UPDLOCK, HOLDLOCK)
 WHERE ID_DeTai IN @dsMa AND KetLuanThamDinh IN ('ChoThamDinh', 'Dat');", new { dsMa }, tx)).ToList();
                if (daDangKy.Count > 0)
                    throw LoiNghiepVu.XungDot("Đề tài đã có đăng ký đang chờ thẩm định hoặc đã đạt: " +
                        string.Join(", ", daDangKy.Select(x => $"{x.ID_DeTai} (phiếu {x.ID_PhieuDK})")) + ".");

                var dong = yc.DeTai.Select(d =>
                {
                    var hv = HocVienDangKy.Tach(d.HocVien, d.ID_DeTai!, nam.SoThanhVienToiDa);       // R3
                    var diem = KiemTraNhap.TrongKhoang(d.DiemTBNH, $"điểm TBNH của học viên chủ trì đề tài {d.ID_DeTai}", 0, 10);
                    if (diem < nam.DiemToiThieu)                                                     // R4
                        throw LoiNghiepVu.NhapSai($"R4: Điểm TBNH {DinhDang.Diem(diem)} của học viên chủ trì đề tài {d.ID_DeTai} " +
                                                  $"thấp hơn mức tối thiểu {DinhDang.Diem(nam.DiemToiThieu)} của năm học {nam.ID_NamHoc}.");
                    return new { d.ID_DeTai, HocVien = HocVienDangKy.Ghep(hv), DiemTBNH = diem };
                }).ToList();

                var maPhieu = await CapMa.MaPhieuTiepAsync(cn, tx, "DK", nam.ID_NamHoc);
                await cn.ExecuteAsync(@"
INSERT INTO dbo.PHIEUDANGKY (ID_PhieuDK, NgayLap, ID_DonVi, ID_NguoiDung, TenNguoiDung)
VALUES (@maPhieu, @NgayLap, @idDonVi, @ID_NguoiDung, @HoTen);",
                    new { maPhieu, NgayLap = KiemTraNhap.HomNay, idDonVi, nd.ID_NguoiDung, nd.HoTen }, tx);
                foreach (var d in dong)
                    await cn.ExecuteAsync(@"
INSERT INTO dbo.CT_PHIEUDANGKY (ID_PhieuDK, ID_DeTai, ID_DonVi, HocVien, DiemTBNH, KetLuanThamDinh)
VALUES (@maPhieu, @ID_DeTai, @idDonVi, @HocVien, @DiemTBNH, 'ChoThamDinh');",
                        new { maPhieu, d.ID_DeTai, idDonVi, d.HocVien, d.DiemTBNH }, tx);

                return new KetQuaGhi<object>(new { ID_PhieuDK = maPhieu, DeTai = dsMa },
                    $"PHIEUDANGKY {maPhieu}",
                    $"Lập phiếu đăng ký năm học {nam.ID_NamHoc} cho {tenDonVi}, {dsMa.Count} đề tài: {string.Join(", ", dsMa)}.");
            });
        return Ok(kq);
    }

    /// <summary>
    /// Sửa phiếu đăng ký (01.01.04, hành động Sửa) — N1. Chỉ sửa HocVien, DiemTBNH của các dòng sẵn có; giữ nguyên số phiếu,
    /// Tiểu đoàn và danh sách đề tài. Chỉ sửa được khi mọi dòng còn ChoThamDinh. Kiểm tra lại: R1 hạn đăng ký, R3, R4.
    /// </summary>
    [HttpPut("{id}")]
    [Authorize(Roles = VaiTro.N1)]
    public async Task<IActionResult> SuaPhieu(string id, [FromBody] YeuCauSuaDangKy yc)
    {
        var nd = HttpContext.NguoiDung();

        var kq = await _ghi.ThucHienAsync(nd, MaChucNang.LapPhieuDangKy, HanhDong.Sua, $"PHIEUDANGKY {id}",
            async (cn, tx) =>
            {
                KiemTraNhap.CoDanhSach(yc.DeTai, "đề tài đăng ký");
                foreach (var d in yc.DeTai!) d.ID_DeTai = DinhDang.Gon(d.ID_DeTai);
                var dsMa = await SuaPhieuChung.KiemTraAsync(cn, tx, CacLoaiPhieu.DangKy, id, yc.DeTai.Select(d => d.ID_DeTai));
                var (_, idNamHoc) = await DeTaiLapPhieu.DocCungNamHocAsync(cn, tx, dsMa);
                var nam = await NamHoc.DocAsync(cn, tx, idNamHoc);

                // R1 — thời hạn đăng ký
                if (KiemTraNhap.HomNay > nam.HanDangKy)
                    throw LoiNghiepVu.NhapSai($"R1: Đã quá hạn đăng ký đề tài của năm học {nam.ID_NamHoc} " +
                                              $"(hạn {DinhDang.Ngay(nam.HanDangKy)}), không được sửa phiếu đăng ký.");

                var dong = yc.DeTai.Select(d =>
                {
                    var hv = HocVienDangKy.Tach(d.HocVien, d.ID_DeTai!, nam.SoThanhVienToiDa);       // R3
                    var diem = KiemTraNhap.TrongKhoang(d.DiemTBNH, $"điểm TBNH của học viên chủ trì đề tài {d.ID_DeTai}", 0, 10);
                    if (diem < nam.DiemToiThieu)                                                     // R4
                        throw LoiNghiepVu.NhapSai($"R4: Điểm TBNH {DinhDang.Diem(diem)} của học viên chủ trì đề tài {d.ID_DeTai} " +
                                                  $"thấp hơn mức tối thiểu {DinhDang.Diem(nam.DiemToiThieu)} của năm học {nam.ID_NamHoc}.");
                    return new { d.ID_DeTai, HocVien = HocVienDangKy.Ghep(hv), DiemTBNH = diem };
                }).ToList();

                foreach (var d in dong)
                    await cn.ExecuteAsync(@"
UPDATE dbo.CT_PHIEUDANGKY SET HocVien = @HocVien, DiemTBNH = @DiemTBNH
 WHERE ID_PhieuDK = @id AND ID_DeTai = @ID_DeTai AND KetLuanThamDinh = 'ChoThamDinh';",
                        new { id, d.ID_DeTai, d.HocVien, d.DiemTBNH }, tx);

                return new KetQuaGhi<object>(new { ID_PhieuDK = id, DeTai = dsMa },
                    $"PHIEUDANGKY {id}",
                    $"Sửa phiếu đăng ký {id} năm học {nam.ID_NamHoc}: " +
                    string.Join(", ", dong.Select(d => $"{d.ID_DeTai} điểm {DinhDang.Diem(d.DiemTBNH)}")) + ".");
            });
        return Ok(kq);
    }

    /// <summary>Thẩm định phiếu đăng ký (02.01.05) — N2. Chỉ kết luận được dòng đang chờ thẩm định.</summary>
    [HttpPost("{id}/thamdinh")]
    [Authorize(Roles = VaiTro.N2)]
    public async Task<IActionResult> ThamDinh(string id, [FromBody] YeuCauThamDinh yc)
    {
        var nd = HttpContext.NguoiDung();
        await _ghi.ThucHienAsync(nd, MaChucNang.ThamDinhDangKy, HanhDong.Sua, $"PHIEUDANGKY {id}",
            async (cn, tx) =>
            {
                var noiDung = await ThamDinhPhieu.ThucHienAsync(cn, tx, CacLoaiPhieu.DangKy, id, yc);
                return new KetQuaGhi<bool>(true, $"PHIEUDANGKY {id}", $"Thẩm định đăng ký: {noiDung}.");
            });
        return Ok(new { thongBao = $"Đã lưu kết luận thẩm định phiếu đăng ký {id}." });
    }

    /// <summary>
    /// Cập nhật đăng ký (02.01.06) — N2. Mỗi đề tài Đạt trong phiếu mà chưa có kế hoạch tiến độ được
    /// sinh 2 dòng KEHOACHTIENDO (đợt 1, đợt 2) theo tham số của năm học.
    /// </summary>
    [HttpPost("{id}/capnhat")]
    [Authorize(Roles = VaiTro.N2)]
    public async Task<IActionResult> CapNhat(string id)
    {
        var nd = HttpContext.NguoiDung();
        var kq = await _ghi.ThucHienAsync(nd, MaChucNang.CapNhatDangKy, HanhDong.Them, $"PHIEUDANGKY {id}",
            async (cn, tx) =>
            {
                var coPhieu = await cn.ExecuteScalarAsync<int>(
                    "SELECT COUNT(*) FROM dbo.PHIEUDANGKY WHERE ID_PhieuDK = @id;", new { id }, tx);
                if (coPhieu == 0) throw LoiNghiepVu.KhongTimThay($"Không tìm thấy phiếu đăng ký {id}.");

                var dsCanCapNhat = (await cn.QueryAsync<string>(@"
SELECT c.ID_DeTai FROM dbo.CT_PHIEUDANGKY AS c
 WHERE c.ID_PhieuDK = @id AND c.KetLuanThamDinh = 'Dat'
   AND NOT EXISTS (SELECT 1 FROM dbo.KEHOACHTIENDO AS k WITH (UPDLOCK, HOLDLOCK) WHERE k.ID_DeTai = c.ID_DeTai)
 ORDER BY c.ID_DeTai;", new { id }, tx)).ToList();
                if (dsCanCapNhat.Count == 0)
                    throw LoiNghiepVu.XungDot($"Phiếu đăng ký {id} không có đề tài Đạt nào cần cập nhật kế hoạch tiến độ.");

                var soDong = await cn.ExecuteAsync(@"
INSERT INTO dbo.KEHOACHTIENDO (ID_DeTai, Dot, HanNop, PhanTramKeHoach)
SELECT d.ID_DeTai, v.Dot,
       CASE v.Dot WHEN 1 THEN n.HanTienDoDot1 ELSE n.HanTienDoDot2 END,
       CASE v.Dot WHEN 1 THEN n.KeHoachDot1   ELSE n.KeHoachDot2   END
  FROM dbo.DETAI AS d
  JOIN dbo.NAMHOC AS n ON n.ID_NamHoc = d.ID_NamHoc
 CROSS JOIN (VALUES (CAST(1 AS TINYINT)), (CAST(2 AS TINYINT))) AS v(Dot)
 WHERE d.ID_DeTai IN @dsCanCapNhat;", new { dsCanCapNhat }, tx);

                return new KetQuaGhi<object>(new { DeTai = dsCanCapNhat, SoDongKeHoach = soDong },
                    $"PHIEUDANGKY {id}",
                    $"Cập nhật đăng ký: sinh {soDong} dòng KEHOACHTIENDO cho {string.Join(", ", dsCanCapNhat)}.");
            });
        return Ok(kq);
    }
}


/* =====================================================================
 * MẪU THAM KHẢO CHỈNH NHANH BACKEND (DangKyController.cs)
 * ---------------------------------------------------------------------
 * 1) Validate thêm cho điểm hoặc danh sách học viên trong LapPhieu / SuaPhieu:
 *    if (diem < nam.DiemToiThieu)
 *        throw LoiNghiepVu.NhapSai($"Điểm TBNH phải đạt tối thiểu {DinhDang.Diem(nam.DiemToiThieu)}.");
 *    if (dsHocVien.Count < 1)
 *        throw LoiNghiepVu.NhapSai("Phải có ít nhất 1 học viên thực hiện.");
 *
 * 2) Thêm tham số lọc mới ở DanhSach([FromQuery] string? locMoi):
 *    - Thêm điều kiện AND (@locMoi IS NULL OR ...) trong câu SQL của DanhSach.
 * ===================================================================== */
