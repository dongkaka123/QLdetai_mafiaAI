using System.Globalization;
using System.Text;

namespace NCKH.Api.NghiepVu;

/// <summary>Một khối bảng trong tệp CSV: tiêu đề khối, các cột (tên cột dữ liệu → tiêu đề hiển thị), các dòng.</summary>
public sealed record KhoiCsv(string TieuDe, IReadOnlyList<(string Cot, string TieuDeCot)> Cot, IEnumerable<object> Dong);

/// <summary>
/// Xuất CSV UTF-8 có BOM (Excel đọc đúng tiếng Việt), phân cách dấu phẩy, mọi ô trong ngoặc kép.
/// Ngày dd/MM/yyyy; số thập phân dùng dấu chấm để không lẫn với dấu phân cách cột.
/// </summary>
public static class XuatCsv
{
    public static byte[] Tao(string tieuDe, IEnumerable<KhoiCsv> dsKhoi)
    {
        var sb = new StringBuilder();
        DongCsv(sb, new[] { tieuDe });
        foreach (var khoi in dsKhoi)
        {
            sb.Append("\r\n");
            DongCsv(sb, new[] { khoi.TieuDe });
            DongCsv(sb, khoi.Cot.Select(c => c.TieuDeCot));
            foreach (var dong in khoi.Dong)
            {
                var tuDien = dong as IDictionary<string, object?>;
                DongCsv(sb, khoi.Cot.Select(c => GiaTriO(tuDien != null && tuDien.TryGetValue(c.Cot, out var v) ? v : null)));
            }
        }
        var bom = Encoding.UTF8.GetPreamble();
        var noiDung = Encoding.UTF8.GetBytes(sb.ToString());
        return bom.Concat(noiDung).ToArray();
    }

    private static string GiaTriO(object? v) => v switch
    {
        null => "",
        DateTime d => d.TimeOfDay == TimeSpan.Zero ? DinhDang.Ngay(d) : DinhDang.NgayGio(d),
        decimal m => m.ToString("0.##", CultureInfo.InvariantCulture),
        double f => f.ToString("0.##", CultureInfo.InvariantCulture),
        bool b => b ? "Có" : "Không",
        _ => Convert.ToString(v, CultureInfo.InvariantCulture) ?? ""
    };

    private static void DongCsv(StringBuilder sb, IEnumerable<string> o)
    {
        sb.Append(string.Join(",", o.Select(x => "\"" + x.Replace("\"", "\"\"") + "\"")));
        sb.Append("\r\n");
    }
}
