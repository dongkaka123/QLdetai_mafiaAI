using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NCKH.Api.BaoMat;
using NCKH.Api.DuLieu;
using NCKH.Api.MoHinh;
using NCKH.Api.NghiepVu;

namespace NCKH.Api.Controllers;

/// <summary>M1 — Phiếu đề xuất đề tài (MB01): N1 (BP1) lập theo Khoa/Viện được chọn, N2 (BP2) thẩm định.</summary>
[ApiController]
[Route("api/dexuat")]
[Authorize(Roles = VaiTro.TatCa)]
public sealed class DeXuatController : ControllerBase
{
    private readonly KetNoiCsdl _csdl;
    private readonly DichVuGhi _ghi;

    public DeXuatController(KetNoiCsdl csdl, DichVuGhi ghi)
    {
        _csdl = csdl;
        _ghi = ghi;
    }

    /// <summary>
    /// Danh sách phiếu đề xuất toàn Học viện, phân trang (trang, kichThuoc). Lọc: năm học, tuKhoa (số phiếu, mã/tên đề tài),
    /// idKVT (Khoa/Viện), trangThaiThamDinh (ChoThamDinh | DaXong). tongHop.SoChoThamDinh: số đề tài chờ thẩm định trên toàn tập lọc.
    /// </summary>
    [HttpGet]
    public async Task<IActionResult> DanhSach([FromQuery] string? idNamHoc, [FromQuery] string? tuKhoa, [FromQuery] string? idKVT,
                                              [FromQuery] string? trangThaiThamDinh,
                                              [FromQuery] int? trang, [FromQuery] int? kichThuoc)
    {
        var pt = PhanTrang.KiemTra(trang, kichThuoc);
        var trangThaiTD = LocPhieu.TrangThai(trangThaiThamDinh);
        await using var cn = _csdl.TaoKetNoi();
        var (ds, tongSo, tongHop) = await PhanTrang.TruyVanAsync(cn, pt, $@"
SELECT p.ID_PhieuDX, p.NgayLap, p.ID_KVT, p.TenKVT, p.ID_NguoiDung, p.TenNguoiDung,
       MIN(d.ID_NamHoc) AS ID_NamHoc,
       COUNT(c.ID_DeTai) AS SoDeTai,
       SUM(CASE WHEN c.KetLuanThamDinh = 'ChoThamDinh' THEN 1 ELSE 0 END) AS SoChoThamDinh,
       SUM(CASE WHEN c.KetLuanThamDinh = 'Dat' THEN 1 ELSE 0 END) AS SoDat,
       SUM(CASE WHEN c.KetLuanThamDinh = 'KhongDat' THEN 1 ELSE 0 END) AS SoKhongDat
  FROM dbo.PHIEUDEXUAT AS p
  LEFT JOIN dbo.CT_PHIEUDEXUAT AS c ON c.ID_PhieuDX = p.ID_PhieuDX
  LEFT JOIN dbo.DETAI AS d ON d.ID_DeTai = c.ID_DeTai
 WHERE {LocPhieu.DieuKien(CacLoaiPhieu.DeXuat, "ID_KVT")}
 GROUP BY p.ID_PhieuDX, p.NgayLap, p.ID_KVT, p.TenKVT, p.ID_NguoiDung, p.TenNguoiDung
HAVING (@idNamHoc IS NULL OR MIN(d.ID_NamHoc) = @idNamHoc){LocPhieu.DieuKienNhom}",
            "Q.NgayLap DESC, Q.ID_PhieuDX DESC",
            new { idNamHoc, tuKhoa = LocPhieu.TuKhoa(tuKhoa), locDonVi = DinhDang.Gon(idKVT), trangThaiTD },
            cotTongHop: "ISNULL(SUM(Q.SoChoThamDinh), 0) AS SoChoThamDinh");
        return Ok(PhanTrang.KetQua(ds, tongSo, pt, tongHop));
    }

