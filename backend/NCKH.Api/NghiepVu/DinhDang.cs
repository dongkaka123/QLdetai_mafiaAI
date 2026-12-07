using System.Globalization;

namespace NCKH.Api.NghiepVu;

/// <summary>Định dạng hiển thị trong thông báo và tệp CSV (ngày dd/MM/yyyy — CLAUDE.md mục 7).</summary>
public static class DinhDang
{
    public static readonly CultureInfo VanHoaVN = CultureInfo.GetCultureInfo("vi-VN");

    public static string Ngay(DateTime d) => d.ToString("dd/MM/yyyy", CultureInfo.InvariantCulture);

    public static string NgayGio(DateTime d) => d.ToString("dd/MM/yyyy HH:mm:ss", CultureInfo.InvariantCulture);

    /// <summary>Điểm hiển thị kiểu Việt Nam: 7,00.</summary>
    public static string Diem(decimal d) => d.ToString("N2", VanHoaVN);

    public static string PhanTram(decimal d) => d.ToString("0.##", VanHoaVN);

    /// <summary>R9 — xếp loại nghiệm thu theo điểm trung bình (thang 10).</summary>
    public static string? XepLoai(decimal? diem) => diem switch
    {
        null => null,
        >= 9m => "Xuất sắc",
        >= 8m => "Giỏi",
        >= 7m => "Khá",
        >= 5m => "Đạt",
        _ => "Không đạt"
    };

    public static string TenKetLuan(string ketLuan) => ketLuan switch
    {
        "ChoThamDinh" => "Chờ thẩm định",
        "Dat" => "Đạt",
        "KhongDat" => "Không đạt",
        _ => ketLuan
    };

    /// <summary>Chuẩn hóa chuỗi nhập: cắt khoảng trắng, rỗng thành null.</summary>
    public static string? Gon(string? s)
    {
        var t = s?.Trim();
        return string.IsNullOrEmpty(t) ? null : t;
    }
}
