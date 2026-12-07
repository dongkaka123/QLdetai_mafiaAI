using Dapper;
using Microsoft.Data.SqlClient;

namespace NCKH.Api.NghiepVu;

/// <summary>
/// Kiểm tra dùng chung khi N1 sửa một phiếu (chỉ sửa nội dung dòng): phiếu phải tồn tại, mọi dòng còn
/// ChoThamDinh, và danh sách đề tài gửi lên phải trùng đúng tập dòng của phiếu (không thêm, không bớt).
/// Các dòng của phiếu bị khóa (UPDLOCK, HOLDLOCK) tới hết giao dịch để thẩm định không chen vào giữa.
/// </summary>
public static class SuaPhieuChung
{
    public static async Task<List<string>> KiemTraAsync(SqlConnection cn, SqlTransaction tx, LoaiPhieu loai,
                                                        string idPhieu, IEnumerable<string?> dsMaGui)
    {
        var coPhieu = await cn.ExecuteScalarAsync<int>(
            $"SELECT COUNT(*) FROM dbo.{loai.BangDau} WITH (UPDLOCK, HOLDLOCK) WHERE {loai.CotMa} = @idPhieu;", new { idPhieu }, tx);
        if (coPhieu == 0) throw LoiNghiepVu.KhongTimThay($"Không tìm thấy {loai.TenHienThi} {idPhieu}.");

        var dong = (await cn.QueryAsync<(string ID_DeTai, string KetLuanThamDinh)>($@"
SELECT ID_DeTai, KetLuanThamDinh FROM dbo.{loai.BangChiTiet} WITH (UPDLOCK, HOLDLOCK)
 WHERE {loai.CotMa} = @idPhieu ORDER BY ID_DeTai;", new { idPhieu }, tx)).ToList();

        var daThamDinh = dong.Where(d => d.KetLuanThamDinh != "ChoThamDinh").ToList();
        if (daThamDinh.Count > 0)
            throw LoiNghiepVu.NhapSai($"Không được sửa {loai.TenHienThi} {idPhieu} vì đã có dòng được thẩm định: " +
                string.Join(", ", daThamDinh.Select(d => $"{d.ID_DeTai} ({DinhDang.TenKetLuan(d.KetLuanThamDinh)})")) +
                ". Chỉ sửa được phiếu khi mọi dòng còn chờ thẩm định.");

        var dsGui = dsMaGui.ToList();
        KiemTraNhap.MaDeTaiKhongLap(dsGui, $"{loai.TenHienThi} {idPhieu}");
        var thuocPhieu = dong.Select(d => d.ID_DeTai).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var ngoaiPhieu = dsGui.Where(m => !thuocPhieu.Contains(m!)).ToList();
        if (ngoaiPhieu.Count > 0)
            throw LoiNghiepVu.NhapSai($"Đề tài {string.Join(", ", ngoaiPhieu)} không thuộc {loai.TenHienThi} {idPhieu}. " +
                                      "Khi sửa phiếu chỉ được sửa nội dung các dòng sẵn có, không thêm hoặc bớt đề tài.");
        var daGui = dsGui.ToHashSet(StringComparer.OrdinalIgnoreCase);
        var thieu = dong.Where(d => !daGui.Contains(d.ID_DeTai)).Select(d => d.ID_DeTai).ToList();
        if (thieu.Count > 0)
            throw LoiNghiepVu.NhapSai($"Phải gửi đủ các dòng của {loai.TenHienThi} {idPhieu}, còn thiếu: {string.Join(", ", thieu)}.");

        return dong.Select(d => d.ID_DeTai).ToList();
    }
}

/// <summary>
/// Bộ lọc dùng chung cho bốn danh sách phiếu: tuKhoa (số phiếu, mã hoặc tên đề tài trong phiếu),
/// Khoa/Đơn vị gửi hồ sơ, trạng thái thẩm định (ChoThamDinh = còn dòng chờ; DaXong = không còn dòng chờ).
/// </summary>
public static class LocPhieu
{
    public const string ConCho = "ChoThamDinh";
    public const string DaXong = "DaXong";

    public static string? TuKhoa(string? tuKhoa) => DinhDang.Gon(tuKhoa) is { } t ? $"%{t}%" : null;

    public static string? TrangThai(string? trangThaiThamDinh)
    {
        var g = DinhDang.Gon(trangThaiThamDinh);
        if (g == null) return null;
        if (string.Equals(g, ConCho, StringComparison.OrdinalIgnoreCase)) return ConCho;
        if (string.Equals(g, DaXong, StringComparison.OrdinalIgnoreCase)) return DaXong;
        throw LoiNghiepVu.NhapSai($"Trạng thái thẩm định (trangThaiThamDinh) chỉ được là {ConCho} (còn chờ thẩm định) hoặc {DaXong} (đã xong).");
    }

    /// <summary>Điều kiện đặt sau WHERE (bí danh p = bảng đầu phiếu). Tham số: @tuKhoa, @locDonVi.</summary>
    public static string DieuKien(LoaiPhieu loai, string cotDonVi) => $@"
       (@tuKhoa IS NULL OR p.{loai.CotMa} LIKE @tuKhoa
        OR EXISTS (SELECT 1 FROM dbo.{loai.BangChiTiet} AS c2 JOIN dbo.DETAI AS d2 ON d2.ID_DeTai = c2.ID_DeTai
                    WHERE c2.{loai.CotMa} = p.{loai.CotMa} AND (d2.ID_DeTai LIKE @tuKhoa OR d2.TenDeTai LIKE @tuKhoa)))
   AND (@locDonVi IS NULL OR p.{cotDonVi} = @locDonVi)";

    /// <summary>Điều kiện ghép vào HAVING (bí danh c = bảng chi tiết). Tham số: @trangThaiTD.</summary>
    public const string DieuKienNhom = @"
   AND (@trangThaiTD IS NULL
        OR (@trangThaiTD = 'ChoThamDinh' AND SUM(CASE WHEN c.KetLuanThamDinh = 'ChoThamDinh' THEN 1 ELSE 0 END) > 0)
        OR (@trangThaiTD = 'DaXong' AND SUM(CASE WHEN c.KetLuanThamDinh = 'ChoThamDinh' THEN 1 ELSE 0 END) = 0))";
}
