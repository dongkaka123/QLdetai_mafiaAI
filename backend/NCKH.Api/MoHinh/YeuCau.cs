namespace NCKH.Api.MoHinh;

// Đối tượng nhận dữ liệu từ giao diện. Tên thuộc tính giữ đúng tên cột của đặc tả.
// Tài khoản không gắn phạm vi: N1 (BP1) chọn Khoa/Viện (ID_KVT) hoặc Tiểu đoàn (ID_DonVi) gửi hồ sơ khi lập phiếu.
// Kiểm tra bắt buộc/miền giá trị làm ở tầng nghiệp vụ để trả thông báo tiếng Việt.

// ---------- M0 ----------
public sealed class YeuCauDangNhap
{
    public string? TenDangNhap { get; set; }
    public string? MatKhau { get; set; }
}

public sealed class YeuCauDoiMatKhau
{
    public string? MatKhauCu { get; set; }
    public string? MatKhauMoi { get; set; }
}

// ---------- M1 Đề xuất ----------
public sealed class YeuCauLapDeXuat
{
    /// <summary>Khoa/Viện gửi hồ sơ (bắt buộc).</summary>
    public string? ID_KVT { get; set; }
    public string? ID_NamHoc { get; set; }
    public List<DongDeXuat>? DeTai { get; set; }
}

public sealed class DongDeXuat
{
    public string? TenDeTai { get; set; }
    public string? MucTieu { get; set; }
    public string? NoiDungNC { get; set; }
    public string? SanPhamDuKien { get; set; }
    public string? CanBoHD { get; set; }
    public string? BoMon { get; set; }
    public string? YeuCau { get; set; }
}

// ---------- Thẩm định (dùng chung bốn phiếu) ----------
public sealed class YeuCauThamDinh
{
    public List<DongThamDinh>? KetQua { get; set; }
}

public sealed class DongThamDinh
{
    public string? ID_DeTai { get; set; }
    /// <summary>Dat hoặc KhongDat.</summary>
    public string? KetLuanThamDinh { get; set; }
    public string? NhanXetThamDinh { get; set; }
}

// ---------- M2 Đăng ký ----------
public sealed class YeuCauLapDangKy
{
    /// <summary>Tiểu đoàn gửi hồ sơ (bắt buộc).</summary>
    public string? ID_DonVi { get; set; }
    public List<DongDangKy>? DeTai { get; set; }
}

public sealed class DongDangKy
{
    public string? ID_DeTai { get; set; }
    /// <summary>"MaHV - HoTen, MaHV - HoTen, ..." — người đầu là chủ trì (Q17).</summary>
    public string? HocVien { get; set; }
    /// <summary>Điểm TBNH của học viên chủ trì.</summary>
    public decimal? DiemTBNH { get; set; }
}

// ---------- M3 Tiến độ ----------
public sealed class YeuCauLapTienDo
{
    /// <summary>Khoa/Viện gửi hồ sơ (bắt buộc); mọi đề tài của phiếu phải thuộc khoa này.</summary>
    public string? ID_KVT { get; set; }
    public byte? Dot { get; set; }
    public List<DongTienDo>? DeTai { get; set; }
}

public sealed class DongTienDo
{
    public string? ID_DeTai { get; set; }
    public string? KetQuaTienDo { get; set; }
    public string? GhiChu { get; set; }
    public decimal? PhanTramThucTe { get; set; }
}

// ---------- M4 Nghiệm thu ----------
public sealed class YeuCauLapNghiemThu
{
    /// <summary>Khoa/Viện gửi hồ sơ (bắt buộc); mọi đề tài của phiếu phải thuộc khoa này.</summary>
    public string? ID_KVT { get; set; }
    public List<DongNghiemThu>? DeTai { get; set; }
}

public sealed class DongNghiemThu
{
    public string? ID_DeTai { get; set; }
    public string? KetQuaNghiemThu { get; set; }
    public string? GhiChu { get; set; }
    public decimal? DiemTrungBinh { get; set; }
}

// ---------- M6 Kiểm tra tại chỗ ----------
public sealed class YeuCauMoKiemTra
{
    public string? ID_DeTai { get; set; }
    public byte? Dot { get; set; }
    /// <summary>Bỏ trống = ngày hiện tại.</summary>
    public DateTime? NgayKiemTra { get; set; }
}

