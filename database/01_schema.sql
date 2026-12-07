/* =====================================================================
   01_schema.sql — Lược đồ CSDL QL_DeTai_NCKH_Nhom13
   HTTT quản lý đề tài NCKH của học viên, sinh viên — Nhóm 13

   Nội dung: 7 bảng bảo mật & quản trị + 11 bảng nghiệp vụ + 3 bảng hỗ trợ
   ra quyết định (21 bảng), 5 trigger, 2 view.

   Căn cứ: đặc tả bảng mục 4.8, 4.8.1, 5.3 trong báo cáo nhóm; quyết định
   kiến trúc Bước 1; các điểm Q1–Q27 đã chốt (baocao\CT_Buoc1_...md).

   Cách chạy (bắt buộc bật QUOTED_IDENTIFIER vì có chỉ mục lọc):
     sqlcmd -S "(localdb)\MSSQLLocalDB" -E -I -b -f 65001 -i 01_schema.sql

   CẢNH BÁO: chạy lại tệp này sẽ XÓA và TẠO LẠI toàn bộ bảng trong CSDL
   QL_DeTai_NCKH_Nhom13 (chỉ CSDL này; không đụng CSDL khác).
   ===================================================================== */
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO

/* ---------- 0. Tạo CSDL (Q1) ---------- */
IF DB_ID(N'QL_DeTai_NCKH_Nhom13') IS NULL
    CREATE DATABASE [QL_DeTai_NCKH_Nhom13] COLLATE Vietnamese_100_CI_AS;
GO
USE [QL_DeTai_NCKH_Nhom13];
GO

/* ---------- 0.1. Xóa đối tượng cũ (theo thứ tự phụ thuộc) ---------- */
DROP VIEW  IF EXISTS dbo.vw_DoLechTienDo;
DROP VIEW  IF EXISTS dbo.vw_TrangThaiDeTai;
DROP TABLE IF EXISTS dbo.KIEMTRATAICHO;
DROP TABLE IF EXISTS dbo.KEHOACHTIENDO;
DROP TABLE IF EXISTS dbo.CT_PHIEUNGHIEMTHU;
DROP TABLE IF EXISTS dbo.PHIEUNGHIEMTHU;
DROP TABLE IF EXISTS dbo.CT_PHIEUTIENDO;
DROP TABLE IF EXISTS dbo.PHIEUTIENDO;
DROP TABLE IF EXISTS dbo.CT_PHIEUDANGKY;
DROP TABLE IF EXISTS dbo.PHIEUDANGKY;
DROP TABLE IF EXISTS dbo.CT_PHIEUDEXUAT;
DROP TABLE IF EXISTS dbo.PHIEUDEXUAT;
DROP TABLE IF EXISTS dbo.DETAI;
DROP TABLE IF EXISTS dbo.NAMHOC;
DROP TABLE IF EXISTS dbo.LICHSU_SAOLUU;
DROP TABLE IF EXISTS dbo.CAUHINH_NHATKY;
DROP TABLE IF EXISTS dbo.PHIEN_DANGNHAP;
DROP TABLE IF EXISTS dbo.NHATKY;
DROP TABLE IF EXISTS dbo.TAIKHOAN_NHOM;
DROP TABLE IF EXISTS dbo.NHOMND;
DROP TABLE IF EXISTS dbo.TAIKHOAN;
DROP TABLE IF EXISTS dbo.DONVI;
DROP TABLE IF EXISTS dbo.KHOAVIENTRUNGTAM;
GO

/* =====================================================================
   1. DANH MỤC
   ===================================================================== */

-- B02 [4.8]
CREATE TABLE dbo.KHOAVIENTRUNGTAM (
    ID_KVT        VARCHAR(20)   NOT NULL,
    TenKVT        NVARCHAR(150) NOT NULL,
    ThuTruongKVT  NVARCHAR(100) NULL,
    CONSTRAINT PK_KHOAVIENTRUNGTAM PRIMARY KEY (ID_KVT)
);

-- B03 [4.8]
CREATE TABLE dbo.DONVI (
    ID_DonVi      VARCHAR(20)   NOT NULL,
    TenDonVi      NVARCHAR(150) NOT NULL,
    ThuTruongDV   NVARCHAR(100) NULL,
    CONSTRAINT PK_DONVI PRIMARY KEY (ID_DonVi)
);
GO

/* =====================================================================
   2. BẢY BẢNG BẢO MẬT VÀ QUẢN TRỊ
   ===================================================================== */

-- B08 TAIKHOAN [4.8]. Không gắn phạm vi Khoa/Đơn vị: BP1, BP2 đều thuộc Ban QLKHQS,
-- quyền chỉ phân theo nhóm N1/N2/N3 (nhóm chốt khi đối chiếu lại quy trình).
CREATE TABLE dbo.TAIKHOAN (
    ID_NguoiDung    VARCHAR(20)   NOT NULL,
    TenDangNhap     VARCHAR(50)   NOT NULL,
    MatKhauBam      VARCHAR(255)  NOT NULL,   -- PBKDF2$<số vòng>$<muối base64>$<băm base64> (Q19)
    HoTen           NVARCHAR(100) NOT NULL,
    SDT             VARCHAR(20)   NULL,
    ChucVu          NVARCHAR(100) NULL,
    BiKhoa          BIT           NOT NULL CONSTRAINT DF_TAIKHOAN_BiKhoa DEFAULT (0),
    LanSaiDangNhap  INT           NOT NULL CONSTRAINT DF_TAIKHOAN_LanSai DEFAULT (0),   -- Q5
    NgayDoiMatKhau  DATETIME2(0)  NOT NULL,
    CONSTRAINT PK_TAIKHOAN PRIMARY KEY (ID_NguoiDung),
    CONSTRAINT UQ_TAIKHOAN_TenDangNhap UNIQUE (TenDangNhap),          -- collation CI: không phân biệt hoa thường
    CONSTRAINT CK_TAIKHOAN_LanSai CHECK (LanSaiDangNhap >= 0),
    CONSTRAINT CK_TAIKHOAN_KhoaSai CHECK (LanSaiDangNhap < 5 OR BiKhoa = 1)    -- Q6: sai đủ 5 lần phải bị khóa
);

