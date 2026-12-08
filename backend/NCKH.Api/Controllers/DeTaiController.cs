using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NCKH.Api.BaoMat;
using NCKH.Api.DuLieu;
using NCKH.Api.MoHinh;
using NCKH.Api.NghiepVu;

namespace NCKH.Api.Controllers;

/// <summary>M5 — Tra cứu đề tài và hồ sơ xuyên suốt bốn loại phiếu (03.00.11, cả ba nhóm); N2 sửa hồ sơ đề tài.</summary>
[ApiController]
[Route("api/detai")]
[Authorize(Roles = VaiTro.TatCa)]
public sealed class DeTaiController : ControllerBase
{
    private readonly KetNoiCsdl _csdl;
    private readonly GhiNhatKy _nhatKy;
    private readonly DichVuGhi _ghi;

    public DeTaiController(KetNoiCsdl csdl, GhiNhatKy nhatKy, DichVuGhi ghi)
    {
        _csdl = csdl;
        _nhatKy = nhatKy;
        _ghi = ghi;
    }

    /// <summary>
    /// Tra cứu đề tài toàn Học viện, lọc theo năm học, từ khóa (mã/tên/cán bộ hướng dẫn), trạng thái, Khoa/Viện;
    /// phân trang (trang, kichThuoc). tongHop.TheoTrangThai: số đề tài theo từng trạng thái trên toàn tập lọc.
    /// </summary>
    [HttpGet]
    public async Task<IActionResult> TraCuu([FromQuery] string? idNamHoc, [FromQuery] string? tuKhoa,
                                            [FromQuery] string? trangThai, [FromQuery] string? idKVT,
                                            [FromQuery] int? trang, [FromQuery] int? kichThuoc)
    {
        var nd = HttpContext.NguoiDung();
        var pt = PhanTrang.KiemTra(trang, kichThuoc);
        var p = new DynamicParameters();
        p.Add("idNamHoc", DinhDang.Gon(idNamHoc));
        p.Add("tuKhoa", DinhDang.Gon(tuKhoa) is { } t ? $"%{t}%" : null);
        p.Add("trangThai", DinhDang.Gon(trangThai));
        p.Add("locKVT", DinhDang.Gon(idKVT));

        const string nguon = @"
SELECT v.ID_DeTai, v.TenDeTai, v.ID_NamHoc, v.CanBoHD, d.BoMon, v.ID_KVT, v.TenKVT,
       v.GiaiDoan, v.Dot, v.ID_PhieuMoiNhat, v.NgayLapPhieuMoiNhat, v.KetLuanThamDinh, v.TrangThai
  FROM dbo.vw_TrangThaiDeTai AS v
  JOIN dbo.DETAI AS d ON d.ID_DeTai = v.ID_DeTai
 WHERE (@idNamHoc IS NULL OR v.ID_NamHoc = @idNamHoc)
   AND (@tuKhoa IS NULL OR v.ID_DeTai LIKE @tuKhoa OR v.TenDeTai LIKE @tuKhoa OR v.CanBoHD LIKE @tuKhoa)
   AND (@trangThai IS NULL OR v.TrangThai = @trangThai)
   AND (@locKVT IS NULL OR v.ID_KVT = @locKVT)";

        await using var cn = _csdl.TaoKetNoi();
        var (ds, tongSo, _) = await PhanTrang.TruyVanAsync(cn, pt, nguon, "Q.ID_NamHoc DESC, Q.ID_DeTai", p);
        var theoTrangThai = await cn.QueryAsync(
            $"SELECT Q.TrangThai, COUNT(*) AS SoDeTai FROM ({nguon}) AS Q GROUP BY Q.TrangThai ORDER BY Q.TrangThai;", p);

        await _nhatKy.GhiTruyXuatAsync(nd.ID_NguoiDung, MaChucNang.TraCuu, "Tra cứu đề tài",
            $"Năm học: {idNamHoc ?? "tất cả"}; từ khóa: {tuKhoa ?? "-"}; trạng thái: {trangThai ?? "-"}; trang {pt.Trang}.");
        return Ok(PhanTrang.KetQua(ds, tongSo, pt, new { TheoTrangThai = theoTrangThai }));
    }

