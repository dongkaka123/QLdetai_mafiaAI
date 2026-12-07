namespace NCKH.Api.NghiepVu;

/// <summary>Lỗi nghiệp vụ / nhập liệu có thông báo tiếng Việt trả thẳng cho người dùng.</summary>
public sealed class LoiNghiepVu : Exception
{
    public int MaTrangThai { get; }

    public LoiNghiepVu(int maTrangThai, string thongBao) : base(thongBao) => MaTrangThai = maTrangThai;

    /// <summary>400 — dữ liệu nhập sai hoặc vi phạm quy tắc nghiệp vụ.</summary>
    public static LoiNghiepVu NhapSai(string thongBao) => new(400, thongBao);

    /// <summary>403 — đúng nhóm quyền nhưng ngoài phạm vi dữ liệu hoặc sai loại phạm vi.</summary>
    public static LoiNghiepVu KhongDuQuyen(string thongBao) => new(403, thongBao);

    /// <summary>404 — không tìm thấy (hoặc nằm ngoài phạm vi, không tiết lộ sự tồn tại).</summary>
    public static LoiNghiepVu KhongTimThay(string thongBao) => new(404, thongBao);

    /// <summary>409 — xung đột trạng thái (đã kết luận, đã tồn tại...).</summary>
    public static LoiNghiepVu XungDot(string thongBao) => new(409, thongBao);
}