-- B09 NHOMND [4.8]
CREATE TABLE dbo.NHOMND (
    ID_Nhom   VARCHAR(10)   NOT NULL,
    TenNhom   NVARCHAR(100) NOT NULL,
    MoTa      NVARCHAR(250) NULL,
    CONSTRAINT PK_NHOMND PRIMARY KEY (ID_Nhom),
    CONSTRAINT CK_NHOMND_ID CHECK (ID_Nhom IN ('N1', 'N2', 'N3'))
);

-- B10 TAIKHOAN_NHOM [4.8]; mỗi tài khoản một nhóm (Q7)
CREATE TABLE dbo.TAIKHOAN_NHOM (
    ID_NguoiDung  VARCHAR(20)  NOT NULL,
    ID_Nhom       VARCHAR(10)  NOT NULL,
    NgayCap       DATETIME2(0) NOT NULL,
    ID_NguoiCap   VARCHAR(20)  NOT NULL,
    CONSTRAINT PK_TAIKHOAN_NHOM PRIMARY KEY (ID_NguoiDung, ID_Nhom),
    CONSTRAINT UQ_TAIKHOAN_NHOM_MotNhom UNIQUE (ID_NguoiDung),
    CONSTRAINT FK_TAIKHOAN_NHOM_TAIKHOAN FOREIGN KEY (ID_NguoiDung) REFERENCES dbo.TAIKHOAN (ID_NguoiDung),
    CONSTRAINT FK_TAIKHOAN_NHOM_NHOMND FOREIGN KEY (ID_Nhom) REFERENCES dbo.NHOMND (ID_Nhom),
    CONSTRAINT FK_TAIKHOAN_NHOM_NguoiCap FOREIGN KEY (ID_NguoiCap) REFERENCES dbo.TAIKHOAN (ID_NguoiDung)
);

-- B11 NHATKY [4.8] — chỉ ghi thêm (trigger mục 6)
CREATE TABLE dbo.NHATKY (
    ID_NhatKy     BIGINT IDENTITY(1,1) NOT NULL,
    ID_NguoiDung  VARCHAR(20)    NULL,
    ThoiGian      DATETIME2(3)   NOT NULL CONSTRAINT DF_NHATKY_ThoiGian DEFAULT (SYSDATETIME()),
    MaChucNang    VARCHAR(20)    NOT NULL,
    DoiTuong      NVARCHAR(200)  NULL,
    HanhDong      NVARCHAR(30)   NOT NULL,
    KetQua        NVARCHAR(200)  NOT NULL,
    NoiDung       NVARCHAR(2000) NULL,
    CONSTRAINT PK_NHATKY PRIMARY KEY (ID_NhatKy),
    CONSTRAINT CK_NHATKY_HanhDong CHECK (HanhDong IN (N'Thêm', N'Sửa', N'Xóa', N'Xem', N'Đăng nhập', N'Đăng xuất')),
    CONSTRAINT FK_NHATKY_TAIKHOAN FOREIGN KEY (ID_NguoiDung) REFERENCES dbo.TAIKHOAN (ID_NguoiDung)
);

-- B12 PHIEN_DANGNHAP [4.8]; ID_Phien = jti của JWT
CREATE TABLE dbo.PHIEN_DANGNHAP (
    ID_Phien      CHAR(36)     NOT NULL,
    ID_NguoiDung  VARCHAR(20)  NOT NULL,
    BatDau        DATETIME2(0) NOT NULL,
    HetHan        DATETIME2(0) NOT NULL,
    DaThuHoi      BIT          NOT NULL CONSTRAINT DF_PHIEN_DaThuHoi DEFAULT (0),
    CONSTRAINT PK_PHIEN_DANGNHAP PRIMARY KEY (ID_Phien),
    CONSTRAINT CK_PHIEN_HetHan CHECK (HetHan > BatDau),
    CONSTRAINT FK_PHIEN_DANGNHAP_TAIKHOAN FOREIGN KEY (ID_NguoiDung) REFERENCES dbo.TAIKHOAN (ID_NguoiDung)
);

-- B13 CAUHINH_NHATKY [4.8]
CREATE TABLE dbo.CAUHINH_NHATKY (
    MaCauHinh        VARCHAR(30)   NOT NULL,
    GiaTri           NVARCHAR(100) NOT NULL,
    NgayCapNhat      DATETIME2(0)  NOT NULL,
    ID_NguoiCapNhat  VARCHAR(20)   NOT NULL,
    CONSTRAINT PK_CAUHINH_NHATKY PRIMARY KEY (MaCauHinh),
    CONSTRAINT FK_CAUHINH_NHATKY_TAIKHOAN FOREIGN KEY (ID_NguoiCapNhat) REFERENCES dbo.TAIKHOAN (ID_NguoiDung)
);

-- B14 LICHSU_SAOLUU [4.8]
CREATE TABLE dbo.LICHSU_SAOLUU (
    ID_BanSao         VARCHAR(20)   NOT NULL,
    TepSaoLuu         NVARCHAR(500) NOT NULL,
    ThoiGian          DATETIME2(0)  NOT NULL,
    ID_NguoiThucHien  VARCHAR(20)   NOT NULL,
    KetQuaKiemTra     NVARCHAR(200) NOT NULL CONSTRAINT DF_SAOLUU_KetQua DEFAULT (N'Chưa kiểm tra'),
    NgayKiemTra       DATETIME2(0)  NULL,
    ID_NguoiKiemTra   VARCHAR(20)   NULL,
    CONSTRAINT PK_LICHSU_SAOLUU PRIMARY KEY (ID_BanSao),
    CONSTRAINT CK_SAOLUU_NgayKiemTra CHECK (NgayKiemTra IS NULL OR NgayKiemTra >= ThoiGian),
    CONSTRAINT FK_SAOLUU_NguoiThucHien FOREIGN KEY (ID_NguoiThucHien) REFERENCES dbo.TAIKHOAN (ID_NguoiDung),
    CONSTRAINT FK_SAOLUU_NguoiKiemTra FOREIGN KEY (ID_NguoiKiemTra) REFERENCES dbo.TAIKHOAN (ID_NguoiDung)
);
GO

/* =====================================================================
   3. NĂM HỌC (tham số điều hành) — tạo trước DETAI vì DETAI.ID_NamHoc (Q12)
   ===================================================================== */
