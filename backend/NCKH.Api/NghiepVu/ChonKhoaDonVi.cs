using System.Data;
using Dapper;

namespace NCKH.Api.NghiepVu;

/// <summary>
/// Khoa/Viện hoặc Tiểu đoàn mà N1 (BP1 – Ban QLKHQS) chọn khi lập phiếu. Tài khoản không gắn
/// phạm vi nên Khoa/Đơn vị gửi hồ sơ lên được chọn trong thân yêu cầu và kiểm tra tồn tại ở đây.
/// </summary>
public static class ChonKhoaDonVi
{
    /// <summary>Kiểm tra Khoa/Viện được chọn: bắt buộc và phải tồn tại. Trả (mã, tên).</summary>
    public static async Task<(string ID_KVT, string TenKVT)> KhoaAsync(IDbConnection cn, IDbTransaction? tx, string? idKvt)
    {
        var ma = DinhDang.Gon(idKvt);
        if (string.IsNullOrEmpty(ma))
            throw LoiNghiepVu.NhapSai("Phải chọn Khoa/Viện gửi hồ sơ.");
        var ten = await cn.ExecuteScalarAsync<string?>(
            "SELECT TenKVT FROM dbo.KHOAVIENTRUNGTAM WHERE ID_KVT = @ma;", new { ma }, tx);
        if (ten == null)
            throw LoiNghiepVu.NhapSai($"Khoa/Viện \"{ma}\" không tồn tại.");
        return (ma, ten);
    }

    /// <summary>Kiểm tra Tiểu đoàn (đơn vị quản lý học viên) được chọn: bắt buộc và phải tồn tại.</summary>
    public static async Task<(string ID_DonVi, string TenDonVi)> DonViAsync(IDbConnection cn, IDbTransaction? tx, string? idDonVi)
    {
        var ma = DinhDang.Gon(idDonVi);
        if (string.IsNullOrEmpty(ma))
            throw LoiNghiepVu.NhapSai("Phải chọn Tiểu đoàn gửi hồ sơ.");
        var ten = await cn.ExecuteScalarAsync<string?>(
            "SELECT TenDonVi FROM dbo.DONVI WHERE ID_DonVi = @ma;", new { ma }, tx);
        if (ten == null)
            throw LoiNghiepVu.NhapSai($"Tiểu đoàn \"{ma}\" không tồn tại.");
        return (ma, ten);
    }

    /// <summary>
    /// Mỗi đề tài của phiếu tiến độ/nghiệm thu phải thuộc Khoa/Viện đã chọn (khoa đề xuất, PHIEUDEXUAT.ID_KVT).
    /// </summary>
    public static void DeTaiThuocKhoa(IEnumerable<(string ID_DeTai, string? ID_KVT)> dsDeTai, string idKvt, string tenKvt)
    {
        var khac = dsDeTai.Where(d => !string.Equals(d.ID_KVT, idKvt, StringComparison.OrdinalIgnoreCase))
                          .Select(d => d.ID_DeTai).ToList();
        if (khac.Count > 0)
            throw LoiNghiepVu.NhapSai($"Đề tài {string.Join(", ", khac)} không thuộc Khoa/Viện đã chọn ({tenKvt}).");
    }
}
