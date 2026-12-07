using System.Data;
using Dapper;

namespace NCKH.Api.NghiepVu;

/// <summary>Kiểm tra nhập liệu dùng chung, thông báo tiếng Việt.</summary>
public static class KiemTraNhap
{
    public static string BatBuoc(string? giaTri, string tenTruong, int doDaiToiDa)
    {
        var g = DinhDang.Gon(giaTri) ?? throw LoiNghiepVu.NhapSai($"Phải nhập {tenTruong}.");
        if (g.Length > doDaiToiDa) throw LoiNghiepVu.NhapSai($"{VietHoa(tenTruong)} vượt quá {doDaiToiDa} ký tự.");
        return g;
    }

    public static string? TuyChon(string? giaTri, string tenTruong, int doDaiToiDa)
    {
        var g = DinhDang.Gon(giaTri);
        if (g?.Length > doDaiToiDa) throw LoiNghiepVu.NhapSai($"{VietHoa(tenTruong)} vượt quá {doDaiToiDa} ký tự.");
        return g;
    }

    public static decimal TrongKhoang(decimal? giaTri, string tenTruong, decimal tu, decimal den)
    {
        if (giaTri == null) throw LoiNghiepVu.NhapSai($"Phải nhập {tenTruong}.");
        if (giaTri < tu || giaTri > den)
            throw LoiNghiepVu.NhapSai($"{VietHoa(tenTruong)} phải trong khoảng {DinhDang.PhanTram(tu)}–{DinhDang.PhanTram(den)}.");
        if (decimal.Round(giaTri.Value, 2) != giaTri.Value)
            throw LoiNghiepVu.NhapSai($"{VietHoa(tenTruong)} chỉ được có tối đa 2 chữ số thập phân.");
        return giaTri.Value;
    }

    public static void CoDanhSach<T>(List<T>? ds, string moTa)
    {
        if (ds == null || ds.Count == 0) throw LoiNghiepVu.NhapSai($"Phiếu phải có ít nhất một {moTa}.");
    }

    /// <summary>Danh sách mã đề tài không rỗng, không lặp.</summary>
    public static void MaDeTaiKhongLap(IEnumerable<string?> dsMa, string tenPhieu)
    {
        var daGap = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var ma in dsMa)
        {
            if (ma == null) throw LoiNghiepVu.NhapSai($"Thiếu mã đề tài trong {tenPhieu}.");
            if (!daGap.Add(ma)) throw LoiNghiepVu.NhapSai($"Đề tài {ma} bị lặp trong {tenPhieu}.");
        }
    }

    private static string VietHoa(string s) => s.Length == 0 ? s : char.ToUpper(s[0]) + s[1..];

    /// <summary>Ngày hiện tại của máy chủ (không gắn múi giờ, giống giá trị DATE đọc từ CSDL).</summary>
    public static DateTime HomNay => DateTime.SpecifyKind(DateTime.Today, DateTimeKind.Unspecified);

    /// <summary>Thời điểm hiện tại làm tròn giây (khớp DATETIME2(0)), không gắn múi giờ.</summary>
    public static DateTime BayGio
    {
        get
        {
            var t = DateTime.Now;
            return DateTime.SpecifyKind(t.AddTicks(-(t.Ticks % TimeSpan.TicksPerSecond)), DateTimeKind.Unspecified);
        }
    }
}

/// <summary>Tham số năm học (bảng NAMHOC).</summary>
public sealed class NamHoc
{
    public string ID_NamHoc { get; set; } = "";
    public DateTime NgayBatDau { get; set; }
    public DateTime NgayKetThuc { get; set; }
    public DateTime HanDeXuat { get; set; }
    public DateTime HanDangKy { get; set; }
    public byte SoDeTaiToiDaCBHD { get; set; }
    public byte SoThanhVienToiDa { get; set; }
    public decimal DiemToiThieu { get; set; }
    public decimal KeHoachDot1 { get; set; }
    public decimal KeHoachDot2 { get; set; }
    public DateTime HanTienDoDot1 { get; set; }
    public DateTime HanTienDoDot2 { get; set; }
    public DateTime HanNghiemThu { get; set; }

    public static async Task<NamHoc> DocAsync(IDbConnection cn, IDbTransaction? tx, string? idNamHoc)
    {
        if (idNamHoc == null) throw LoiNghiepVu.NhapSai("Phải chọn năm học.");
        return await cn.QuerySingleOrDefaultAsync<NamHoc>(
                   "SELECT * FROM dbo.NAMHOC WHERE ID_NamHoc = @idNamHoc;", new { idNamHoc }, tx)
               ?? throw LoiNghiepVu.NhapSai($"Năm học {idNamHoc} không tồn tại.");
    }
}

/// <summary>Thông tin đề tài dùng khi lập phiếu đăng ký/tiến độ/nghiệm thu.</summary>
public sealed class DeTaiLapPhieu
{
    public string ID_DeTai { get; set; } = "";
    public string TenDeTai { get; set; } = "";
    public string ID_NamHoc { get; set; } = "";
    public string? ID_KVT { get; set; }
    public string? KetLuanDeXuat { get; set; }

    /// <summary>Đọc các đề tài, báo lỗi nếu có mã không tồn tại; yêu cầu cùng một năm học.</summary>
    public static async Task<(List<DeTaiLapPhieu> DanhSach, string ID_NamHoc)> DocCungNamHocAsync(
        IDbConnection cn, IDbTransaction tx, IReadOnlyCollection<string> dsMa)
    {
        var ds = (await cn.QueryAsync<DeTaiLapPhieu>(@"
SELECT d.ID_DeTai, d.TenDeTai, d.ID_NamHoc, p.ID_KVT, c.KetLuanThamDinh AS KetLuanDeXuat
  FROM dbo.DETAI AS d
  LEFT JOIN dbo.CT_PHIEUDEXUAT AS c ON c.ID_DeTai = d.ID_DeTai
  LEFT JOIN dbo.PHIEUDEXUAT AS p ON p.ID_PhieuDX = c.ID_PhieuDX
 WHERE d.ID_DeTai IN @dsMa;", new { dsMa }, tx)).ToList();

        var thieu = dsMa.Where(m => !ds.Any(d => string.Equals(d.ID_DeTai, m, StringComparison.OrdinalIgnoreCase))).ToList();
        if (thieu.Count > 0) throw LoiNghiepVu.NhapSai($"Không tìm thấy đề tài: {string.Join(", ", thieu)}.");

        var dsNam = ds.Select(d => d.ID_NamHoc).Distinct().ToList();
        if (dsNam.Count > 1)
            throw LoiNghiepVu.NhapSai($"Các đề tài trong một phiếu phải cùng năm học (đang lẫn: {string.Join(", ", dsNam)}).");
        return (ds, dsNam[0]);
    }
}