CREATE TABLE dbo.NAMHOC (
    ID_NamHoc         VARCHAR(9)   NOT NULL,     -- dạng 2026-2027
    NgayBatDau        DATE         NOT NULL,
    NgayKetThuc       DATE         NOT NULL,
    HanDeXuat         DATE         NOT NULL,     -- R1
    HanDangKy         DATE         NOT NULL,     -- R1
    SoDeTaiToiDaCBHD  TINYINT      NOT NULL,     -- R2
    SoThanhVienToiDa  TINYINT      NOT NULL,     -- R3 (Q20: 3)
    DiemToiThieu      DECIMAL(4,2) NOT NULL CONSTRAINT DF_NAMHOC_DiemToiThieu DEFAULT (7.00), -- R4
    KeHoachDot1       DECIMAL(5,2) NOT NULL,
    KeHoachDot2       DECIMAL(5,2) NOT NULL,
    HanTienDoDot1     DATE         NOT NULL,
    HanTienDoDot2     DATE         NOT NULL,
    HanNghiemThu      DATE         NOT NULL,
    DangMo            BIT          NOT NULL CONSTRAINT DF_NAMHOC_DangMo DEFAULT (0), -- năm học đang mở (chỉ là cờ hiển thị)
    CONSTRAINT PK_NAMHOC PRIMARY KEY (ID_NamHoc),
    CONSTRAINT CK_NAMHOC_Ma CHECK (
        ID_NamHoc LIKE '[0-9][0-9][0-9][0-9]-[0-9][0-9][0-9][0-9]'
        AND TRY_CAST(RIGHT(ID_NamHoc, 4) AS INT) = TRY_CAST(LEFT(ID_NamHoc, 4) AS INT) + 1),
    CONSTRAINT CK_NAMHOC_Ngay CHECK (NgayKetThuc > NgayBatDau),
    CONSTRAINT CK_NAMHOC_DinhMuc CHECK (SoDeTaiToiDaCBHD > 0),
    CONSTRAINT CK_NAMHOC_ThanhVien CHECK (SoThanhVienToiDa > 0),
    CONSTRAINT CK_NAMHOC_Diem CHECK (DiemToiThieu BETWEEN 0 AND 10),
    CONSTRAINT CK_NAMHOC_KeHoach CHECK (KeHoachDot1 BETWEEN 1 AND 100
                                        AND KeHoachDot2 BETWEEN 1 AND 100
                                        AND KeHoachDot2 >= KeHoachDot1)
);
GO

/* =====================================================================
   4. MƯỜI MỘT BẢNG NGHIỆP VỤ
   ===================================================================== */

-- B01 DETAI [4.8] — KHÔNG có cột trạng thái (QĐ3); thêm ID_NamHoc (Q12);
-- CanBoHD bắt buộc, ghi họ tên người hướng dẫn chính (Q13)
CREATE TABLE dbo.DETAI (
    ID_DeTai       VARCHAR(20)    NOT NULL,
    TenDeTai       NVARCHAR(250)  NOT NULL,
    MucTieu        NVARCHAR(2000) NULL,
    NoiDungNC      NVARCHAR(4000) NULL,
    SanPhamDuKien  NVARCHAR(2000) NULL,
    CanBoHD        NVARCHAR(1000) NOT NULL,
    BoMon          NVARCHAR(150)  NULL,
    YeuCau         NVARCHAR(2000) NULL,
    ID_NamHoc      VARCHAR(9)     NOT NULL,
    CONSTRAINT PK_DETAI PRIMARY KEY (ID_DeTai),
    CONSTRAINT CK_DETAI_CanBoHD CHECK (LEN(LTRIM(RTRIM(CanBoHD))) > 0),
    CONSTRAINT FK_DETAI_NAMHOC FOREIGN KEY (ID_NamHoc) REFERENCES dbo.NAMHOC (ID_NamHoc)
);

-- B04 PHIEUDEXUAT [4.8]; TenKVT là ảnh chụp tại thời điểm lập (Q14)
CREATE TABLE dbo.PHIEUDEXUAT (
    ID_PhieuDX    VARCHAR(20)   NOT NULL,
    NgayLap       DATE          NOT NULL,
    ID_KVT        VARCHAR(20)   NOT NULL,
    TenKVT        NVARCHAR(150) NOT NULL,
    ID_NguoiDung  VARCHAR(20)   NOT NULL,
    TenNguoiDung  NVARCHAR(100) NOT NULL,
    CONSTRAINT PK_PHIEUDEXUAT PRIMARY KEY (ID_PhieuDX),
    CONSTRAINT CK_PHIEUDEXUAT_NgayLap CHECK (NgayLap <= CAST(GETDATE() AS DATE)),
    CONSTRAINT FK_PHIEUDEXUAT_KHOAVIENTRUNGTAM FOREIGN KEY (ID_KVT) REFERENCES dbo.KHOAVIENTRUNGTAM (ID_KVT),
    CONSTRAINT FK_PHIEUDEXUAT_TAIKHOAN FOREIGN KEY (ID_NguoiDung) REFERENCES dbo.TAIKHOAN (ID_NguoiDung)  -- Q15
);

-- B04.1 CT_PHIEUDEXUAT [4.8]; mỗi đề tài thuộc đúng một phiếu đề xuất (Q16)
CREATE TABLE dbo.CT_PHIEUDEXUAT (
    ID_PhieuDX       VARCHAR(20)    NOT NULL,
    ID_DeTai         VARCHAR(20)    NOT NULL,
    KetLuanThamDinh  VARCHAR(20)    NOT NULL CONSTRAINT DF_CTDX_KetLuan DEFAULT ('ChoThamDinh'),
    NhanXetThamDinh  NVARCHAR(1000) NULL,
    CONSTRAINT PK_CT_PHIEUDEXUAT PRIMARY KEY (ID_PhieuDX, ID_DeTai),
    CONSTRAINT UQ_CT_PHIEUDEXUAT_DeTai UNIQUE (ID_DeTai),
    CONSTRAINT CK_CTDX_KetLuan CHECK (KetLuanThamDinh IN ('ChoThamDinh', 'Dat', 'KhongDat')),
    CONSTRAINT FK_CTDX_PHIEUDEXUAT FOREIGN KEY (ID_PhieuDX) REFERENCES dbo.PHIEUDEXUAT (ID_PhieuDX),
    CONSTRAINT FK_CTDX_DETAI FOREIGN KEY (ID_DeTai) REFERENCES dbo.DETAI (ID_DeTai)
);