    /// <summary>Chi tiết một phiếu đề xuất.</summary>
    [HttpGet("{id}")]
    public async Task<IActionResult> ChiTiet(string id)
    {
        await using var cn = _csdl.TaoKetNoi();
        var dau = await cn.QuerySingleOrDefaultAsync(
            "SELECT * FROM dbo.PHIEUDEXUAT WHERE ID_PhieuDX = @id;", new { id });
        if (dau == null) throw LoiNghiepVu.KhongTimThay($"Không tìm thấy phiếu đề xuất {id}.");
        var chiTiet = await cn.QueryAsync(@"
SELECT c.ID_DeTai, d.TenDeTai, d.MucTieu, d.NoiDungNC, d.SanPhamDuKien, d.CanBoHD, d.BoMon, d.YeuCau,
       d.ID_NamHoc, c.KetLuanThamDinh, c.NhanXetThamDinh
  FROM dbo.CT_PHIEUDEXUAT AS c JOIN dbo.DETAI AS d ON d.ID_DeTai = c.ID_DeTai
 WHERE c.ID_PhieuDX = @id ORDER BY c.ID_DeTai;", new { id });
        return Ok(new { Phieu = dau, ChiTiet = chiTiet });
    }

    /// <summary>
    /// Lập phiếu đề xuất (01.01.01) — N1 (BP1), chọn Khoa/Viện gửi hồ sơ (ID_KVT, bắt buộc, phải tồn tại).
    /// Kiểm tra: R1 hạn đề xuất, R2 định mức hướng dẫn (tính cả các dòng của chính phiếu), trùng tên đề tài.
    /// </summary>
    [HttpPost]
    [Authorize(Roles = VaiTro.N1)]
    public async Task<IActionResult> LapPhieu([FromBody] YeuCauLapDeXuat yc)
    {
        var nd = HttpContext.NguoiDung();

        var kq = await _ghi.ThucHienAsync(nd, MaChucNang.LapPhieuDeXuat, HanhDong.Them, "PHIEUDEXUAT (mới)",
            async (cn, tx) =>
            {
                var (idKvt, tenKvt) = await ChonKhoaDonVi.KhoaAsync(cn, tx, yc.ID_KVT);
                KiemTraNhap.CoDanhSach(yc.DeTai, "đề tài");
                var dong = yc.DeTai!.Select((d, i) =>
                {
                    var stt = $"đề tài thứ {i + 1}";
                    return new
                    {
                        TenDeTai = KiemTraNhap.BatBuoc(d.TenDeTai, $"tên {stt}", 250),
                        CanBoHD = KiemTraNhap.BatBuoc(d.CanBoHD, $"cán bộ hướng dẫn của {stt}", 1000),
                        MucTieu = KiemTraNhap.TuyChon(d.MucTieu, $"mục tiêu của {stt}", 2000),
                        NoiDungNC = KiemTraNhap.TuyChon(d.NoiDungNC, $"nội dung nghiên cứu của {stt}", 4000),
                        SanPhamDuKien = KiemTraNhap.TuyChon(d.SanPhamDuKien, $"sản phẩm dự kiến của {stt}", 2000),
                        BoMon = KiemTraNhap.TuyChon(d.BoMon, $"bộ môn của {stt}", 150),
                        YeuCau = KiemTraNhap.TuyChon(d.YeuCau, $"yêu cầu của {stt}", 2000)
                    };
                }).ToList();

                var nam = await NamHoc.DocAsync(cn, tx, DinhDang.Gon(yc.ID_NamHoc));

                // R1 — thời hạn đề xuất
                if (KiemTraNhap.HomNay > nam.HanDeXuat)
                    throw LoiNghiepVu.NhapSai($"R1: Đã quá hạn đề xuất đề tài của năm học {nam.ID_NamHoc} " +
                                              $"(hạn {DinhDang.Ngay(nam.HanDeXuat)}).");

                // Trùng tên trong chính phiếu
                var trungTrongPhieu = dong.GroupBy(d => d.TenDeTai, StringComparer.OrdinalIgnoreCase)
                                          .FirstOrDefault(g => g.Count() > 1);
                if (trungTrongPhieu != null)
                    throw LoiNghiepVu.NhapSai($"Tên đề tài \"{trungTrongPhieu.Key}\" bị lặp trong phiếu.");

                // Trùng tên với đề tài đã đề xuất trong cùng năm học (đang chờ thẩm định hoặc đã đạt)
                var dsTen = dong.Select(d => d.TenDeTai).ToList();
                var trung = await cn.QueryFirstOrDefaultAsync<(string ID_DeTai, string TenDeTai)>(@"
SELECT d.ID_DeTai, d.TenDeTai
  FROM dbo.DETAI AS d JOIN dbo.CT_PHIEUDEXUAT AS c ON c.ID_DeTai = d.ID_DeTai
 WHERE d.ID_NamHoc = @ID_NamHoc AND c.KetLuanThamDinh IN ('ChoThamDinh', 'Dat')
   AND LTRIM(RTRIM(d.TenDeTai)) IN @dsTen;", new { nam.ID_NamHoc, dsTen }, tx);
                if (trung.ID_DeTai != null)
                    throw LoiNghiepVu.XungDot($"Đề tài \"{trung.TenDeTai}\" đã được đề xuất trong năm học {nam.ID_NamHoc} " +
                                              $"(mã {trung.ID_DeTai}).");

                // R2 — định mức hướng dẫn: số đề tài đang hướng dẫn + số dòng mới của phiếu
                foreach (var nhom in dong.GroupBy(d => d.CanBoHD, StringComparer.OrdinalIgnoreCase))
                {
                    var dangHuongDan = await cn.ExecuteScalarAsync<int>(@"
SELECT COUNT(*)
  FROM dbo.DETAI AS d JOIN dbo.CT_PHIEUDEXUAT AS c ON c.ID_DeTai = d.ID_DeTai
 WHERE d.ID_NamHoc = @ID_NamHoc AND LTRIM(RTRIM(d.CanBoHD)) = @canBo
   AND c.KetLuanThamDinh IN ('ChoThamDinh', 'Dat');", new { nam.ID_NamHoc, canBo = nhom.Key }, tx);
                    var tong = dangHuongDan + nhom.Count();
                    if (tong > nam.SoDeTaiToiDaCBHD)
                        throw LoiNghiepVu.NhapSai(
                            $"R2: Cán bộ hướng dẫn \"{nhom.Key}\" đang hướng dẫn {dangHuongDan} đề tài, phiếu này thêm " +
                            $"{nhom.Count()}, tổng {tong} vượt định mức {nam.SoDeTaiToiDaCBHD} đề tài/cán bộ của năm học {nam.ID_NamHoc}.");
                }

                var maPhieu = await CapMa.MaPhieuTiepAsync(cn, tx, "DX", nam.ID_NamHoc);
                await cn.ExecuteAsync(@"
INSERT INTO dbo.PHIEUDEXUAT (ID_PhieuDX, NgayLap, ID_KVT, TenKVT, ID_NguoiDung, TenNguoiDung)
VALUES (@maPhieu, @NgayLap, @idKvt, @tenKvt, @ID_NguoiDung, @HoTen);",
                    new { maPhieu, NgayLap = KiemTraNhap.HomNay, idKvt, tenKvt, nd.ID_NguoiDung, nd.HoTen }, tx);

                var dsMa = new List<string>();
                for (var i = 0; i < dong.Count; i++)
                {
                    var d = dong[i];
                    var maDeTai = await CapMa.MaDeTaiTiepAsync(cn, tx, nam.ID_NamHoc, idKvt);
                    await cn.ExecuteAsync(@"
INSERT INTO dbo.DETAI (ID_DeTai, TenDeTai, MucTieu, NoiDungNC, SanPhamDuKien, CanBoHD, BoMon, YeuCau, ID_NamHoc)
VALUES (@maDeTai, @TenDeTai, @MucTieu, @NoiDungNC, @SanPhamDuKien, @CanBoHD, @BoMon, @YeuCau, @ID_NamHoc);",
                        new { maDeTai, d.TenDeTai, d.MucTieu, d.NoiDungNC, d.SanPhamDuKien, d.CanBoHD, d.BoMon, d.YeuCau, nam.ID_NamHoc }, tx);
                    await cn.ExecuteAsync(@"
INSERT INTO dbo.CT_PHIEUDEXUAT (ID_PhieuDX, ID_DeTai, KetLuanThamDinh) VALUES (@maPhieu, @maDeTai, 'ChoThamDinh');",
                        new { maPhieu, maDeTai }, tx);
                    dsMa.Add(maDeTai);
                }

                return new KetQuaGhi<object>(new { ID_PhieuDX = maPhieu, DeTai = dsMa },
                    $"PHIEUDEXUAT {maPhieu}",
                    $"Lập phiếu đề xuất năm học {nam.ID_NamHoc} cho {tenKvt}, {dsMa.Count} đề tài: {string.Join(", ", dsMa)}.");
            });
        return Ok(kq);
    }

    /// <summary>
    /// Sửa phiếu đề xuất (01.01.01, hành động Sửa) — N1. Chỉ sửa nội dung các dòng (TenDeTai, CanBoHD, MucTieu, NoiDungNC,
    /// SanPhamDuKien, BoMon, YeuCau); giữ nguyên số phiếu, Khoa/Viện và danh sách đề tài. Chỉ sửa được khi mọi dòng còn ChoThamDinh.
    /// Kiểm tra lại: R1 hạn đề xuất, trùng tên (trong phiếu và với đề tài khác cùng năm), R2 định mức với cán bộ hướng dẫn mới.
    /// </summary>
    [HttpPut("{id}")]
    [Authorize(Roles = VaiTro.N1)]
    public async Task<IActionResult> SuaPhieu(string id, [FromBody] YeuCauSuaDeXuat yc)
    {
        var nd = HttpContext.NguoiDung();

        var kq = await _ghi.ThucHienAsync(nd, MaChucNang.LapPhieuDeXuat, HanhDong.Sua, $"PHIEUDEXUAT {id}",
            async (cn, tx) =>
            {
                KiemTraNhap.CoDanhSach(yc.DeTai, "đề tài");
                foreach (var d in yc.DeTai!) d.ID_DeTai = DinhDang.Gon(d.ID_DeTai);
                var dsMa = await SuaPhieuChung.KiemTraAsync(cn, tx, CacLoaiPhieu.DeXuat, id, yc.DeTai.Select(d => d.ID_DeTai));

                var dong = yc.DeTai.Select(d =>
                {
                    var stt = $"đề tài {d.ID_DeTai}";
                    return new
                    {
                        ID_DeTai = d.ID_DeTai!,
                        TenDeTai = KiemTraNhap.BatBuoc(d.TenDeTai, $"tên {stt}", 250),
                        CanBoHD = KiemTraNhap.BatBuoc(d.CanBoHD, $"cán bộ hướng dẫn của {stt}", 1000),
                        MucTieu = KiemTraNhap.TuyChon(d.MucTieu, $"mục tiêu của {stt}", 2000),
                        NoiDungNC = KiemTraNhap.TuyChon(d.NoiDungNC, $"nội dung nghiên cứu của {stt}", 4000),
                        SanPhamDuKien = KiemTraNhap.TuyChon(d.SanPhamDuKien, $"sản phẩm dự kiến của {stt}", 2000),
                        BoMon = KiemTraNhap.TuyChon(d.BoMon, $"bộ môn của {stt}", 150),
                        YeuCau = KiemTraNhap.TuyChon(d.YeuCau, $"yêu cầu của {stt}", 2000)
                    };
                }).ToList();

                var cu = (await cn.QueryAsync<(string ID_DeTai, string CanBoHD, string ID_NamHoc)>(@"
SELECT ID_DeTai, LTRIM(RTRIM(CanBoHD)) AS CanBoHD, ID_NamHoc FROM dbo.DETAI WITH (UPDLOCK)
 WHERE ID_DeTai IN @dsMa;", new { dsMa }, tx)).ToList();
                var nam = await NamHoc.DocAsync(cn, tx, cu[0].ID_NamHoc);

                // R1 — thời hạn đề xuất
                if (KiemTraNhap.HomNay > nam.HanDeXuat)
                    throw LoiNghiepVu.NhapSai($"R1: Đã quá hạn đề xuất đề tài của năm học {nam.ID_NamHoc} " +
                                              $"(hạn {DinhDang.Ngay(nam.HanDeXuat)}), không được sửa phiếu đề xuất.");

                // Trùng tên trong chính phiếu
                var trungTrongPhieu = dong.GroupBy(d => d.TenDeTai, StringComparer.OrdinalIgnoreCase)
                                          .FirstOrDefault(g => g.Count() > 1);
                if (trungTrongPhieu != null)
                    throw LoiNghiepVu.NhapSai($"Tên đề tài \"{trungTrongPhieu.Key}\" bị lặp trong phiếu.");

                // Trùng tên với đề tài khác (ngoài phiếu này) đã đề xuất trong cùng năm học (chờ thẩm định hoặc đã đạt)
                var dsTen = dong.Select(d => d.TenDeTai).ToList();
                var trung = await cn.QueryFirstOrDefaultAsync<(string ID_DeTai, string TenDeTai)>(@"
SELECT d.ID_DeTai, d.TenDeTai
  FROM dbo.DETAI AS d JOIN dbo.CT_PHIEUDEXUAT AS c ON c.ID_DeTai = d.ID_DeTai
 WHERE d.ID_NamHoc = @ID_NamHoc AND c.KetLuanThamDinh IN ('ChoThamDinh', 'Dat')
   AND d.ID_DeTai NOT IN @dsMa AND LTRIM(RTRIM(d.TenDeTai)) IN @dsTen;", new { nam.ID_NamHoc, dsMa, dsTen }, tx);
                if (trung.ID_DeTai != null)
                    throw LoiNghiepVu.XungDot($"Đề tài \"{trung.TenDeTai}\" đã được đề xuất trong năm học {nam.ID_NamHoc} " +
                                              $"(mã {trung.ID_DeTai}).");

                // R2 — định mức hướng dẫn, kiểm tra với cán bộ được gán mới cho ít nhất một dòng:
                // số đề tài cán bộ đang hướng dẫn ngoài phiếu này + số dòng của phiếu do cán bộ đó hướng dẫn sau khi sửa
                var cbhdCu = cu.ToDictionary(x => x.ID_DeTai, x => x.CanBoHD, StringComparer.OrdinalIgnoreCase);
                foreach (var nhom in dong.GroupBy(d => d.CanBoHD, StringComparer.OrdinalIgnoreCase))
                {
                    if (nhom.All(d => string.Equals(cbhdCu[d.ID_DeTai], d.CanBoHD, StringComparison.OrdinalIgnoreCase))) continue;
                    var dangHuongDan = await cn.ExecuteScalarAsync<int>(@"
SELECT COUNT(*)
  FROM dbo.DETAI AS d JOIN dbo.CT_PHIEUDEXUAT AS c ON c.ID_DeTai = d.ID_DeTai
 WHERE d.ID_NamHoc = @ID_NamHoc AND LTRIM(RTRIM(d.CanBoHD)) = @canBo AND d.ID_DeTai NOT IN @dsMa
   AND c.KetLuanThamDinh IN ('ChoThamDinh', 'Dat');", new { nam.ID_NamHoc, canBo = nhom.Key, dsMa }, tx);
                    var tong = dangHuongDan + nhom.Count();
                    if (tong > nam.SoDeTaiToiDaCBHD)
                        throw LoiNghiepVu.NhapSai(
                            $"R2: Cán bộ hướng dẫn \"{nhom.Key}\" đang hướng dẫn {dangHuongDan} đề tài khác, phiếu này sau khi sửa có " +
                            $"{nhom.Count()} đề tài do cán bộ này hướng dẫn, tổng {tong} vượt định mức {nam.SoDeTaiToiDaCBHD} " +
                            $"đề tài/cán bộ của năm học {nam.ID_NamHoc}.");
                }

                foreach (var d in dong)
                    await cn.ExecuteAsync(@"
UPDATE dbo.DETAI
   SET TenDeTai = @TenDeTai, MucTieu = @MucTieu, NoiDungNC = @NoiDungNC, SanPhamDuKien = @SanPhamDuKien,
       CanBoHD = @CanBoHD, BoMon = @BoMon, YeuCau = @YeuCau
 WHERE ID_DeTai = @ID_DeTai;", d, tx);

                return new KetQuaGhi<object>(new { ID_PhieuDX = id, DeTai = dsMa },
                    $"PHIEUDEXUAT {id}",
                    $"Sửa phiếu đề xuất {id} năm học {nam.ID_NamHoc}, {dsMa.Count} đề tài: {string.Join(", ", dsMa)}.");
            });
        return Ok(kq);
    }

    /// <summary>Thẩm định phiếu đề xuất (02.01.02) — N2. Chỉ kết luận được dòng đang chờ thẩm định.</summary>
    [HttpPost("{id}/thamdinh")]
    [Authorize(Roles = VaiTro.N2)]
    public async Task<IActionResult> ThamDinh(string id, [FromBody] YeuCauThamDinh yc)
    {
        var nd = HttpContext.NguoiDung();
        await _ghi.ThucHienAsync(nd, MaChucNang.ThamDinhDeXuat, HanhDong.Sua, $"PHIEUDEXUAT {id}",
            async (cn, tx) =>
            {
                var noiDung = await ThamDinhPhieu.ThucHienAsync(cn, tx, CacLoaiPhieu.DeXuat, id, yc);
                return new KetQuaGhi<bool>(true, $"PHIEUDEXUAT {id}", $"Thẩm định đề xuất: {noiDung}.");
            });
        return Ok(new { thongBao = $"Đã lưu kết luận thẩm định phiếu đề xuất {id}." });
    }
}


/* =====================================================================
 * MẪU THAM KHẢO CHỈNH NHANH BACKEND (DeXuatController.cs)
 * ---------------------------------------------------------------------
 * 1) Validate thêm cho 1 trường trong LapPhieu / SuaPhieu:
 *    - Bắt buộc nhập Bộ môn / Mục tiêu: đổi KiemTraNhap.TuyChon(...) -> KiemTraNhap.BatBuoc(...)
 *    - Kiểm tra độ dài tối thiểu:
 *      if (d.TenDeTai.Length < 10)
 *          throw LoiNghiepVu.NhapSai("Tên đề tài phải có ít nhất 10 ký tự.");
 *
 * 2) Thêm tham số lọc mới ở DanhSach([FromQuery] string? tenTruong):
 *    - Thêm vào WHERE: AND (@tenTruong IS NULL OR ...)
 *    - Truyền tham số: tenTruong = DinhDang.Gon(tenTruong)
 *    (Nhớ Restart Backend Ctrl+Shift+F5 trong Visual Studio sau khi sửa.)
 * ===================================================================== */
