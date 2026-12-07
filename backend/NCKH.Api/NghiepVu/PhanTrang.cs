using System.Data;
using Dapper;

namespace NCKH.Api.NghiepVu;

/// <summary>Trang được yêu cầu: số trang (từ 1) và kích thước trang (số dòng mỗi trang).</summary>
public readonly record struct ThamSoTrang(int Trang, int KichThuoc)
{
    public int BoQua => (Trang - 1) * KichThuoc;
}

/// <summary>
/// Phân trang dùng chung cho các API danh sách. Tham số query thống nhất: trang (mặc định 1, phải &gt;= 1)
/// và kichThuoc (mặc định 10, trong khoảng 1–100). Kết quả thống nhất:
/// { danhSach, tongSo, trang, kichThuoc, tongTrang } và tongHop (nếu có) — tongSo, tongHop tính trên
/// toàn tập đã lọc, không riêng trang hiện tại. API xuất CSV và API danh mục (dropdown) không phân trang.
/// </summary>
public static class PhanTrang
{
    public const int KichThuocMacDinh = 10;
    public const int KichThuocToiDa = 100;

    /// <summary>Kiểm tra tham số phân trang, trả 400 tiếng Việt khi ngoài khoảng.</summary>
    public static ThamSoTrang KiemTra(int? trang, int? kichThuoc)
    {
        var t = trang ?? 1;
        var k = kichThuoc ?? KichThuocMacDinh;
        if (t < 1) throw LoiNghiepVu.NhapSai("Số trang (trang) phải từ 1 trở lên.");
        if (k is < 1 or > KichThuocToiDa)
            throw LoiNghiepVu.NhapSai($"Kích thước trang (kichThuoc) phải trong khoảng 1–{KichThuocToiDa}.");
        return new ThamSoTrang(t, k);
    }

    /// <summary>
    /// Chạy truy vấn nguồn (SELECT không có ORDER BY) theo trang. Trong một lượt gọi: đếm tổng số dòng
    /// (kèm các cột tổng hợp nếu có, tính trên toàn tập lọc) và lấy các dòng của trang theo thứ tự sapXep
    /// (cột của tập nguồn, tiền tố Q.). tienTo: mệnh đề WITH (CTE) mà truy vấn nguồn dùng.
    /// </summary>
    public static async Task<(List<dynamic> DanhSach, int TongSo, Dictionary<string, object?>? TongHop)> TruyVanAsync(
        IDbConnection cn, ThamSoTrang pt, string nguon, string sapXep, object? thamSo,
        string? tienTo = null, string? cotTongHop = null)
    {
        var p = new DynamicParameters(thamSo);
        p.Add("pt_BoQua", pt.BoQua);
        p.Add("pt_KichThuoc", pt.KichThuoc);
        var sql = $@"{tienTo}
SELECT COUNT(*) AS TongSo{(cotTongHop == null ? "" : ", " + cotTongHop)} FROM ({nguon}) AS Q;
{tienTo}
SELECT * FROM ({nguon}) AS Q
 ORDER BY {sapXep}
 OFFSET @pt_BoQua ROWS FETCH NEXT @pt_KichThuoc ROWS ONLY;";

        using var kq = await cn.QueryMultipleAsync(sql, p);
        var dem = (IDictionary<string, object>)await kq.ReadSingleAsync();
        var ds = (await kq.ReadAsync()).ToList();

        Dictionary<string, object?>? tongHop = null;
        if (cotTongHop != null)
            tongHop = dem.Where(kv => kv.Key != "TongSo").ToDictionary(kv => kv.Key, kv => (object?)(kv.Value ?? 0));
        return (ds, Convert.ToInt32(dem["TongSo"]), tongHop);
    }

    /// <summary>
    /// Kết quả trả về: { [các trường đầu], danhSach, tongSo, trang, kichThuoc, tongTrang, [tongHop] }.
    /// truongDau: các trường đặt trước (vd. ThongTin, TheoKhoa của báo cáo — tính trên toàn tập).
    /// </summary>
    public static Dictionary<string, object?> KetQua(IEnumerable<object> danhSach, int tongSo, ThamSoTrang pt,
        object? tongHop = null, IEnumerable<KeyValuePair<string, object?>>? truongDau = null)
    {
        var kq = new Dictionary<string, object?>();
        foreach (var kv in truongDau ?? Enumerable.Empty<KeyValuePair<string, object?>>()) kq[kv.Key] = kv.Value;
        kq["danhSach"] = danhSach;
        kq["tongSo"] = tongSo;
        kq["trang"] = pt.Trang;
        kq["kichThuoc"] = pt.KichThuoc;
        kq["tongTrang"] = (tongSo + pt.KichThuoc - 1) / pt.KichThuoc;
        if (tongHop != null) kq["tongHop"] = tongHop;
        return kq;
    }
}