-- B05 PHIEUDANGKY [4.8]; UQ(ID_PhieuDK, ID_DonVi) làm đích cho FK kép của dòng chi tiết
CREATE TABLE dbo.PHIEUDANGKY (
    ID_PhieuDK    VARCHAR(20)   NOT NULL,
    NgayLap       DATE          NOT NULL,
    ID_DonVi      VARCHAR(20)   NOT NULL,
    ID_NguoiDung  VARCHAR(20)   NOT NULL,
    TenNguoiDung  NVARCHAR(100) NOT NULL,
    CONSTRAINT PK_PHIEUDANGKY PRIMARY KEY (ID_PhieuDK),
    CONSTRAINT UQ_PHIEUDANGKY_DonVi UNIQUE (ID_PhieuDK, ID_DonVi),
    CONSTRAINT CK_PHIEUDANGKY_NgayLap CHECK (NgayLap <= CAST(GETDATE() AS DATE)),
    CONSTRAINT FK_PHIEUDANGKY_DONVI FOREIGN KEY (ID_DonVi) REFERENCES dbo.DONVI (ID_DonVi),
    CONSTRAINT FK_PHIEUDANGKY_TAIKHOAN FOREIGN KEY (ID_NguoiDung) REFERENCES dbo.TAIKHOAN (ID_NguoiDung)
);

-- B05.1 CT_PHIEUDANGKY [4.8]
--   HocVien: "MaHV - HoTen, MaHV - HoTen, ..." người đầu là chủ trì (Q17); R3, R5 kiểm ở API (Q27)
--   DiemTBNH: điểm của học viên chủ trì, bắt buộc, 0–10 (Q18, QĐ4); ngưỡng R4 kiểm bằng trigger
CREATE TABLE dbo.CT_PHIEUDANGKY (
    ID_PhieuDK       VARCHAR(20)    NOT NULL,
    ID_DeTai         VARCHAR(20)    NOT NULL,
    ID_DonVi         VARCHAR(20)    NOT NULL,
    HocVien          NVARCHAR(1000) NULL,
    DiemTBNH         DECIMAL(5,2)   NOT NULL,
    KetLuanThamDinh  VARCHAR(20)    NOT NULL CONSTRAINT DF_CTDK_KetLuan DEFAULT ('ChoThamDinh'),
    NhanXetThamDinh  NVARCHAR(1000) NULL,
    CONSTRAINT PK_CT_PHIEUDANGKY PRIMARY KEY (ID_PhieuDK, ID_DeTai),
    CONSTRAINT CK_CTDK_Diem CHECK (DiemTBNH BETWEEN 0 AND 10),
    CONSTRAINT CK_CTDK_KetLuan CHECK (KetLuanThamDinh IN ('ChoThamDinh', 'Dat', 'KhongDat')),
    CONSTRAINT FK_CTDK_PHIEUDANGKY FOREIGN KEY (ID_PhieuDK) REFERENCES dbo.PHIEUDANGKY (ID_PhieuDK),
    CONSTRAINT FK_CTDK_PhieuDonVi FOREIGN KEY (ID_PhieuDK, ID_DonVi) REFERENCES dbo.PHIEUDANGKY (ID_PhieuDK, ID_DonVi),
    CONSTRAINT FK_CTDK_DETAI FOREIGN KEY (ID_DeTai) REFERENCES dbo.DETAI (ID_DeTai),
    CONSTRAINT FK_CTDK_DONVI FOREIGN KEY (ID_DonVi) REFERENCES dbo.DONVI (ID_DonVi)
);

-- B06 PHIEUTIENDO [4.8] + Dot [QĐ2]
CREATE TABLE dbo.PHIEUTIENDO (
    ID_PhieuTD    VARCHAR(20)   NOT NULL,
    NgayLap       DATE          NOT NULL,
    ID_KVT        VARCHAR(20)   NOT NULL,
    ID_NguoiDung  VARCHAR(20)   NOT NULL,
    TenNguoiDung  NVARCHAR(100) NOT NULL,
    Dot           TINYINT       NOT NULL,
    CONSTRAINT PK_PHIEUTIENDO PRIMARY KEY (ID_PhieuTD),
    CONSTRAINT CK_PHIEUTIENDO_NgayLap CHECK (NgayLap <= CAST(GETDATE() AS DATE)),
    CONSTRAINT CK_PHIEUTIENDO_Dot CHECK (Dot IN (1, 2)),
    CONSTRAINT FK_PHIEUTIENDO_KHOAVIENTRUNGTAM FOREIGN KEY (ID_KVT) REFERENCES dbo.KHOAVIENTRUNGTAM (ID_KVT),
    CONSTRAINT FK_PHIEUTIENDO_TAIKHOAN FOREIGN KEY (ID_NguoiDung) REFERENCES dbo.TAIKHOAN (ID_NguoiDung)
);

-- B06.1 CT_PHIEUTIENDO [4.8] + PhanTramThucTe [QĐ2]
CREATE TABLE dbo.CT_PHIEUTIENDO (
    ID_PhieuTD       VARCHAR(20)    NOT NULL,
    ID_DeTai         VARCHAR(20)    NOT NULL,
    KetQuaTienDo     NVARCHAR(2000) NULL,
    GhiChu           NVARCHAR(200)  NULL,
    PhanTramThucTe   DECIMAL(5,2)   NOT NULL,
    KetLuanThamDinh  VARCHAR(20)    NOT NULL CONSTRAINT DF_CTTD_KetLuan DEFAULT ('ChoThamDinh'),
    NhanXetThamDinh  NVARCHAR(1000) NULL,
    CONSTRAINT PK_CT_PHIEUTIENDO PRIMARY KEY (ID_PhieuTD, ID_DeTai),
    CONSTRAINT CK_CTTD_PhanTram CHECK (PhanTramThucTe BETWEEN 0 AND 100),
    CONSTRAINT CK_CTTD_KetLuan CHECK (KetLuanThamDinh IN ('ChoThamDinh', 'Dat', 'KhongDat')),
    CONSTRAINT FK_CTTD_PHIEUTIENDO FOREIGN KEY (ID_PhieuTD) REFERENCES dbo.PHIEUTIENDO (ID_PhieuTD),
    CONSTRAINT FK_CTTD_DETAI FOREIGN KEY (ID_DeTai) REFERENCES dbo.DETAI (ID_DeTai)
);

