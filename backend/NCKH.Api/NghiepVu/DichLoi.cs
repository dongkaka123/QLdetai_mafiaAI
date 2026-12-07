using System.Text.RegularExpressions;
using Microsoft.Data.SqlClient;

namespace NCKH.Api.NghiepVu;

/// <summary>Chuyển mọi loại lỗi thành (mã HTTP, thông báo tiếng Việt).</summary>
public static partial class DichLoi
{
    private static readonly Dictionary<string, string> ThongBaoRangBuoc = new(StringComparer.OrdinalIgnoreCase)
    {
        // CHECK
        ["CK_TAIKHOAN_LanSai"] = "Số lần đăng nhập sai không được âm.",
        ["CK_TAIKHOAN_KhoaSai"] = "Tài khoản đã sai mật khẩu 5 lần phải ở trạng thái bị khóa.",
        ["CK_NHOMND_ID"] = "Nhóm người dùng chỉ được là N1, N2 hoặc N3.",
        ["CK_NHATKY_HanhDong"] = "Hành động ghi nhật ký không hợp lệ.",
        ["CK_PHIEN_HetHan"] = "Thời điểm hết hạn phiên phải sau thời điểm bắt đầu.",
        ["CK_SAOLUU_NgayKiemTra"] = "Ngày kiểm tra bản sao lưu không được trước thời điểm sao lưu.",
        ["CK_NAMHOC_Ma"] = "Mã năm học phải có dạng YYYY-YYYY, năm sau lớn hơn năm trước 1.",
        ["CK_NAMHOC_Ngay"] = "Ngày kết thúc năm học phải sau ngày bắt đầu.",
        ["CK_NAMHOC_DinhMuc"] = "Định mức đề tài/cán bộ hướng dẫn phải lớn hơn 0.",
        ["CK_NAMHOC_ThanhVien"] = "Số thành viên tối đa phải lớn hơn 0.",
        ["CK_NAMHOC_Diem"] = "Điểm tối thiểu phải trong khoảng 0–10.",
        ["CK_NAMHOC_KeHoach"] = "Kế hoạch tiến độ phải trong khoảng 1–100% và đợt 2 không thấp hơn đợt 1.",
        ["CK_DETAI_CanBoHD"] = "Phải nhập họ tên cán bộ hướng dẫn chính.",
        ["CK_PHIEUDEXUAT_NgayLap"] = "Ngày lập phiếu không được sau ngày hiện tại.",
        ["CK_PHIEUDANGKY_NgayLap"] = "Ngày lập phiếu không được sau ngày hiện tại.",
        ["CK_PHIEUTIENDO_NgayLap"] = "Ngày lập phiếu không được sau ngày hiện tại.",
        ["CK_PHIEUNGHIEMTHU_NgayLap"] = "Ngày lập phiếu không được sau ngày hiện tại.",
        ["CK_CTDX_KetLuan"] = "Kết luận thẩm định chỉ được là ChoThamDinh, Dat hoặc KhongDat.",
        ["CK_CTDK_KetLuan"] = "Kết luận thẩm định chỉ được là ChoThamDinh, Dat hoặc KhongDat.",
        ["CK_CTTD_KetLuan"] = "Kết luận thẩm định chỉ được là ChoThamDinh, Dat hoặc KhongDat.",
        ["CK_CTNT_KetLuan"] = "Kết luận thẩm định chỉ được là ChoThamDinh, Dat hoặc KhongDat.",
        ["CK_CTDK_Diem"] = "Điểm TBNH phải trong khoảng 0–10.",
        ["CK_CTNT_Diem"] = "Điểm trung bình nghiệm thu phải trong khoảng 0–10.",
        ["CK_PHIEUTIENDO_Dot"] = "Đợt tiến độ chỉ được là 1 hoặc 2.",
        ["CK_CTTD_PhanTram"] = "Phần trăm thực tế phải trong khoảng 0–100.",
        ["CK_KHTD_Dot"] = "Đợt kế hoạch chỉ được là 1 hoặc 2.",
        ["CK_KHTD_PhanTram"] = "Phần trăm kế hoạch phải trong khoảng 0–100.",
        ["CK_KTTC_Dot"] = "Đợt kiểm tra chỉ được là 1 hoặc 2.",
        ["CK_KTTC_Ngay"] = "Ngày kiểm tra không được sau ngày hiện tại.",
        ["CK_KTTC_PhanTram"] = "Phần trăm kiểm tra phải trong khoảng 0–100.",
        ["CK_KTTC_KienNghi"] = "Kiến nghị chỉ được là: Tiếp tục, Điều chỉnh hoặc Dừng.",
        // UNIQUE / PRIMARY KEY
        ["UQ_TAIKHOAN_TenDangNhap"] = "Tên đăng nhập đã tồn tại.",
        ["UQ_TAIKHOAN_NHOM_MotNhom"] = "Mỗi tài khoản chỉ thuộc một nhóm người dùng.",
        ["UQ_CT_PHIEUDEXUAT_DeTai"] = "Đề tài đã thuộc một phiếu đề xuất khác.",
        ["UX_CTDK_DeTaiConHieuLuc"] = "Đề tài đã có đăng ký đang chờ thẩm định hoặc đã đạt.",
        ["PK_KHOAVIENTRUNGTAM"] = "Mã khoa/viện/trung tâm đã tồn tại.",
        ["PK_DONVI"] = "Mã đơn vị đã tồn tại.",
        ["PK_TAIKHOAN"] = "Mã người dùng đã tồn tại.",
        ["PK_DETAI"] = "Mã đề tài đã tồn tại.",
        ["PK_CT_PHIEUDEXUAT"] = "Đề tài bị lặp trong phiếu đề xuất.",
        ["PK_CT_PHIEUDANGKY"] = "Đề tài bị lặp trong phiếu đăng ký.",
        ["PK_CT_PHIEUTIENDO"] = "Đề tài bị lặp trong phiếu tiến độ.",
        ["PK_CT_PHIEUNGHIEMTHU"] = "Đề tài bị lặp trong phiếu nghiệm thu.",
        ["PK_KEHOACHTIENDO"] = "Đề tài đã có kế hoạch tiến độ của đợt này.",
        ["PK_NAMHOC"] = "Mã năm học đã tồn tại.",
        ["UX_NAMHOC_DangMo"] = "Chỉ được có một năm học đang mở.",
    };

