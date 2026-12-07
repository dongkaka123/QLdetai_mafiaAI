using Dapper;
using Microsoft.Data.SqlClient;
using NCKH.Api.MoHinh;

namespace NCKH.Api.NghiepVu;

/// <summary>Cấu hình bảng của một loại phiếu (đầu phiếu + chi tiết).</summary>
public sealed record LoaiPhieu(string TenHienThi, string BangDau, string BangChiTiet, string CotMa);

public static class CacLoaiPhieu
{
    public static readonly LoaiPhieu DeXuat = new("phiếu đề xuất", "PHIEUDEXUAT", "CT_PHIEUDEXUAT", "ID_PhieuDX");
    public static readonly LoaiPhieu DangKy = new("phiếu đăng ký", "PHIEUDANGKY", "CT_PHIEUDANGKY", "ID_PhieuDK");
    public static readonly LoaiPhieu TienDo = new("phiếu tiến độ", "PHIEUTIENDO", "CT_PHIEUTIENDO", "ID_PhieuTD");
    public static readonly LoaiPhieu NghiemThu = new("phiếu nghiệm thu", "PHIEUNGHIEMTHU", "CT_PHIEUNGHIEMTHU", "ID_PhieuNT");
}

/// <summary>
/// Thẩm định dùng chung cho bốn loại phiếu (N2): chỉ cập nhật dòng đang ChoThamDinh,
/// không ghi đè dòng đã có kết luận.
/// </summary>
public static class ThamDinhPhieu
{
    public static async Task<string> ThucHienAsync(SqlConnection cn, SqlTransaction tx, LoaiPhieu loai,
                                                   string idPhieu, YeuCauThamDinh? yc)
    {
        var ds = yc?.KetQua;
        if (ds == null || ds.Count == 0)
            throw LoiNghiepVu.NhapSai("Phải có ít nhất một dòng kết luận thẩm định.");

        var daGap = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var d in ds)
        {
            d.ID_DeTai = DinhDang.Gon(d.ID_DeTai);
            d.NhanXetThamDinh = DinhDang.Gon(d.NhanXetThamDinh);
            if (d.ID_DeTai == null) throw LoiNghiepVu.NhapSai("Thiếu mã đề tài trong dòng thẩm định.");
            if (d.KetLuanThamDinh is not ("Dat" or "KhongDat"))
                throw LoiNghiepVu.NhapSai($"Kết luận thẩm định của đề tài {d.ID_DeTai} chỉ được là Dat (Đạt) hoặc KhongDat (Không đạt).");
            if (d.NhanXetThamDinh?.Length > 1000)
                throw LoiNghiepVu.NhapSai($"Nhận xét thẩm định của đề tài {d.ID_DeTai} vượt quá 1000 ký tự.");
            if (!daGap.Add(d.ID_DeTai))
                throw LoiNghiepVu.NhapSai($"Đề tài {d.ID_DeTai} bị lặp trong danh sách thẩm định.");
        }

        var coPhieu = await cn.ExecuteScalarAsync<int>(
            $"SELECT COUNT(*) FROM dbo.{loai.BangDau} WHERE {loai.CotMa} = @idPhieu;", new { idPhieu }, tx);
        if (coPhieu == 0) throw LoiNghiepVu.KhongTimThay($"Không tìm thấy {loai.TenHienThi} {idPhieu}.");

        foreach (var d in ds)
        {
            var soDong = await cn.ExecuteAsync($@"
UPDATE dbo.{loai.BangChiTiet} WITH (UPDLOCK)
   SET KetLuanThamDinh = @KetLuanThamDinh, NhanXetThamDinh = @NhanXetThamDinh
 WHERE {loai.CotMa} = @idPhieu AND ID_DeTai = @ID_DeTai AND KetLuanThamDinh = 'ChoThamDinh';",
                new { idPhieu, d.ID_DeTai, d.KetLuanThamDinh, d.NhanXetThamDinh }, tx);
            if (soDong == 1) continue;

            var ketLuanCu = await cn.ExecuteScalarAsync<string?>(
                $"SELECT KetLuanThamDinh FROM dbo.{loai.BangChiTiet} WHERE {loai.CotMa} = @idPhieu AND ID_DeTai = @ID_DeTai;",
                new { idPhieu, d.ID_DeTai }, tx);
            throw ketLuanCu == null
                ? LoiNghiepVu.NhapSai($"Đề tài {d.ID_DeTai} không thuộc {loai.TenHienThi} {idPhieu}.")
                : LoiNghiepVu.XungDot($"Đề tài {d.ID_DeTai} trong {loai.TenHienThi} {idPhieu} đã được kết luận " +
                                      $"\"{DinhDang.TenKetLuan(ketLuanCu)}\", không được ghi đè.");
        }

        return string.Join("; ", ds.Select(d => $"{d.ID_DeTai}: {DinhDang.TenKetLuan(d.KetLuanThamDinh!)}"));
    }

    /// <summary>Đọc các dòng chi tiết + tên đề tài của một phiếu.</summary>
    public static async Task<IEnumerable<dynamic>> DocChiTietAsync(SqlConnection cn, LoaiPhieu loai, string idPhieu, string cotThem)
    {
        return await cn.QueryAsync($@"
SELECT c.ID_DeTai, d.TenDeTai, d.CanBoHD, {cotThem} c.KetLuanThamDinh, c.NhanXetThamDinh
  FROM dbo.{loai.BangChiTiet} AS c
  JOIN dbo.DETAI AS d ON d.ID_DeTai = c.ID_DeTai
 WHERE c.{loai.CotMa} = @idPhieu
 ORDER BY c.ID_DeTai;", new { idPhieu });
    }
}
