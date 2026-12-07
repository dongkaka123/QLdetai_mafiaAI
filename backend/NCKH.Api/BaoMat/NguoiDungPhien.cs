namespace NCKH.Api.BaoMat;

/// <summary>
/// Thông tin người dùng của phiên hiện tại. Đọc lại từ CSDL ở MỖI yêu cầu (PHIEN_DANGNHAP,
/// TAIKHOAN, TAIKHOAN_NHOM) nên nhóm quyền luôn lấy từ server, đổi nhóm có hiệu lực ngay.
/// Tài khoản không gắn phạm vi Khoa/Đơn vị: BP1 (N1) và BP2 (N2) đều thuộc Ban QLKHQS,
/// làm việc trên dữ liệu toàn Học viện; quyền chỉ phân theo nhóm N1/N2/N3.
/// </summary>
public sealed class NguoiDungPhien
{
    public string ID_Phien { get; init; } = "";
    public string ID_NguoiDung { get; init; } = "";
    public string TenDangNhap { get; init; } = "";
    public string HoTen { get; init; } = "";
    public string ID_Nhom { get; init; } = "";
    public DateTime HetHan { get; init; }

    public const string KhoaItems = "NguoiDungPhien";
}

public static class NguoiDungPhienMoRong
{
    /// <summary>Lấy người dùng của phiên (đã được nạp ở bước xác thực JWT).</summary>
    public static NguoiDungPhien NguoiDung(this HttpContext ctx) =>
        ctx.Items[NguoiDungPhien.KhoaItems] as NguoiDungPhien
        ?? throw new NghiepVu.LoiNghiepVu(401, "Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.");
}