    /// <summary>Hồ sơ xuyên suốt của một đề tài: đề xuất → đăng ký → kế hoạch → tiến độ → nghiệm thu → kiểm tra tại chỗ.</summary>
    [HttpGet("{id}")]
    public async Task<IActionResult> HoSo(string id)
    {
        var nd = HttpContext.NguoiDung();
        await using var cn = _csdl.TaoKetNoi();
        var deTai = await cn.QuerySingleOrDefaultAsync(@"
SELECT d.*, v.ID_KVT, v.TenKVT, v.GiaiDoan, v.Dot, v.TrangThai
  FROM dbo.DETAI AS d JOIN dbo.vw_TrangThaiDeTai AS v ON v.ID_DeTai = d.ID_DeTai
 WHERE d.ID_DeTai = @id;", new { id });
        if (deTai == null) throw LoiNghiepVu.KhongTimThay($"Không tìm thấy đề tài {id}.");

        var deXuat = await cn.QueryAsync(@"
SELECT p.ID_PhieuDX, p.NgayLap, p.ID_KVT, p.TenKVT, p.TenNguoiDung, c.KetLuanThamDinh, c.NhanXetThamDinh
  FROM dbo.CT_PHIEUDEXUAT AS c JOIN dbo.PHIEUDEXUAT AS p ON p.ID_PhieuDX = c.ID_PhieuDX
 WHERE c.ID_DeTai = @id;", new { id });
        var dangKy = await cn.QueryAsync(@"
SELECT p.ID_PhieuDK, p.NgayLap, c.ID_DonVi, dv.TenDonVi, p.TenNguoiDung, c.HocVien, c.DiemTBNH,
       c.KetLuanThamDinh, c.NhanXetThamDinh
  FROM dbo.CT_PHIEUDANGKY AS c JOIN dbo.PHIEUDANGKY AS p ON p.ID_PhieuDK = c.ID_PhieuDK
  JOIN dbo.DONVI AS dv ON dv.ID_DonVi = c.ID_DonVi
 WHERE c.ID_DeTai = @id
 ORDER BY p.NgayLap, p.ID_PhieuDK;", new { id });

        object keHoach, tienDo, nghiemThu, kiemTra, canhBao;
        {
            keHoach = await cn.QueryAsync("SELECT Dot, HanNop, PhanTramKeHoach FROM dbo.KEHOACHTIENDO WHERE ID_DeTai = @id ORDER BY Dot;", new { id });
            tienDo = await cn.QueryAsync(@"
SELECT p.ID_PhieuTD, p.Dot, p.NgayLap, p.TenNguoiDung, c.KetQuaTienDo, c.GhiChu, c.PhanTramThucTe,
       c.KetLuanThamDinh, c.NhanXetThamDinh
  FROM dbo.CT_PHIEUTIENDO AS c JOIN dbo.PHIEUTIENDO AS p ON p.ID_PhieuTD = c.ID_PhieuTD
 WHERE c.ID_DeTai = @id ORDER BY p.Dot, p.NgayLap, p.ID_PhieuTD;", new { id });
            nghiemThu = (await cn.QueryAsync<NghiemThuController.DongNghiemThuDoc>(@"
SELECT c.ID_DeTai, d.TenDeTai, d.CanBoHD, c.KetQuaNghiemThu, c.GhiChu, c.DiemTrungBinh,
       c.KetLuanThamDinh, c.NhanXetThamDinh
  FROM dbo.CT_PHIEUNGHIEMTHU AS c JOIN dbo.DETAI AS d ON d.ID_DeTai = c.ID_DeTai
 WHERE c.ID_DeTai = @id;", new { id }))
                .Select(x => { x.XepLoai = DinhDang.XepLoai(x.DiemTrungBinh); return x; }).ToList();
            var phieuNT = await cn.QueryAsync(@"
SELECT p.ID_PhieuNT, p.NgayLap, p.TenNguoiDung FROM dbo.CT_PHIEUNGHIEMTHU AS c
  JOIN dbo.PHIEUNGHIEMTHU AS p ON p.ID_PhieuNT = c.ID_PhieuNT WHERE c.ID_DeTai = @id ORDER BY p.NgayLap;", new { id });
            nghiemThu = new { Phieu = phieuNT, ChiTiet = nghiemThu };
            kiemTra = await cn.QueryAsync("SELECT * FROM dbo.KIEMTRATAICHO WHERE ID_DeTai = @id ORDER BY NgayKiemTra, ID_KiemTra;", new { id });
            canhBao = await cn.QueryAsync("SELECT * FROM dbo.vw_DoLechTienDo WHERE ID_DeTai = @id ORDER BY Dot;", new { id });
        }

        await _nhatKy.GhiTruyXuatAsync(nd.ID_NguoiDung, MaChucNang.TraCuu, $"DETAI {id}", "Xem hồ sơ đề tài.");
        return Ok(new
        {
            DeTai = deTai,
            DeXuat = deXuat,
            DangKy = dangKy,
            KeHoachTienDo = keHoach,
            TienDo = tienDo,
            NghiemThu = nghiemThu,
            KiemTraTaiCho = kiemTra,
            CanhBao = canhBao
        });
    }

    /// <summary>
    /// Sửa hồ sơ đề tài — N2. Sửa TenDeTai, MucTieu, NoiDungNC, SanPhamDuKien, CanBoHD, BoMon, YeuCau.
    /// Chặn khi đề tài đã có dòng nghiệm thu được kết luận (Đạt hoặc Không đạt). Kiểm tra trùng tên với đề tài khác
    /// đã đề xuất cùng năm học (chờ thẩm định hoặc đã đạt) và R2 định mức khi đổi cán bộ hướng dẫn.
    /// </summary>
    [HttpPut("{id}")]
    [Authorize(Roles = VaiTro.N2)]
    public async Task<IActionResult> SuaHoSo(string id, [FromBody] YeuCauSuaDeTai yc)
    {
        var nd = HttpContext.NguoiDung();
        await _ghi.ThucHienAsync(nd, MaChucNang.SuaHoSoDeTai, HanhDong.Sua, $"DETAI {id}",
            async (cn, tx) =>
            {
                var cu = await cn.QuerySingleOrDefaultAsync<(string ID_DeTai, string CanBoHD, string ID_NamHoc)>(@"
SELECT ID_DeTai, LTRIM(RTRIM(CanBoHD)) AS CanBoHD, ID_NamHoc FROM dbo.DETAI WITH (UPDLOCK, HOLDLOCK)
 WHERE ID_DeTai = @id;", new { id }, tx);
                if (cu.ID_DeTai == null) throw LoiNghiepVu.KhongTimThay($"Không tìm thấy đề tài {id}.");

                var daNghiemThu = await cn.QueryFirstOrDefaultAsync<(string ID_PhieuNT, string KetLuanThamDinh)>(@"
SELECT ID_PhieuNT, KetLuanThamDinh FROM dbo.CT_PHIEUNGHIEMTHU WITH (UPDLOCK, HOLDLOCK)
 WHERE ID_DeTai = @id AND KetLuanThamDinh IN ('Dat', 'KhongDat');", new { id }, tx);
                if (daNghiemThu.ID_PhieuNT != null)
                    throw LoiNghiepVu.NhapSai($"Đề tài {cu.ID_DeTai} đã có kết luận nghiệm thu " +
                        $"\"{DinhDang.TenKetLuan(daNghiemThu.KetLuanThamDinh)}\" (phiếu {daNghiemThu.ID_PhieuNT}), không được sửa hồ sơ.");

                var moi = new
                {
                    cu.ID_DeTai,
                    TenDeTai = KiemTraNhap.BatBuoc(yc.TenDeTai, "tên đề tài", 250),
                    CanBoHD = KiemTraNhap.BatBuoc(yc.CanBoHD, "cán bộ hướng dẫn", 1000),
                    MucTieu = KiemTraNhap.TuyChon(yc.MucTieu, "mục tiêu", 2000),
                    NoiDungNC = KiemTraNhap.TuyChon(yc.NoiDungNC, "nội dung nghiên cứu", 4000),
                    SanPhamDuKien = KiemTraNhap.TuyChon(yc.SanPhamDuKien, "sản phẩm dự kiến", 2000),
                    BoMon = KiemTraNhap.TuyChon(yc.BoMon, "bộ môn", 150),
                    YeuCau = KiemTraNhap.TuyChon(yc.YeuCau, "yêu cầu", 2000)
                };
                var nam = await NamHoc.DocAsync(cn, tx, cu.ID_NamHoc);

                // Trùng tên với đề tài khác đã đề xuất trong cùng năm học (chờ thẩm định hoặc đã đạt)
                var trung = await cn.QueryFirstOrDefaultAsync<(string ID_DeTai, string TenDeTai)>(@"
SELECT d.ID_DeTai, d.TenDeTai
  FROM dbo.DETAI AS d JOIN dbo.CT_PHIEUDEXUAT AS c ON c.ID_DeTai = d.ID_DeTai
 WHERE d.ID_NamHoc = @ID_NamHoc AND c.KetLuanThamDinh IN ('ChoThamDinh', 'Dat')
   AND d.ID_DeTai <> @ID_DeTai AND LTRIM(RTRIM(d.TenDeTai)) = @TenDeTai;",
                    new { nam.ID_NamHoc, cu.ID_DeTai, moi.TenDeTai }, tx);
                if (trung.ID_DeTai != null)
                    throw LoiNghiepVu.XungDot($"Đề tài \"{trung.TenDeTai}\" đã được đề xuất trong năm học {nam.ID_NamHoc} " +
                                              $"(mã {trung.ID_DeTai}).");

                // R2 — chỉ kiểm tra khi đổi cán bộ hướng dẫn. Đề tài này chỉ tính vào định mức khi đề xuất
                // của nó đang chờ thẩm định hoặc đã đạt (giống cách đếm lúc lập phiếu đề xuất).
                var doiCanBo = !string.Equals(cu.CanBoHD, moi.CanBoHD, StringComparison.OrdinalIgnoreCase);
                if (doiCanBo)
                {
                    var tinhDinhMuc = await cn.ExecuteScalarAsync<int>(@"
SELECT COUNT(*) FROM dbo.CT_PHIEUDEXUAT WHERE ID_DeTai = @ID_DeTai AND KetLuanThamDinh IN ('ChoThamDinh', 'Dat');",
                        new { cu.ID_DeTai }, tx) > 0;
                    if (tinhDinhMuc)
                    {
                        var dangHuongDan = await cn.ExecuteScalarAsync<int>(@"
SELECT COUNT(*)
  FROM dbo.DETAI AS d JOIN dbo.CT_PHIEUDEXUAT AS c ON c.ID_DeTai = d.ID_DeTai
 WHERE d.ID_NamHoc = @ID_NamHoc AND LTRIM(RTRIM(d.CanBoHD)) = @CanBoHD AND d.ID_DeTai <> @ID_DeTai
   AND c.KetLuanThamDinh IN ('ChoThamDinh', 'Dat');", new { nam.ID_NamHoc, moi.CanBoHD, cu.ID_DeTai }, tx);
                        if (dangHuongDan + 1 > nam.SoDeTaiToiDaCBHD)
                            throw LoiNghiepVu.NhapSai(
                                $"R2: Cán bộ hướng dẫn \"{moi.CanBoHD}\" đang hướng dẫn {dangHuongDan} đề tài, nhận thêm đề tài " +
                                $"{cu.ID_DeTai} thành {dangHuongDan + 1}, vượt định mức {nam.SoDeTaiToiDaCBHD} đề tài/cán bộ " +
                                $"của năm học {nam.ID_NamHoc}.");
                    }
                }

                await cn.ExecuteAsync(@"
UPDATE dbo.DETAI
   SET TenDeTai = @TenDeTai, MucTieu = @MucTieu, NoiDungNC = @NoiDungNC, SanPhamDuKien = @SanPhamDuKien,
       CanBoHD = @CanBoHD, BoMon = @BoMon, YeuCau = @YeuCau
 WHERE ID_DeTai = @ID_DeTai;", moi, tx);

                return new KetQuaGhi<bool>(true, $"DETAI {cu.ID_DeTai}",
                    $"Sửa hồ sơ đề tài {cu.ID_DeTai}: tên \"{moi.TenDeTai}\"" +
                    (doiCanBo ? $"; đổi cán bộ hướng dẫn \"{cu.CanBoHD}\" → \"{moi.CanBoHD}\"" : "") + ".");
            });
        return Ok(new { thongBao = $"Đã cập nhật hồ sơ đề tài {id}." });
    }
}


/* =====================================================================
 * MẪU THAM KHẢO CHỈNH NHANH BACKEND (DeTaiController.cs)
 * ---------------------------------------------------------------------
 * 1) Trả thêm cột ra màn hình Tra cứu: thêm tên cột vào câu SELECT trong hàm TraCuu().
 *
 * 2) Thêm 1 bộ lọc mới ở TraCuu([FromQuery] string? boMon):
 *    - Thêm vào WHERE: AND (@boMon IS NULL OR d.BoMon LIKE N'%' + @boMon + N'%')
 *    - Truyền tham số: boMon = DinhDang.Gon(boMon)
 *
 * 3) Validate thêm khi N2 sửa hồ sơ đề tài (SuaHoSo):
 *    if (tenDeTai.Length < 10)
 *        throw LoiNghiepVu.NhapSai("Tên đề tài phải có ít nhất 10 ký tự.");
 * ===================================================================== */