-- B07 PHIEUNGHIEMTHU [4.8]
CREATE TABLE dbo.PHIEUNGHIEMTHU (
    ID_PhieuNT    VARCHAR(20)   NOT NULL,
    NgayLap       DATE          NOT NULL,
    ID_KVT        VARCHAR(20)   NOT NULL,
    ID_NguoiDung  VARCHAR(20)   NOT NULL,
    TenNguoiDung  NVARCHAR(100) NOT NULL,
    CONSTRAINT PK_PHIEUNGHIEMTHU PRIMARY KEY (ID_PhieuNT),
    CONSTRAINT CK_PHIEUNGHIEMTHU_NgayLap CHECK (NgayLap <= CAST(GETDATE() AS DATE)),
    CONSTRAINT FK_PHIEUNGHIEMTHU_KHOAVIENTRUNGTAM FOREIGN KEY (ID_KVT) REFERENCES dbo.KHOAVIENTRUNGTAM (ID_KVT),
    CONSTRAINT FK_PHIEUNGHIEMTHU_TAIKHOAN FOREIGN KEY (ID_NguoiDung) REFERENCES dbo.TAIKHOAN (ID_NguoiDung)
);

-- B07.1 CT_PHIEUNGHIEMTHU [4.8] + DiemTrungBinh [QĐ2] (thang 10)
CREATE TABLE dbo.CT_PHIEUNGHIEMTHU (
    ID_PhieuNT       VARCHAR(20)    NOT NULL,
    ID_DeTai         VARCHAR(20)    NOT NULL,
    KetQuaNghiemThu  NVARCHAR(2000) NULL,
    GhiChu           NVARCHAR(200)  NULL,
    DiemTrungBinh    DECIMAL(4,2)   NULL,
    KetLuanThamDinh  VARCHAR(20)    NOT NULL CONSTRAINT DF_CTNT_KetLuan DEFAULT ('ChoThamDinh'),
    NhanXetThamDinh  NVARCHAR(1000) NULL,
    CONSTRAINT PK_CT_PHIEUNGHIEMTHU PRIMARY KEY (ID_PhieuNT, ID_DeTai),
    CONSTRAINT CK_CTNT_Diem CHECK (DiemTrungBinh BETWEEN 0 AND 10),
    CONSTRAINT CK_CTNT_KetLuan CHECK (KetLuanThamDinh IN ('ChoThamDinh', 'Dat', 'KhongDat')),
    CONSTRAINT FK_CTNT_PHIEUNGHIEMTHU FOREIGN KEY (ID_PhieuNT) REFERENCES dbo.PHIEUNGHIEMTHU (ID_PhieuNT),
    CONSTRAINT FK_CTNT_DETAI FOREIGN KEY (ID_DeTai) REFERENCES dbo.DETAI (ID_DeTai)
);
GO

/* =====================================================================
   5. HAI BẢNG HỖ TRỢ RA QUYẾT ĐỊNH CÒN LẠI
   ===================================================================== */
CREATE TABLE dbo.KEHOACHTIENDO (
    ID_DeTai         VARCHAR(20)  NOT NULL,
    Dot              TINYINT      NOT NULL,
    HanNop           DATE         NOT NULL,
    PhanTramKeHoach  DECIMAL(5,2) NOT NULL,
    CONSTRAINT PK_KEHOACHTIENDO PRIMARY KEY (ID_DeTai, Dot),
    CONSTRAINT CK_KHTD_Dot CHECK (Dot IN (1, 2)),
    CONSTRAINT CK_KHTD_PhanTram CHECK (PhanTramKeHoach BETWEEN 0 AND 100),
    CONSTRAINT FK_KHTD_DETAI FOREIGN KEY (ID_DeTai) REFERENCES dbo.DETAI (ID_DeTai)
);

CREATE TABLE dbo.KIEMTRATAICHO (
    ID_KiemTra       VARCHAR(20)    NOT NULL,
    ID_DeTai         VARCHAR(20)    NOT NULL,
    Dot              TINYINT        NOT NULL,
    NgayKiemTra      DATE           NOT NULL,
    ID_NguoiDung     VARCHAR(20)    NOT NULL,
    PhanTramKiemTra  DECIMAL(5,2)   NULL,
    KetLuan          NVARCHAR(1000) NULL,     -- để trống khi mới mở phiếu
    KienNghi         NVARCHAR(20)   NULL,     -- để trống khi mới mở phiếu
    CONSTRAINT PK_KIEMTRATAICHO PRIMARY KEY (ID_KiemTra),
    CONSTRAINT CK_KTTC_Dot CHECK (Dot IN (1, 2)),
    CONSTRAINT CK_KTTC_Ngay CHECK (NgayKiemTra <= CAST(GETDATE() AS DATE)),
    CONSTRAINT CK_KTTC_PhanTram CHECK (PhanTramKiemTra BETWEEN 0 AND 100),
    CONSTRAINT CK_KTTC_KienNghi CHECK (KienNghi IN (N'Tiếp tục', N'Điều chỉnh', N'Dừng')),
    CONSTRAINT FK_KTTC_DETAI FOREIGN KEY (ID_DeTai) REFERENCES dbo.DETAI (ID_DeTai),
    CONSTRAINT FK_KTTC_TAIKHOAN FOREIGN KEY (ID_NguoiDung) REFERENCES dbo.TAIKHOAN (ID_NguoiDung)
);
GO

/* =====================================================================
   6. CHỈ MỤC
   ===================================================================== */
-- Mỗi đề tài chỉ có một dòng đăng ký còn hiệu lực (ChoThamDinh/Dat); dòng KhongDat
-- không chặn đăng ký lại (Q16)
CREATE UNIQUE INDEX UX_CTDK_DeTaiConHieuLuc ON dbo.CT_PHIEUDANGKY (ID_DeTai)
    WHERE KetLuanThamDinh IN ('ChoThamDinh', 'Dat');

-- Tối đa một năm học đang mở (DangMo = 1); API bảo đảm luôn có đúng một năm mở
CREATE UNIQUE INDEX UX_NAMHOC_DangMo ON dbo.NAMHOC (DangMo) WHERE DangMo = 1;

CREATE INDEX IX_CTDK_DeTai  ON dbo.CT_PHIEUDANGKY (ID_DeTai)    INCLUDE (KetLuanThamDinh);
CREATE INDEX IX_CTTD_DeTai  ON dbo.CT_PHIEUTIENDO (ID_DeTai)    INCLUDE (KetLuanThamDinh, PhanTramThucTe);
CREATE INDEX IX_CTNT_DeTai  ON dbo.CT_PHIEUNGHIEMTHU (ID_DeTai) INCLUDE (KetLuanThamDinh);