    private static readonly Dictionary<string, string> TenBang = new(StringComparer.OrdinalIgnoreCase)
    {
        ["TAIKHOAN"] = "tài khoản", ["PHIEUDEXUAT"] = "phiếu đề xuất", ["PHIEUDANGKY"] = "phiếu đăng ký",
        ["PHIEUTIENDO"] = "phiếu tiến độ", ["PHIEUNGHIEMTHU"] = "phiếu nghiệm thu",
        ["CT_PHIEUDANGKY"] = "dòng đăng ký đề tài", ["KHOAVIENTRUNGTAM"] = "khoa/viện/trung tâm",
        ["DONVI"] = "đơn vị", ["DETAI"] = "đề tài", ["NHOMND"] = "nhóm người dùng", ["NAMHOC"] = "năm học"
    };

    [GeneratedRegex(@"\b((?:CK|FK|UQ|UX|PK)_\w+)\b")]
    private static partial Regex RegexRangBuoc();

    [GeneratedRegex(@"table ""dbo\.(\w+)""", RegexOptions.IgnoreCase)]
    private static partial Regex RegexBang();

    public static (int MaTrangThai, string ThongBao) Dich(Exception ex) => ex switch
    {
        LoiNghiepVu l => (l.MaTrangThai, l.Message),
        SqlException s => DichSql(s),
        _ => (500, "Lỗi hệ thống. Vui lòng thử lại hoặc liên hệ quản trị hệ thống.")
    };

    private static (int, string) DichSql(SqlException s)
    {
        switch (s.Number)
        {
            case 50001: // nhật ký chỉ ghi thêm
            case 50002: // R2 định mức hướng dẫn
            case 50003: // R4 điểm tối thiểu
                return (400, s.Message);
            case 547:
            {
                var ten = RegexRangBuoc().Match(s.Message).Groups[1].Value;
                if (ten.StartsWith("CK_", StringComparison.OrdinalIgnoreCase))
                    return (400, ThongBaoRangBuoc.TryGetValue(ten, out var tb) ? tb : $"Dữ liệu vi phạm ràng buộc {ten}.");
                if (s.Message.Contains("REFERENCE constraint", StringComparison.OrdinalIgnoreCase))
                {
                    var bang = RegexBang().Match(s.Message).Groups[1].Value;
                    var moTa = TenBang.TryGetValue(bang, out var m) ? m : bang;
                    return (409, $"Không thể xóa vì đã có dữ liệu {moTa} tham chiếu tới bản ghi này.");
                }
                return (400, $"Giá trị tham chiếu không tồn tại (ràng buộc {ten}).");
            }
            case 2601:
            case 2627:
            {
                var ten = RegexRangBuoc().Match(s.Message).Groups[1].Value;
                return (409, ThongBaoRangBuoc.TryGetValue(ten, out var tb) ? tb : "Dữ liệu bị trùng với bản ghi đã có.");
            }
            case 1205:
                return (409, "Hệ thống đang bận do thao tác đồng thời. Vui lòng thử lại.");
            case -2:
                return (503, "Truy vấn CSDL quá thời gian chờ. Vui lòng thử lại.");
            case 2:
            case 53:
            case -1:
            case 4060:
                return (503, "Không kết nối được CSDL QL_DeTai_NCKH_Nhom13. Kiểm tra LocalDB đã chạy và CSDL đã được nạp.");
            default:
                return (500, "Lỗi CSDL. Vui lòng thử lại hoặc liên hệ quản trị hệ thống.");
        }
    }
}
