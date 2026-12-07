using System.Text.RegularExpressions;

namespace NCKH.Api.NghiepVu;

/// <summary>
/// Tách trường HocVien theo Q17: các học viên cách nhau bằng dấu phẩy, mỗi người dạng
/// "MaHV - HoTen", người đầu tiên là chủ trì. Dùng để kiểm tra R3 (số thành viên tối đa).
/// </summary>
public static partial class HocVienDangKy
{
    [GeneratedRegex(@"^(\S+)\s+-\s+(\S.*)$")]
    private static partial Regex MauHocVien();

    public sealed record HocVien(string MaHV, string HoTen);

    public static List<HocVien> Tach(string? chuoi, string idDeTai, int soToiDa)
    {
        var g = DinhDang.Gon(chuoi)
                ?? throw LoiNghiepVu.NhapSai($"Phải nhập danh sách học viên của đề tài {idDeTai} (ít nhất học viên chủ trì).");
        if (g.Length > 1000)
            throw LoiNghiepVu.NhapSai($"Danh sách học viên của đề tài {idDeTai} vượt quá 1000 ký tự.");

        var ds = new List<HocVien>();
        foreach (var phan in g.Split(','))
        {
            var p = phan.Trim();
            if (p.Length == 0)
                throw LoiNghiepVu.NhapSai($"Danh sách học viên của đề tài {idDeTai} có mục rỗng (thừa dấu phẩy).");
            var m = MauHocVien().Match(p);
            if (!m.Success)
                throw LoiNghiepVu.NhapSai($"Học viên \"{p}\" của đề tài {idDeTai} phải ghi theo dạng \"MaHV - HoTen\".");
            ds.Add(new HocVien(m.Groups[1].Value, m.Groups[2].Value.Trim()));
        }

        // R3 — số thành viên tối đa của năm học
        if (ds.Count > soToiDa)
            throw LoiNghiepVu.NhapSai($"R3: Đề tài {idDeTai} có {ds.Count} học viên, vượt quá số tối đa {soToiDa} học viên/đề tài.");

        var lap = ds.GroupBy(h => h.MaHV, StringComparer.OrdinalIgnoreCase).FirstOrDefault(x => x.Count() > 1);
        if (lap != null)
            throw LoiNghiepVu.NhapSai($"Mã học viên {lap.Key} bị lặp trong danh sách học viên của đề tài {idDeTai}.");

        return ds;
    }

    /// <summary>Chuỗi chuẩn hóa lưu vào CT_PHIEUDANGKY.HocVien.</summary>
    public static string Ghep(IEnumerable<HocVien> ds) => string.Join(", ", ds.Select(h => $"{h.MaHV} - {h.HoTen}"));
}