public sealed class YeuCauKetLuanKiemTra
{
    public decimal? PhanTramKiemTra { get; set; }
    public string? KetLuan { get; set; }
    /// <summary>Tiếp tục | Điều chỉnh | Dừng.</summary>
    public string? KienNghi { get; set; }
}

// ---------- M7 Quản trị ----------
public sealed class YeuCauTaoTaiKhoan
{
    public string? TenDangNhap { get; set; }
    public string? MatKhau { get; set; }
    public string? HoTen { get; set; }
    public string? SDT { get; set; }
    public string? ChucVu { get; set; }
    public string? ID_Nhom { get; set; }
}

public sealed class YeuCauSuaTaiKhoan
{
    public string? HoTen { get; set; }
    public string? SDT { get; set; }
    public string? ChucVu { get; set; }
}

public sealed class YeuCauDatLaiMatKhau
{
    public string? MatKhauMoi { get; set; }
}

public sealed class YeuCauDoiNhom
{
    public string? ID_Nhom { get; set; }
}

public sealed class YeuCauKhoa
{
    public string? ID_KVT { get; set; }
    public string? TenKVT { get; set; }
    public string? ThuTruongKVT { get; set; }
}

public sealed class YeuCauDonVi
{
    public string? ID_DonVi { get; set; }
    public string? TenDonVi { get; set; }
    public string? ThuTruongDV { get; set; }
}

public sealed class YeuCauCauHinhNhatKy
{
    public string? GiaTri { get; set; }
}

// ---------- Sửa phiếu (N1): chỉ sửa nội dung các dòng sẵn có ----------
// Giữ nguyên số phiếu, Khoa/Đơn vị, đợt và danh sách đề tài; phải gửi đủ mọi dòng của phiếu (mỗi dòng theo ID_DeTai).

public sealed class YeuCauSuaDeXuat
{
    public List<DongSuaDeXuat>? DeTai { get; set; }
}

public sealed class DongSuaDeXuat
{
    public string? ID_DeTai { get; set; }
    public string? TenDeTai { get; set; }
    public string? MucTieu { get; set; }
    public string? NoiDungNC { get; set; }
    public string? SanPhamDuKien { get; set; }
    public string? CanBoHD { get; set; }
    public string? BoMon { get; set; }
    public string? YeuCau { get; set; }
}

/// <summary>Mỗi dòng: ID_DeTai, HocVien, DiemTBNH.</summary>
public sealed class YeuCauSuaDangKy
{
    public List<DongDangKy>? DeTai { get; set; }
}

/// <summary>Mỗi dòng: ID_DeTai, PhanTramThucTe, KetQuaTienDo, GhiChu.</summary>
public sealed class YeuCauSuaTienDo
{
    public List<DongTienDo>? DeTai { get; set; }
}

/// <summary>Mỗi dòng: ID_DeTai, DiemTrungBinh, KetQuaNghiemThu, GhiChu.</summary>
public sealed class YeuCauSuaNghiemThu
{
    public List<DongNghiemThu>? DeTai { get; set; }
}

// ---------- Sửa hồ sơ đề tài (N2) ----------
public sealed class YeuCauSuaDeTai
{
    public string? TenDeTai { get; set; }
    public string? MucTieu { get; set; }
    public string? NoiDungNC { get; set; }
    public string? SanPhamDuKien { get; set; }
    public string? CanBoHD { get; set; }
    public string? BoMon { get; set; }
    public string? YeuCau { get; set; }
}

// ---------- Năm học (N3) ----------
public sealed class YeuCauNamHoc
{
    /// <summary>Chỉ dùng khi thêm; khi sửa lấy mã trên đường dẫn.</summary>
    public string? ID_NamHoc { get; set; }
    public DateTime? NgayBatDau { get; set; }
    public DateTime? NgayKetThuc { get; set; }
    public DateTime? HanDeXuat { get; set; }
    public DateTime? HanDangKy { get; set; }
    public int? SoDeTaiToiDaCBHD { get; set; }
    public int? SoThanhVienToiDa { get; set; }
    public decimal? DiemToiThieu { get; set; }
    public decimal? KeHoachDot1 { get; set; }
    public decimal? KeHoachDot2 { get; set; }
    public DateTime? HanTienDoDot1 { get; set; }
    public DateTime? HanTienDoDot2 { get; set; }
    public DateTime? HanNghiemThu { get; set; }
    /// <summary>true = đặt làm năm học đang mở (các năm khác tự về 0). Bỏ trống khi sửa = giữ nguyên.</summary>
    public bool? DangMo { get; set; }
}
