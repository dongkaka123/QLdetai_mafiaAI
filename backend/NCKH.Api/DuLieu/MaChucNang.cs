namespace NCKH.Api.DuLieu;

/// <summary>Mã chức năng ghi vào NHATKY.MaChucNang (theo danh sách chức năng trong báo cáo nhóm).</summary>
public static class MaChucNang
{
    // 01 — Quản lý hành chính (N1)
    public const string LapPhieuDeXuat = "01.01.01";
    public const string LapPhieuDangKy = "01.01.04";
    public const string LapPhieuTienDo = "01.02.01";
    public const string LapPhieuNghiemThu = "01.03.01";

    // 02 — Quản lý vòng đời đề tài (N2)
    public const string ThamDinhDeXuat = "02.01.02";
    public const string ThamDinhDangKy = "02.01.05";
    public const string CapNhatDangKy = "02.01.06";
    public const string ThamDinhTienDo = "02.02.02";
    public const string ThamDinhNghiemThu = "02.03.02";
    // Sửa hồ sơ đề tài (N2): báo cáo nhóm CHƯA cấp mã chức năng. Mã TẠM chờ nhóm chốt.
    public const string SuaHoSoDeTai = "02.00.01";

    // 03 — Chức năng hệ thống
    public const string XacThuc = "03.00.01";
    public const string KiemTraQuyen = "03.00.02";
    public const string GhiNhatKy = "03.00.03";
    public const string QuanLyTaiKhoan = "03.00.04";
    public const string CapQuyen = "03.00.05";
    public const string TheoDoiPhien = "03.00.06";
    public const string KhoaTaiKhoan = "03.00.07";
    public const string DanhMucKhoa = "03.00.08";
    public const string DanhMucDonVi = "03.00.09";
    public const string KiemTraSaoLuu = "03.00.10";
    public const string TraCuu = "03.00.11";
    public const string TruyXuatBaoCao = "03.00.12";
    // Quản lý năm học (N3): báo cáo nhóm CHƯA cấp mã chức năng. Mã TẠM chờ nhóm chốt.
    public const string QuanLyNamHoc = "03.00.13";

    // M6 — Hỗ trợ ra quyết định: báo cáo nhóm CHƯA cấp mã chức năng (mô đun phát sinh theo
    // yêu cầu 4.7). Mã TẠM dưới đây chờ nhóm chốt.
    public const string XemCanhBao = "04.00.01";
    public const string MoKiemTraTaiCho = "04.00.02";
    public const string KetLuanKiemTraTaiCho = "04.00.03";
}

/// <summary>Sáu giá trị hợp lệ của NHATKY.HanhDong (CK_NHATKY_HanhDong).</summary>
public static class HanhDong
{
    public const string Them = "Thêm";
    public const string Sua = "Sửa";
    public const string Xoa = "Xóa";
    public const string Xem = "Xem";
    public const string DangNhap = "Đăng nhập";
    public const string DangXuat = "Đăng xuất";
}