CREATE INDEX IX_PHIEUDEXUAT_KVT     ON dbo.PHIEUDEXUAT (ID_KVT, NgayLap);
CREATE INDEX IX_PHIEUDANGKY_DonVi   ON dbo.PHIEUDANGKY (ID_DonVi, NgayLap);
CREATE INDEX IX_PHIEUTIENDO_KVT     ON dbo.PHIEUTIENDO (ID_KVT, Dot);
CREATE INDEX IX_PHIEUNGHIEMTHU_KVT  ON dbo.PHIEUNGHIEMTHU (ID_KVT);

CREATE INDEX IX_DETAI_NamHoc ON dbo.DETAI (ID_NamHoc);   -- đếm định mức R2

CREATE INDEX IX_NHATKY_ThoiGian  ON dbo.NHATKY (ThoiGian);
CREATE INDEX IX_NHATKY_NguoiDung ON dbo.NHATKY (ID_NguoiDung, ThoiGian);

CREATE INDEX IX_PHIEN_ConHieuLuc ON dbo.PHIEN_DANGNHAP (ID_NguoiDung) WHERE DaThuHoi = 0;

CREATE INDEX IX_KTTC_DeTai     ON dbo.KIEMTRATAICHO (ID_DeTai, Dot);
GO

/* =====================================================================
   7. TRIGGER
   Mã lỗi: 50001 nhật ký; 50002 R2 định mức hướng dẫn; 50003 R4 điểm tối thiểu
   ===================================================================== */

-- 7.1 NHATKY chỉ được ghi thêm (QĐ4)
CREATE TRIGGER dbo.TRG_NhatKy_KhongSuaXoa
ON dbo.NHATKY
INSTEAD OF UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;
    THROW 50001, N'Nhật ký hệ thống chỉ được ghi thêm, không được sửa hoặc xóa.', 1;
END;
GO

-- 7.2 Khóa tài khoản thì thu hồi ngay mọi phiên còn hiệu lực (QĐ4)
CREATE TRIGGER dbo.TRG_TaiKhoan_ThuHoiPhien
ON dbo.TAIKHOAN
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT UPDATE(BiKhoa) RETURN;

    UPDATE p
       SET p.DaThuHoi = 1
      FROM dbo.PHIEN_DANGNHAP AS p
      JOIN inserted AS i ON i.ID_NguoiDung = p.ID_NguoiDung
      JOIN deleted  AS d ON d.ID_NguoiDung = i.ID_NguoiDung
     WHERE i.BiKhoa = 1 AND d.BiKhoa = 0 AND p.DaThuHoi = 0;
END;
GO

-- 7.3 R2 — định mức hướng dẫn (Q13)
--   Đếm đề tài cùng năm học, cùng cán bộ hướng dẫn chính (bỏ khoảng trắng đầu/cuối,
--   không phân biệt hoa thường theo collation), có dòng đề xuất ChoThamDinh hoặc Dat.
--   Trigger chạy sau khi ghi dòng đề xuất nên đã tính cả các dòng của chính phiếu đó.
CREATE TRIGGER dbo.TRG_CTDeXuat_DinhMucHD
ON dbo.CT_PHIEUDEXUAT
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT (UPDATE(ID_DeTai) OR UPDATE(KetLuanThamDinh)) RETURN;

    DECLARE @CanBo NVARCHAR(1000), @NamHoc VARCHAR(9), @SoDeTai INT, @DinhMuc INT, @ThongBao NVARCHAR(2048);

    ;WITH CanKiem AS (
        SELECT DISTINCT d.ID_NamHoc, LTRIM(RTRIM(d.CanBoHD)) AS CanBo
          FROM inserted AS i
          JOIN dbo.DETAI AS d ON d.ID_DeTai = i.ID_DeTai
         WHERE i.KetLuanThamDinh IN ('ChoThamDinh', 'Dat')
    ), Dem AS (
        SELECT k.ID_NamHoc, k.CanBo, COUNT(*) AS SoDeTai
          FROM CanKiem AS k
          JOIN dbo.DETAI AS d ON d.ID_NamHoc = k.ID_NamHoc AND LTRIM(RTRIM(d.CanBoHD)) = k.CanBo
          JOIN dbo.CT_PHIEUDEXUAT AS c ON c.ID_DeTai = d.ID_DeTai
         WHERE c.KetLuanThamDinh IN ('ChoThamDinh', 'Dat')
         GROUP BY k.ID_NamHoc, k.CanBo
    )
    SELECT TOP (1) @CanBo = dm.CanBo, @NamHoc = dm.ID_NamHoc, @SoDeTai = dm.SoDeTai, @DinhMuc = n.SoDeTaiToiDaCBHD
      FROM Dem AS dm
      JOIN dbo.NAMHOC AS n ON n.ID_NamHoc = dm.ID_NamHoc
     WHERE dm.SoDeTai > n.SoDeTaiToiDaCBHD;

    IF @CanBo IS NOT NULL
    BEGIN
        SET @ThongBao = CONCAT(N'R2: Cán bộ hướng dẫn "', @CanBo, N'" sẽ hướng dẫn ', @SoDeTai,
                               N' đề tài trong năm học ', @NamHoc, N', vượt định mức ', @DinhMuc, N' đề tài/cán bộ.');
        THROW 50002, @ThongBao, 1;
    END;
END;
GO

-- 7.4 R2 — khi sửa cán bộ hướng dẫn hoặc năm học của đề tài đã có dòng đề xuất
CREATE TRIGGER dbo.TRG_DeTai_DinhMucHD
ON dbo.DETAI
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT (UPDATE(CanBoHD) OR UPDATE(ID_NamHoc)) RETURN;

    DECLARE @CanBo NVARCHAR(1000), @NamHoc VARCHAR(9), @SoDeTai INT, @DinhMuc INT, @ThongBao NVARCHAR(2048);

    ;WITH CanKiem AS (
        SELECT DISTINCT i.ID_NamHoc, LTRIM(RTRIM(i.CanBoHD)) AS CanBo
          FROM inserted AS i
          JOIN dbo.CT_PHIEUDEXUAT AS c ON c.ID_DeTai = i.ID_DeTai
         WHERE c.KetLuanThamDinh IN ('ChoThamDinh', 'Dat')
    ), Dem AS (
        SELECT k.ID_NamHoc, k.CanBo, COUNT(*) AS SoDeTai
          FROM CanKiem AS k
          JOIN dbo.DETAI AS d ON d.ID_NamHoc = k.ID_NamHoc AND LTRIM(RTRIM(d.CanBoHD)) = k.CanBo
          JOIN dbo.CT_PHIEUDEXUAT AS c ON c.ID_DeTai = d.ID_DeTai
         WHERE c.KetLuanThamDinh IN ('ChoThamDinh', 'Dat')
         GROUP BY k.ID_NamHoc, k.CanBo
    )
    SELECT TOP (1) @CanBo = dm.CanBo, @NamHoc = dm.ID_NamHoc, @SoDeTai = dm.SoDeTai, @DinhMuc = n.SoDeTaiToiDaCBHD
      FROM Dem AS dm
      JOIN dbo.NAMHOC AS n ON n.ID_NamHoc = dm.ID_NamHoc
     WHERE dm.SoDeTai > n.SoDeTaiToiDaCBHD;

    IF @CanBo IS NOT NULL
    BEGIN
        SET @ThongBao = CONCAT(N'R2: Cán bộ hướng dẫn "', @CanBo, N'" sẽ hướng dẫn ', @SoDeTai,
                               N' đề tài trong năm học ', @NamHoc, N', vượt định mức ', @DinhMuc, N' đề tài/cán bộ.');
        THROW 50002, @ThongBao, 1;
    END;
END;
GO

-- 7.5 R4 — điểm TBNH của học viên chủ trì không dưới mức tối thiểu của năm học (QĐ4)
CREATE TRIGGER dbo.TRG_CTDangKy_DiemToiThieu
ON dbo.CT_PHIEUDANGKY
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT (UPDATE(DiemTBNH) OR UPDATE(ID_DeTai)) RETURN;

    DECLARE @DeTai VARCHAR(20), @Diem DECIMAL(5,2), @NamHoc VARCHAR(9), @ToiThieu DECIMAL(4,2), @ThongBao NVARCHAR(2048);

    SELECT TOP (1) @DeTai = i.ID_DeTai, @Diem = i.DiemTBNH, @NamHoc = n.ID_NamHoc, @ToiThieu = n.DiemToiThieu
      FROM inserted AS i
      JOIN dbo.DETAI  AS d ON d.ID_DeTai = i.ID_DeTai
      JOIN dbo.NAMHOC AS n ON n.ID_NamHoc = d.ID_NamHoc
     WHERE i.DiemTBNH < n.DiemToiThieu;

    IF @DeTai IS NOT NULL
    BEGIN
        SET @ThongBao = CONCAT(N'R4: Điểm TBNH ', FORMAT(@Diem, 'N2', 'vi-VN'), N' của học viên chủ trì đề tài ', @DeTai,
                               N' thấp hơn mức tối thiểu ', FORMAT(@ToiThieu, 'N2', 'vi-VN'), N' của năm học ', @NamHoc, N'.');
        THROW 50003, @ThongBao, 1;
    END;
END;
GO

/* =====================================================================
   8. VIEW
   ===================================================================== */

-- 8.1 Trạng thái đề tài suy ra từ kết luận thẩm định của phiếu mới nhất (QĐ3, Q23, Q24)
--   Thứ bậc giai đoạn: Đề xuất 1 < Đăng ký 2 < Tiến độ đợt 1 = 3 < Tiến độ đợt 2 = 4 < Nghiệm thu 5.
--   Cùng thứ bậc: lấy NgayLap mới hơn, rồi mã phiếu lớn hơn.
--   Đăng ký Dat: có dòng KEHOACHTIENDO -> "Đang thực hiện"; chưa có -> "Đăng ký đạt - chờ cập nhật".
CREATE VIEW dbo.vw_TrangThaiDeTai
AS
WITH PhieuCuaDeTai AS (
    SELECT c.ID_DeTai, 1 AS ThuBac, N'Đề xuất' AS GiaiDoan, CAST(NULL AS TINYINT) AS Dot,
           p.ID_PhieuDX AS ID_Phieu, p.NgayLap, c.KetLuanThamDinh
      FROM dbo.CT_PHIEUDEXUAT AS c JOIN dbo.PHIEUDEXUAT AS p ON p.ID_PhieuDX = c.ID_PhieuDX
    UNION ALL
    SELECT c.ID_DeTai, 2, N'Đăng ký', NULL,
           p.ID_PhieuDK, p.NgayLap, c.KetLuanThamDinh
      FROM dbo.CT_PHIEUDANGKY AS c JOIN dbo.PHIEUDANGKY AS p ON p.ID_PhieuDK = c.ID_PhieuDK
    UNION ALL
    SELECT c.ID_DeTai, 2 + p.Dot, N'Tiến độ', p.Dot,
           p.ID_PhieuTD, p.NgayLap, c.KetLuanThamDinh
      FROM dbo.CT_PHIEUTIENDO AS c JOIN dbo.PHIEUTIENDO AS p ON p.ID_PhieuTD = c.ID_PhieuTD
    UNION ALL
    SELECT c.ID_DeTai, 5, N'Nghiệm thu', NULL,
           p.ID_PhieuNT, p.NgayLap, c.KetLuanThamDinh
      FROM dbo.CT_PHIEUNGHIEMTHU AS c JOIN dbo.PHIEUNGHIEMTHU AS p ON p.ID_PhieuNT = c.ID_PhieuNT
), XepHang AS (
    SELECT *, ROW_NUMBER() OVER (PARTITION BY ID_DeTai ORDER BY ThuBac DESC, NgayLap DESC, ID_Phieu DESC) AS STT
      FROM PhieuCuaDeTai
)
SELECT d.ID_DeTai,
       d.TenDeTai,
       d.ID_NamHoc,
       d.CanBoHD,
       pdx.ID_KVT,
       pdx.TenKVT,
       m.GiaiDoan,
       m.Dot,
       m.ID_Phieu  AS ID_PhieuMoiNhat,
       m.NgayLap   AS NgayLapPhieuMoiNhat,
       m.KetLuanThamDinh,
       CASE
           WHEN m.ID_DeTai IS NULL THEN N'Chưa có phiếu đề xuất'
           WHEN m.ThuBac = 1 AND m.KetLuanThamDinh = 'ChoThamDinh' THEN N'Chờ thẩm định đề xuất'
           WHEN m.ThuBac = 1 AND m.KetLuanThamDinh = 'Dat'         THEN N'Đã duyệt (trong danh mục)'
           WHEN m.ThuBac = 1                                       THEN N'Đề xuất không đạt'
           WHEN m.ThuBac = 2 AND m.KetLuanThamDinh = 'ChoThamDinh' THEN N'Chờ thẩm định đăng ký'
           WHEN m.ThuBac = 2 AND m.KetLuanThamDinh = 'KhongDat'    THEN N'Đăng ký không đạt'
           WHEN m.ThuBac = 2 AND EXISTS (SELECT 1 FROM dbo.KEHOACHTIENDO AS k WHERE k.ID_DeTai = d.ID_DeTai)
                                                                   THEN N'Đang thực hiện'
           WHEN m.ThuBac = 2                                       THEN N'Đăng ký đạt - chờ cập nhật'
           WHEN m.ThuBac IN (3, 4) AND m.KetLuanThamDinh = 'ChoThamDinh'
                THEN CONCAT(N'Chờ thẩm định tiến độ đợt ', m.Dot)
           WHEN m.ThuBac IN (3, 4) AND m.KetLuanThamDinh = 'Dat'
                THEN CONCAT(N'Đang thực hiện - tiến độ đợt ', m.Dot, N' đạt')
           WHEN m.ThuBac IN (3, 4)
                THEN CONCAT(N'Đang thực hiện - tiến độ đợt ', m.Dot, N' không đạt')
           WHEN m.KetLuanThamDinh = 'ChoThamDinh'                  THEN N'Chờ thẩm định nghiệm thu'
           WHEN m.KetLuanThamDinh = 'Dat'                          THEN N'Đã nghiệm thu'
           ELSE                                                         N'Nghiệm thu không đạt'
       END AS TrangThai
  FROM dbo.DETAI AS d
  LEFT JOIN XepHang AS m ON m.ID_DeTai = d.ID_DeTai AND m.STT = 1
  LEFT JOIN dbo.CT_PHIEUDEXUAT AS cdx ON cdx.ID_DeTai = d.ID_DeTai
  LEFT JOIN dbo.PHIEUDEXUAT    AS pdx ON pdx.ID_PhieuDX = cdx.ID_PhieuDX;
GO

-- 8.2 Độ lệch kế hoạch – thực tế và mức cảnh báo (Q21, ngưỡng đặt trực tiếp trong view)
--   Mỗi dòng KEHOACHTIENDO nối NGOÀI với phiếu tiến độ mới nhất cùng đề tài, cùng đợt,
--   nên đề tài chưa nộp phiếu vẫn xuất hiện.
--   DoLech = PhanTramKeHoach - PhanTramThucTe (điểm %). "Quá hạn" = hôm nay > HanNop.
--     Đỏ          : quá hạn chưa nộp phiếu, hoặc DoLech >= 20
--     Vàng        : 10 <= DoLech < 20, hoặc nộp sau hạn
--     Xanh        : DoLech < 10 và nộp đúng hạn (gồm đạt/vượt kế hoạch và lệch dưới 10 điểm %)
--     Chưa đến hạn: chưa nộp phiếu và chưa quá hạn
CREATE VIEW dbo.vw_DoLechTienDo
AS
WITH PhieuMoiNhat AS (
    SELECT c.ID_DeTai, p.Dot, p.ID_PhieuTD, p.NgayLap, c.PhanTramThucTe, c.KetLuanThamDinh,
           ROW_NUMBER() OVER (PARTITION BY c.ID_DeTai, p.Dot ORDER BY p.NgayLap DESC, p.ID_PhieuTD DESC) AS STT
      FROM dbo.CT_PHIEUTIENDO AS c
      JOIN dbo.PHIEUTIENDO AS p ON p.ID_PhieuTD = c.ID_PhieuTD
), Goc AS (
    SELECT k.ID_DeTai, d.TenDeTai, d.ID_NamHoc, d.CanBoHD, pdx.ID_KVT,
           k.Dot, k.HanNop, k.PhanTramKeHoach,
           pm.ID_PhieuTD, pm.NgayLap AS NgayNop, pm.PhanTramThucTe, pm.KetLuanThamDinh,
           k.PhanTramKeHoach - pm.PhanTramThucTe AS DoLech,
           CASE WHEN CAST(GETDATE() AS DATE) > k.HanNop THEN 1 ELSE 0 END AS DaQuaHan
      FROM dbo.KEHOACHTIENDO AS k
      JOIN dbo.DETAI AS d ON d.ID_DeTai = k.ID_DeTai
      LEFT JOIN dbo.CT_PHIEUDEXUAT AS cdx ON cdx.ID_DeTai = k.ID_DeTai
      LEFT JOIN dbo.PHIEUDEXUAT    AS pdx ON pdx.ID_PhieuDX = cdx.ID_PhieuDX
      LEFT JOIN PhieuMoiNhat AS pm ON pm.ID_DeTai = k.ID_DeTai AND pm.Dot = k.Dot AND pm.STT = 1
)
SELECT ID_DeTai, TenDeTai, ID_NamHoc, CanBoHD, ID_KVT, Dot, HanNop, PhanTramKeHoach,
       ID_PhieuTD, NgayNop, PhanTramThucTe, KetLuanThamDinh, DoLech,
       CASE
           WHEN ID_PhieuTD IS NULL AND DaQuaHan = 1 THEN N'Đỏ'
           WHEN ID_PhieuTD IS NULL                  THEN N'Chưa đến hạn'
           WHEN DoLech >= 20                        THEN N'Đỏ'
           WHEN DoLech >= 10 OR NgayNop > HanNop    THEN N'Vàng'
           ELSE                                          N'Xanh'
       END AS MucCanhBao,
       CASE
           WHEN ID_PhieuTD IS NULL AND DaQuaHan = 1 THEN N'Quá hạn chưa nộp phiếu'
           WHEN ID_PhieuTD IS NULL                  THEN N'Chưa tới hạn nộp'
           WHEN DoLech >= 20                        THEN CONCAT(N'Thấp hơn kế hoạch ', FORMAT(DoLech, '0.##'), N' điểm %')
           WHEN DoLech >= 10                        THEN CONCAT(N'Thấp hơn kế hoạch ', FORMAT(DoLech, '0.##'), N' điểm %')
           WHEN NgayNop > HanNop                    THEN N'Nộp sau hạn'
           WHEN DoLech <= 0                         THEN N'Đạt hoặc vượt kế hoạch, đúng hạn'
           ELSE CONCAT(N'Thấp hơn kế hoạch ', FORMAT(DoLech, '0.##'), N' điểm % (dưới 10), đúng hạn')
       END AS LyDo
  FROM Goc;
GO

PRINT N'Đã tạo xong lược đồ QL_DeTai_NCKH_Nhom13.';
GO
