/* =====================================================================
   02_seed.sql — Dữ liệu giả lập cho QL_DeTai_NCKH_Nhom13
   Chạy sau 01_schema.sql:
     sqlcmd -S "(localdb)\MSSQLLocalDB" -E -I -b -f 65001 -i 02_seed.sql

   NGUỒN VÀ GIẢ ĐỊNH:
   - TOÀN BỘ tên người, tên khoa/đơn vị, tên đề tài trong tệp này là GIẢ LẬP,
     không phải người hay đơn vị thật.
     + Tên khoa/viện, tiểu đoàn, thủ trưởng, 4 tài khoản (họ tên, chức vụ), cán
       bộ hướng dẫn, bộ môn và 10 học viên năm học 2026-2027 (HV260101–105,
       HV260201–205; mỗi dòng đăng ký 1 học viên): theo danh sách nhóm đưa ở bước
       đối chiếu lại quy trình.
     + Cán bộ hướng dẫn thứ 3 của Khoa Vô tuyến điện tử (ThS Võ Văn Khánh) và họ
       tên học viên năm học 2025-2026: Claude tự đặt, được nhóm cho phép.
     + Tên đề tài, mục tiêu, nội dung, sản phẩm, nhận xét: Claude viết theo yêu
       cầu của nhóm (chuyên ngành CNTT cho KA, Vô tuyến điện tử cho KB).
   - Mô hình tài khoản: BP1 (N1) và BP2 (N2) đều thuộc Ban QLKHQS; Khoa/Viện và
     Tiểu đoàn là môi trường ngoài gửi hồ sơ lên. TAIKHOAN không gắn phạm vi;
     Khoa/Viện (ID_KVT) hoặc Tiểu đoàn (ID_DonVi) trên phiếu là nơi gửi hồ sơ,
     do BP1 chọn khi lập phiếu. Chỉ có 4 tài khoản mẫu (TK01–TK04).
   - Giữ nguyên mọi mã (KA, KB, TD1, TD2, 25.*, 26.*, mã phiếu), ngày tháng, điểm
     số, phần trăm so với bản trước, nên 3 mức cảnh báo không đổi.
   - Mật khẩu chung 123456, lưu PBKDF2-SHA256, 100.000 vòng, muối 16 byte riêng
     từng tài khoản (đã đối chiếu chéo với Rfc2898DeriveBytes của .NET).
   - Năm học 2026-2027: định mức HD 3, thành viên tối đa 3, điểm tối thiểu 7,00
     (theo prompt). Các mốc hạn và kế hoạch 60%/100% là GIẢ ĐỊNH.
     Hạn đề xuất và hạn đăng ký 2026-2027 đặt 31/12/2026 để demo ngày 07/12/2026
     vẫn lập phiếu được (nhóm chốt ở Bước 4).
     HanTienDoDot1 2026-2027 đặt 20/12/2026 để kế hoạch sinh mới khi demo (TH5)
     ở mức "Chưa đến hạn"; các dòng KEHOACHTIENDO nạp sẵn dưới đây vẫn giữ
     hạn đợt 1 là 05/12/2026 để cảnh báo Đỏ/Vàng (TH6) không đổi (nhóm chốt ở Bước 5).
   - Năm học 2025-2026 (đã kết thúc) thêm vào để có dữ liệu nghiệm thu, vì
     NgayLap không được vượt ngày hiện tại (07/12/2026).
   - CAUHINH_NHATKY: MucGhi = DayDu, SoNgayLuu = 365, GhiTruyXuat = 1 (nhóm chốt).
   - Không nạp LICHSU_SAOLUU, PHIEN_DANGNHAP, NHATKY (sinh khi chạy chương trình).
   ===================================================================== */
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET XACT_ABORT ON;
GO
USE [QL_DeTai_NCKH_Nhom13];
GO

BEGIN TRANSACTION;

/* ---------- 1. Danh mục ---------- */
INSERT INTO dbo.KHOAVIENTRUNGTAM (ID_KVT, TenKVT, ThuTruongKVT) VALUES
 ('KA', N'Viện Công nghệ thông tin và Truyền thông', N'PGS.TS Trần Quốc Hùng'),
 ('KB', N'Khoa Vô tuyến điện tử',                    N'TS Lê Minh Đức');

INSERT INTO dbo.DONVI (ID_DonVi, TenDonVi, ThuTruongDV) VALUES
 ('TD1', N'Tiểu đoàn 1', N'Thiếu tá Phạm Văn Cường'),
 ('TD2', N'Tiểu đoàn 2', N'Thiếu tá Vũ Quang Hải');

/* ---------- 2. Nhóm người dùng, tài khoản ---------- */
INSERT INTO dbo.NHOMND (ID_Nhom, TenNhom, MoTa) VALUES
 ('N1', N'Quản lý hành chính',       N'BP1 – Bộ phận hành chính Ban QLKHQS: lập 4 loại phiếu theo hồ sơ Khoa/Viện, Tiểu đoàn gửi lên; tra cứu, cảnh báo, báo cáo toàn Học viện'),
 ('N2', N'Quản lý vòng đời đề tài',  N'BP2 – Bộ phận quản lý đề tài Ban QLKHQS: thẩm định 4 loại phiếu, cập nhật đăng ký, kiểm tra tại chỗ'),
 ('N3', N'Quản trị hệ thống',        N'Tài khoản, phân quyền, phiên, danh mục, nhật ký, sao lưu');

-- Không gắn phạm vi Khoa/Đơn vị: quyền chỉ phân theo nhóm N1/N2/N3.
INSERT INTO dbo.TAIKHOAN (ID_NguoiDung, TenDangNhap, MatKhauBam, HoTen, SDT, ChucVu, BiKhoa, LanSaiDangNhap, NgayDoiMatKhau) VALUES
 ('TK01', 'quantri',       'PBKDF2$100000$Gdr+zqVIycUOhavL59V+Ug==$aHTX4TO4I9rrr/5q43dh1xQRk42YlkGH6noezv+MW1g=', N'Đại úy Phan Đức Long',     NULL, N'Quản trị hệ thống',                            0, 0, '2026-12-01T08:00:00'),
 ('TK02', 'bp2.thamdinh',  'PBKDF2$100000$u+SUhTxY1zjGpWuT5VfPUw==$lj9qLpur7Ccn2aHQ2aEFdiDBxN3JwteWZczoU33Tq+4=', N'Thiếu tá Ngô Quang Vinh',  NULL, N'Cán bộ quản lý đề tài BP2 – Ban QLKHQS',       0, 0, '2026-12-01T08:00:00'),
 ('TK03', 'bp1.hanhchinh', 'PBKDF2$100000$zRibJMt0MDzO8TMuXJiugA==$TRZ/etCRqeU+/bxo57c46A+0jGb9T7+8PUhRqXX+os4=', N'Đại úy Nguyễn Văn Thắng',  NULL, N'Trợ lý hành chính BP1 – Ban QLKHQS',           0, 0, '2026-12-01T08:00:00'),
 ('TK04', 'bp1.troly2',    'PBKDF2$100000$HBXKrVBFOBZQGn4ENxSWKw==$9ud2/vYw8Joy7vp9ePKP+2E30TWOtaKEomRFoj5yH9Y=', N'Thượng úy Đỗ Thị Lan Anh', NULL, N'Trợ lý hành chính BP1 – Ban QLKHQS',           0, 0, '2026-12-01T08:00:00');

INSERT INTO dbo.TAIKHOAN_NHOM (ID_NguoiDung, ID_Nhom, NgayCap, ID_NguoiCap) VALUES
 ('TK01', 'N3', '2026-12-01T08:00:00', 'TK01'),
 ('TK02', 'N2', '2026-12-01T08:00:00', 'TK01'),
 ('TK03', 'N1', '2026-12-01T08:00:00', 'TK01'),
 ('TK04', 'N1', '2026-12-01T08:00:00', 'TK01');

/* ---------- 2.1. Cấu hình nhật ký (nhóm chốt) ---------- */
INSERT INTO dbo.CAUHINH_NHATKY (MaCauHinh, GiaTri, NgayCapNhat, ID_NguoiCapNhat) VALUES
 ('MucGhi',      N'DayDu', '2026-12-01T08:00:00', 'TK01'),
 ('SoNgayLuu',   N'365',   '2026-12-01T08:00:00', 'TK01'),
 ('GhiTruyXuat', N'1',     '2026-12-01T08:00:00', 'TK01');

/* ---------- 3. Năm học ---------- */
INSERT INTO dbo.NAMHOC (ID_NamHoc, NgayBatDau, NgayKetThuc, HanDeXuat, HanDangKy, SoDeTaiToiDaCBHD, SoThanhVienToiDa, DiemToiThieu,
                        KeHoachDot1, KeHoachDot2, HanTienDoDot1, HanTienDoDot2, HanNghiemThu, DangMo) VALUES
 ('2025-2026', '2025-09-01', '2026-08-31', '2025-06-30', '2025-11-15', 3, 3, 7.00, 60, 100, '2025-12-05', '2026-03-31', '2026-06-30', 0),
 ('2026-2027', '2026-09-01', '2027-08-31', '2026-12-31', '2026-12-31', 3, 3, 7.00, 60, 100, '2026-12-20', '2027-03-31', '2027-06-30', 1);

/* =====================================================================
   4. NĂM HỌC 2025-2026 — 3 đề tài đi hết vòng đời tới nghiệm thu
   ===================================================================== */
INSERT INTO dbo.DETAI (ID_DeTai, TenDeTai, MucTieu, NoiDungNC, SanPhamDuKien, CanBoHD, BoMon, YeuCau, ID_NamHoc) VALUES
 ('25.KA.01', N'Xây dựng hệ thống thư viện số phục vụ học viên trên nền tảng web',
   N'Số hóa và quản lý tập trung giáo trình, tài liệu tham khảo; hỗ trợ học viên tra cứu, mượn đọc tài liệu điện tử thuận tiện.',
   N'Khảo sát quy trình quản lý tài liệu hiện có; phân tích, thiết kế cơ sở dữ liệu; xây dựng chức năng biên mục, tìm kiếm toàn văn, phân quyền người đọc; thử nghiệm với bộ tài liệu mẫu.',
   N'Phần mềm thư viện số chạy trên trình duyệt; tài liệu phân tích thiết kế; báo cáo tổng kết đề tài.',
   N'TS Nguyễn Văn Minh', N'Hệ thống thông tin', NULL, '2025-2026'),
 ('25.KA.02', N'Ứng dụng kho dữ liệu và OLAP trong phân tích kết quả học tập của học viên',
   N'Tổ chức dữ liệu điểm nhiều học kỳ thành kho dữ liệu để phân tích kết quả học tập theo môn, lớp và khóa học.',
   N'Tìm hiểu mô hình kho dữ liệu hình sao; xây dựng quy trình trích xuất, biến đổi, nạp dữ liệu (ETL) từ dữ liệu điểm mẫu; xây dựng khối dữ liệu OLAP và các báo cáo phân tích.',
   N'Kho dữ liệu thử nghiệm; bộ báo cáo phân tích đa chiều; báo cáo tổng kết đề tài.',
   N'TS Nguyễn Văn Minh', N'Hệ thống thông tin', NULL, '2025-2026'),
 ('25.KB.01', N'Thiết kế bộ lọc số FIR trên FPGA cho khối trung tần của máy thu đổi tần',
   N'Thiết kế, mô phỏng và hiện thực bộ lọc số FIR trên FPGA, đáp ứng yêu cầu chọn lọc tần số của khối trung tần.',
   N'Tổng quan các phương pháp thiết kế bộ lọc FIR; tính toán hệ số bằng MATLAB; mô tả phần cứng bằng VHDL; mô phỏng và kiểm thử trên kit FPGA.',
   N'Mã nguồn VHDL bộ lọc; kết quả mô phỏng và đo kiểm trên kit; báo cáo tổng kết đề tài.',
   N'TS Lý Thanh Tùng', N'Xử lý tín hiệu', NULL, '2025-2026');

INSERT INTO dbo.PHIEUDEXUAT (ID_PhieuDX, NgayLap, ID_KVT, TenKVT, ID_NguoiDung, TenNguoiDung) VALUES
 ('DX-2025-001', '2025-06-20', 'KA', N'Viện Công nghệ thông tin và Truyền thông', 'TK03', N'Đại úy Nguyễn Văn Thắng'),
 ('DX-2025-002', '2025-06-24', 'KB', N'Khoa Vô tuyến điện tử',                    'TK04', N'Thượng úy Đỗ Thị Lan Anh');
INSERT INTO dbo.CT_PHIEUDEXUAT (ID_PhieuDX, ID_DeTai, KetLuanThamDinh, NhanXetThamDinh) VALUES
 ('DX-2025-001', '25.KA.01', 'Dat', N'Đề tài có tính ứng dụng cao, phạm vi phù hợp với thời gian thực hiện.'),
 ('DX-2025-001', '25.KA.02', 'Dat', N'Mục tiêu rõ ràng; cần chuẩn bị sớm nguồn dữ liệu điểm mẫu.'),
 ('DX-2025-002', '25.KB.01', 'Dat', N'Nội dung phù hợp chuyên ngành, có điều kiện thực nghiệm trên kit FPGA.');

INSERT INTO dbo.PHIEUDANGKY (ID_PhieuDK, NgayLap, ID_DonVi, ID_NguoiDung, TenNguoiDung) VALUES
 ('DK-2025-001', '2025-11-10', 'TD1', 'TK03', N'Đại úy Nguyễn Văn Thắng'),
 ('DK-2025-002', '2025-11-11', 'TD2', 'TK04', N'Thượng úy Đỗ Thị Lan Anh');
INSERT INTO dbo.CT_PHIEUDANGKY (ID_PhieuDK, ID_DeTai, ID_DonVi, HocVien, DiemTBNH, KetLuanThamDinh, NhanXetThamDinh) VALUES
 ('DK-2025-001', '25.KA.01', 'TD1', N'HV250101 - Nguyễn Hoàng Anh, HV250102 - Trần Văn Khải', 8.10, 'Dat', N'Nhóm học viên có kết quả học tập tốt, đủ điều kiện thực hiện.'),
 ('DK-2025-001', '25.KA.02', 'TD1', N'HV250103 - Lê Văn Hiếu',                              7.35, 'Dat', N'Đủ điều kiện điểm học tập theo quy định.'),
 ('DK-2025-002', '25.KB.01', 'TD2', N'HV250201 - Phạm Quốc Việt, HV250202 - Đinh Công Thành', 7.60, 'Dat', N'Đủ điều kiện; học viên đã học học phần Xử lý tín hiệu số.');

INSERT INTO dbo.KEHOACHTIENDO (ID_DeTai, Dot, HanNop, PhanTramKeHoach) VALUES
 ('25.KA.01', 1, '2025-12-05', 60), ('25.KA.01', 2, '2026-03-31', 100),
 ('25.KA.02', 1, '2025-12-05', 60), ('25.KA.02', 2, '2026-03-31', 100),
 ('25.KB.01', 1, '2025-12-05', 60), ('25.KB.01', 2, '2026-03-31', 100);

INSERT INTO dbo.PHIEUTIENDO (ID_PhieuTD, NgayLap, ID_KVT, ID_NguoiDung, TenNguoiDung, Dot) VALUES
 ('TD-2025-001', '2025-12-01', 'KA', 'TK03', N'Đại úy Nguyễn Văn Thắng',  1),
 ('TD-2025-002', '2025-12-02', 'KB', 'TK04', N'Thượng úy Đỗ Thị Lan Anh', 1),
 ('TD-2025-003', '2026-03-25', 'KA', 'TK03', N'Đại úy Nguyễn Văn Thắng',  2),
 ('TD-2025-004', '2026-03-28', 'KB', 'TK04', N'Thượng úy Đỗ Thị Lan Anh', 2);
INSERT INTO dbo.CT_PHIEUTIENDO (ID_PhieuTD, ID_DeTai, KetQuaTienDo, GhiChu, PhanTramThucTe, KetLuanThamDinh, NhanXetThamDinh) VALUES
 ('TD-2025-001', '25.KA.01', NULL, NULL,  65, 'Dat', N'Đã hoàn thành phân tích, thiết kế cơ sở dữ liệu; tiến độ vượt kế hoạch.'),
 ('TD-2025-001', '25.KA.02', NULL, NULL,  60, 'Dat', N'Đạt đúng kế hoạch đợt 1.'),
 ('TD-2025-002', '25.KB.01', NULL, NULL,  62, 'Dat', N'Đã hoàn thành tính toán hệ số và mô phỏng bộ lọc trên MATLAB.'),
 ('TD-2025-003', '25.KA.01', NULL, NULL, 100, 'Dat', N'Phần mềm đã hoàn thiện, chạy thử ổn định.'),
 ('TD-2025-003', '25.KA.02', NULL, NULL,  85, 'Dat', N'Còn thiếu một số báo cáo phân tích; đề nghị hoàn thiện trước nghiệm thu.'),
 ('TD-2025-004', '25.KB.01', NULL, NULL, 100, 'Dat', N'Đã hiện thực trên kit FPGA, kết quả đo kiểm đạt yêu cầu.');

INSERT INTO dbo.PHIEUNGHIEMTHU (ID_PhieuNT, NgayLap, ID_KVT, ID_NguoiDung, TenNguoiDung) VALUES
 ('NT-2025-001', '2026-06-20', 'KA', 'TK03', N'Đại úy Nguyễn Văn Thắng'),
 ('NT-2025-002', '2026-06-22', 'KB', 'TK04', N'Thượng úy Đỗ Thị Lan Anh');
INSERT INTO dbo.CT_PHIEUNGHIEMTHU (ID_PhieuNT, ID_DeTai, KetQuaNghiemThu, GhiChu, DiemTrungBinh, KetLuanThamDinh, NhanXetThamDinh) VALUES
 ('NT-2025-001', '25.KA.01', NULL, NULL, 8.25, 'Dat',         N'Sản phẩm hoàn chỉnh, có khả năng triển khai thử tại thư viện; báo cáo trình bày tốt.'),
 ('NT-2025-001', '25.KA.02', NULL, NULL, 4.50, 'KhongDat',    N'Kho dữ liệu chưa hoàn thiện, các báo cáo phân tích chưa khai thác được dữ liệu thực nghiệm; chưa đáp ứng mục tiêu đề ra.'),
 ('NT-2025-002', '25.KB.01', NULL, NULL, 7.10, 'ChoThamDinh', NULL);

/* =====================================================================
   5. NĂM HỌC 2026-2027 — đang triển khai, phủ các trạng thái và mức cảnh báo
      Số đề tài tính định mức R2 (đề xuất Đạt hoặc Chờ thẩm định):
      TS Nguyễn Văn Minh 3 (= định mức) | TS Phạm Thị Thu Hà 1 (+ 26.KA.05 bị từ chối, không tính)
      ThS Đặng Quốc Bảo 1 | TS Lý Thanh Tùng 3 | ThS Trịnh Hoàng Long 3 | ThS Võ Văn Khánh 1
   ===================================================================== */
INSERT INTO dbo.DETAI (ID_DeTai, TenDeTai, MucTieu, NoiDungNC, SanPhamDuKien, CanBoHD, BoMon, YeuCau, ID_NamHoc) VALUES
 ('26.KA.01', N'Xây dựng hệ thống quản lý trang thiết bị phòng thí nghiệm trên nền tảng web',
   N'Quản lý tập trung danh mục, tình trạng, lịch sử sử dụng và bảo dưỡng trang thiết bị của các phòng thí nghiệm.',
   N'Khảo sát nghiệp vụ quản lý thiết bị; phân tích, thiết kế hệ thống theo hướng đối tượng; xây dựng chức năng mượn trả, lập lịch bảo dưỡng, thống kê; triển khai thử nghiệm.',
   N'Phần mềm quản lý trang thiết bị; tài liệu hướng dẫn sử dụng; báo cáo tổng kết đề tài.',
   N'TS Nguyễn Văn Minh', N'Hệ thống thông tin', NULL, '2026-2027'),
 ('26.KA.02', N'Ứng dụng học máy dự báo kết quả học tập của học viên từ dữ liệu điểm quá trình',
   N'Xây dựng mô hình dự báo sớm học viên có nguy cơ kết quả học tập thấp để hỗ trợ cố vấn học tập.',
   N'Thu thập, tiền xử lý dữ liệu điểm quá trình mẫu; thử nghiệm các mô hình cây quyết định, rừng ngẫu nhiên, hồi quy logistic; đánh giá và so sánh độ chính xác.',
   N'Bộ dữ liệu đã tiền xử lý; mô hình dự báo; báo cáo đánh giá và tổng kết đề tài.',
   N'TS Nguyễn Văn Minh', N'Hệ thống thông tin', NULL, '2026-2027'),
 ('26.KA.03', N'Xây dựng cổng thông tin tra cứu quy chế đào tạo có tìm kiếm toàn văn',
   N'Giúp học viên tra cứu nhanh, chính xác các quy chế, quy định đào tạo đang có hiệu lực.',
   N'Tìm hiểu kỹ thuật đánh chỉ mục và tìm kiếm toàn văn tiếng Việt; thiết kế cơ sở dữ liệu văn bản; xây dựng giao diện tra cứu và chức năng cập nhật văn bản.',
   N'Cổng thông tin tra cứu chạy thử nghiệm; báo cáo tổng kết đề tài.',
   N'TS Nguyễn Văn Minh', N'Hệ thống thông tin', NULL, '2026-2027'),
 ('26.KA.04', N'Xây dựng ứng dụng di động hỗ trợ học viên theo dõi lịch học và lịch thi',
   N'Cung cấp cho học viên ứng dụng di động xem lịch học, lịch thi và nhận thông báo thay đổi kịp thời.',
   N'Phân tích yêu cầu; thiết kế kiến trúc ứng dụng và dịch vụ API; lập trình ứng dụng đa nền tảng; kiểm thử chức năng và hiệu năng.',
   N'Ứng dụng di động bản thử nghiệm; mã nguồn và tài liệu kỹ thuật; báo cáo tổng kết đề tài.',
   N'TS Phạm Thị Thu Hà', N'Công nghệ phần mềm', NULL, '2026-2027'),
 ('26.KA.05', N'Phát triển trò chơi giáo dục trên điện thoại cho học phần Tin học đại cương',
   N'Tạo công cụ ôn tập kiến thức Tin học đại cương dưới hình thức trò chơi.',
   N'Thiết kế kịch bản trò chơi và ngân hàng câu hỏi; lập trình trò chơi trên điện thoại; thử nghiệm với nhóm học viên.',
   N'Trò chơi giáo dục bản thử nghiệm; báo cáo tổng kết đề tài.',
   N'TS Phạm Thị Thu Hà', N'Công nghệ phần mềm', NULL, '2026-2027'),
 ('26.KA.06', N'Nghiên cứu phát hiện mã độc trên thiết bị Android bằng phương pháp học máy',
   N'Đề xuất mô hình học máy phát hiện ứng dụng Android độc hại dựa trên đặc trưng tĩnh.',
   N'Tổng quan các kỹ thuật phân tích mã độc Android; trích xuất đặc trưng quyền truy cập và lời gọi API từ bộ dữ liệu công khai; huấn luyện, đánh giá các mô hình phân lớp.',
   N'Bộ công cụ trích xuất đặc trưng; mô hình phát hiện mã độc; báo cáo tổng kết đề tài.',
   N'ThS Đặng Quốc Bảo', N'An toàn thông tin', NULL, '2026-2027'),
 ('26.KB.01', N'Ứng dụng biến đổi Wavelet trong khử nhiễu tín hiệu âm thanh',
   N'Nâng cao chất lượng tín hiệu âm thanh bị nhiễu bằng phương pháp ngưỡng hóa hệ số Wavelet.',
   N'Tổng quan biến đổi Wavelet rời rạc; khảo sát các hàm ngưỡng và họ Wavelet; mô phỏng trên MATLAB; đánh giá bằng tỉ số tín hiệu trên nhiễu.',
   N'Chương trình mô phỏng khử nhiễu; báo cáo so sánh kết quả; báo cáo tổng kết đề tài.',
   N'TS Lý Thanh Tùng', N'Xử lý tín hiệu', NULL, '2026-2027'),
 ('26.KB.02', N'Nhận dạng tín hiệu điều chế số bằng mạng nơ-ron tích chập',
   N'Tự động phân loại các kiểu điều chế số phổ biến từ mẫu tín hiệu thu được.',
   N'Tạo bộ dữ liệu tín hiệu BPSK, QPSK, 16-QAM có nhiễu bằng mô phỏng; thiết kế, huấn luyện mạng nơ-ron tích chập; đánh giá độ chính xác theo tỉ số tín hiệu trên nhiễu.',
   N'Bộ dữ liệu mô phỏng; mô hình nhận dạng; báo cáo tổng kết đề tài.',
   N'TS Lý Thanh Tùng', N'Xử lý tín hiệu', NULL, '2026-2027'),
 ('26.KB.03', N'Ước lượng hướng sóng tới bằng mảng anten tuyến tính sử dụng thuật toán MUSIC',
   N'Mô phỏng và đánh giá độ chính xác của thuật toán MUSIC khi ước lượng hướng sóng tới.',
   N'Xây dựng mô hình tín hiệu thu trên mảng anten tuyến tính đồng nhất; cài đặt thuật toán MUSIC; khảo sát ảnh hưởng của số phần tử anten, số mẫu và nhiễu.',
   N'Chương trình mô phỏng; báo cáo đánh giá; báo cáo tổng kết đề tài.',
   N'TS Lý Thanh Tùng', N'Xử lý tín hiệu', NULL, '2026-2027'),
 ('26.KB.04', N'Thiết kế anten vi dải băng kép cho thiết bị thu phát Wi-Fi 2,4/5 GHz',
   N'Thiết kế anten vi dải nhỏ gọn hoạt động đồng thời ở hai băng tần Wi-Fi 2,4 GHz và 5 GHz.',
   N'Tính toán kích thước sơ bộ; mô phỏng, tối ưu bằng phần mềm mô phỏng điện từ; chế tạo mẫu và đo hệ số phản xạ, đồ thị bức xạ.',
   N'Mẫu anten chế tạo; kết quả mô phỏng và đo kiểm; báo cáo tổng kết đề tài.',
   N'ThS Trịnh Hoàng Long', N'Kỹ thuật thông tin vô tuyến', NULL, '2026-2027'),
 ('26.KB.05', N'Mô phỏng và đánh giá hiệu năng hệ thống OFDM trên kênh pha đinh Rayleigh',
   N'Đánh giá tỉ lệ lỗi bit của hệ thống OFDM với các phương pháp điều chế và ước lượng kênh khác nhau.',
   N'Xây dựng mô hình hệ thống OFDM; mô phỏng kênh pha đinh Rayleigh đa đường; cài đặt ước lượng kênh LS, MMSE; so sánh tỉ lệ lỗi bit.',
   N'Chương trình mô phỏng; bộ đồ thị đánh giá hiệu năng; báo cáo tổng kết đề tài.',
   N'ThS Trịnh Hoàng Long', N'Kỹ thuật thông tin vô tuyến', NULL, '2026-2027'),
 ('26.KB.06', N'Xây dựng mô hình thực nghiệm truyền dữ liệu LoRa cho mạng cảm biến môi trường',
   N'Đánh giá khả năng truyền dữ liệu cảm biến nhiệt độ, độ ẩm bằng công nghệ LoRa trong khuôn viên.',
   N'Tìm hiểu kỹ thuật điều chế LoRa; lắp ráp nút cảm biến và cổng thu; đo cự ly, tỉ lệ mất gói theo các hệ số trải phổ khác nhau.',
   N'Mô hình thực nghiệm gồm nút cảm biến và cổng thu; số liệu đo; báo cáo tổng kết đề tài.',
   N'ThS Trịnh Hoàng Long', N'Kỹ thuật thông tin vô tuyến', NULL, '2026-2027'),
 ('26.KB.07', N'Ứng dụng vô tuyến định nghĩa bằng phần mềm thu và giải điều chế tín hiệu FM',
   N'Xây dựng máy thu FM bằng thiết bị vô tuyến định nghĩa bằng phần mềm (SDR) phục vụ thực hành môn học.',
   N'Tìm hiểu kiến trúc SDR; xây dựng sơ đồ thu, lọc và giải điều chế FM trên GNU Radio; thử nghiệm thu đài phát thanh quảng bá.',
   N'Sơ đồ xử lý trên GNU Radio; bài thực hành mẫu; báo cáo tổng kết đề tài.',
   N'ThS Võ Văn Khánh', N'Xử lý tín hiệu', NULL, '2026-2027');

INSERT INTO dbo.PHIEUDEXUAT (ID_PhieuDX, NgayLap, ID_KVT, TenKVT, ID_NguoiDung, TenNguoiDung) VALUES
 ('DX-2026-001', '2026-06-20', 'KA', N'Viện Công nghệ thông tin và Truyền thông', 'TK03', N'Đại úy Nguyễn Văn Thắng'),
 ('DX-2026-002', '2026-06-25', 'KB', N'Khoa Vô tuyến điện tử',                    'TK04', N'Thượng úy Đỗ Thị Lan Anh'),
 ('DX-2026-003', '2026-06-28', 'KB', N'Khoa Vô tuyến điện tử',                    'TK04', N'Thượng úy Đỗ Thị Lan Anh');
INSERT INTO dbo.CT_PHIEUDEXUAT (ID_PhieuDX, ID_DeTai, KetLuanThamDinh, NhanXetThamDinh) VALUES
 ('DX-2026-001', '26.KA.01', 'Dat',         N'Đề tài thiết thực, phạm vi phù hợp.'),
 ('DX-2026-001', '26.KA.02', 'Dat',         N'Hướng nghiên cứu có ý nghĩa; cần chuẩn bị sớm dữ liệu mẫu.'),
 ('DX-2026-001', '26.KA.03', 'Dat',         N'Đồng ý; lưu ý chỉ dùng văn bản công khai.'),
 ('DX-2026-001', '26.KA.04', 'Dat',         N'Đề tài có tính ứng dụng, khối lượng phù hợp.'),
 ('DX-2026-001', '26.KA.05', 'KhongDat',    N'Chưa làm rõ tính mới; nội dung trùng nhiều với các sản phẩm ôn tập đã có.'),
 ('DX-2026-001', '26.KA.06', 'Dat',         N'Hướng nghiên cứu cấp thiết; dùng bộ dữ liệu công khai, đồng ý.'),
 ('DX-2026-002', '26.KB.01', 'Dat',         N'Nội dung phù hợp chuyên ngành xử lý tín hiệu.'),
 ('DX-2026-002', '26.KB.02', 'Dat',         N'Đề tài có tính mới, đồng ý.'),
 ('DX-2026-002', '26.KB.03', 'Dat',         N'Đồng ý; nên bổ sung so sánh với phương pháp khác.'),
 ('DX-2026-002', '26.KB.04', 'Dat',         N'Có điều kiện chế tạo và đo kiểm tại phòng thí nghiệm.'),
 ('DX-2026-002', '26.KB.05', 'Dat',         N'Đề tài cơ bản, phù hợp học viên năm thứ ba.'),
 ('DX-2026-002', '26.KB.06', 'Dat',         N'Đồng ý; cần kế hoạch đo kiểm cụ thể.'),
 ('DX-2026-003', '26.KB.07', 'ChoThamDinh', NULL);

INSERT INTO dbo.PHIEUDANGKY (ID_PhieuDK, NgayLap, ID_DonVi, ID_NguoiDung, TenNguoiDung) VALUES
 ('DK-2026-001', '2026-11-10', 'TD1', 'TK03', N'Đại úy Nguyễn Văn Thắng'),
 ('DK-2026-002', '2026-11-12', 'TD2', 'TK04', N'Thượng úy Đỗ Thị Lan Anh');
INSERT INTO dbo.CT_PHIEUDANGKY (ID_PhieuDK, ID_DeTai, ID_DonVi, HocVien, DiemTBNH, KetLuanThamDinh, NhanXetThamDinh) VALUES
 ('DK-2026-001', '26.KA.01', 'TD1', N'HV260101 - Nguyễn Minh Khôi',  7.85, 'Dat',         N'Đủ điều kiện điểm học tập.'),
 ('DK-2026-001', '26.KA.02', 'TD1', N'HV260102 - Trần Đức Mạnh',     8.10, 'Dat',         N'Học viên có nền tảng tốt về lập trình và thống kê.'),
 ('DK-2026-001', '26.KB.02', 'TD1', N'HV260103 - Lê Hoàng Sơn',      7.05, 'KhongDat',    N'Học viên chưa học các học phần nền tảng về xử lý tín hiệu số và học máy; đề nghị chọn đề tài phù hợp hơn.'),
 ('DK-2026-001', '26.KB.03', 'TD1', N'HV260104 - Phạm Anh Tuấn',     7.40, 'Dat',         N'Đủ điều kiện.'),
 ('DK-2026-001', '26.KB.06', 'TD1', N'HV260105 - Vũ Gia Huy',        7.90, 'Dat',         N'Đủ điều kiện; học viên có kinh nghiệm lắp ráp mạch.'),
 ('DK-2026-002', '26.KA.03', 'TD2', N'HV260201 - Đặng Quang Hải',    7.20, 'Dat',         N'Đủ điều kiện điểm học tập.'),
 ('DK-2026-002', '26.KA.04', 'TD2', N'HV260202 - Bùi Tiến Đạt',      8.45, 'Dat',         N'Đủ điều kiện điểm học tập.'),
 ('DK-2026-002', '26.KB.01', 'TD2', N'HV260203 - Đỗ Nhật Nam',       7.00, 'ChoThamDinh', NULL),
 ('DK-2026-002', '26.KB.04', 'TD2', N'HV260204 - Nguyễn Thanh Tùng', 7.65, 'Dat',         N'Đủ điều kiện.'),
 ('DK-2026-002', '26.KB.05', 'TD2', N'HV260205 - Mai Văn Kiên',      7.30, 'Dat',         N'Đủ điều kiện điểm học tập.');

-- Đã "cập nhật đăng ký" (có kế hoạch): KA.01–KA.04, KB.04–KB.06. KB.03 cố ý chưa có -> "chờ cập nhật".
-- KB.04 đợt 1 hạn 20/12/2026 -> minh họa "Chưa đến hạn".
INSERT INTO dbo.KEHOACHTIENDO (ID_DeTai, Dot, HanNop, PhanTramKeHoach) VALUES
 ('26.KA.01', 1, '2026-12-05', 60), ('26.KA.01', 2, '2027-03-31', 100),
 ('26.KA.02', 1, '2026-12-05', 60), ('26.KA.02', 2, '2027-03-31', 100),
 ('26.KA.03', 1, '2026-12-05', 60), ('26.KA.03', 2, '2027-03-31', 100),
 ('26.KA.04', 1, '2026-12-05', 60), ('26.KA.04', 2, '2027-03-31', 100),
 ('26.KB.04', 1, '2026-12-20', 60), ('26.KB.04', 2, '2027-03-31', 100),
 ('26.KB.05', 1, '2026-12-05', 60), ('26.KB.05', 2, '2027-03-31', 100),
 ('26.KB.06', 1, '2026-12-05', 60), ('26.KB.06', 2, '2027-03-31', 100);

-- Đợt 1: KA.01 Xanh | KA.02 Đỏ (lệch 22) | KA.03 Vàng (lệch 15) | KA.04 Đỏ (quá hạn chưa nộp)
--        KB.05 Vàng (nộp sau hạn) | KB.06 lệch 5 đúng hạn (khoảng chưa phân mức)
INSERT INTO dbo.PHIEUTIENDO (ID_PhieuTD, NgayLap, ID_KVT, ID_NguoiDung, TenNguoiDung, Dot) VALUES
 ('TD-2026-001', '2026-12-01', 'KA', 'TK03', N'Đại úy Nguyễn Văn Thắng',  1),
 ('TD-2026-002', '2026-12-06', 'KB', 'TK04', N'Thượng úy Đỗ Thị Lan Anh', 1),
 ('TD-2026-003', '2026-12-04', 'KB', 'TK04', N'Thượng úy Đỗ Thị Lan Anh', 1);
INSERT INTO dbo.CT_PHIEUTIENDO (ID_PhieuTD, ID_DeTai, KetQuaTienDo, GhiChu, PhanTramThucTe, KetLuanThamDinh, NhanXetThamDinh) VALUES
 ('TD-2026-001', '26.KA.01', NULL, NULL, 65, 'Dat',         N'Đã hoàn thành phân tích, thiết kế; tiến độ đạt kế hoạch.'),
 ('TD-2026-001', '26.KA.02', NULL, NULL, 38, 'ChoThamDinh', NULL),
 ('TD-2026-001', '26.KA.03', NULL, NULL, 45, 'KhongDat',    N'Chưa hoàn thành thiết kế cơ sở dữ liệu văn bản; khối lượng thấp hơn kế hoạch 15%. Yêu cầu bổ sung kế hoạch khắc phục.'),
 ('TD-2026-002', '26.KB.05', NULL, NULL, 62, 'Dat',         N'Khối lượng đạt kế hoạch nhưng nộp chậm so với hạn.'),
 ('TD-2026-003', '26.KB.06', NULL, NULL, 55, 'Dat',         N'Đã lắp ráp xong nút cảm biến; cần đẩy nhanh phần đo kiểm.');

/* ---------- 6. Phiếu kiểm tra tại chỗ mở từ cảnh báo đỏ của 26.KA.02 ---------- */
INSERT INTO dbo.KIEMTRATAICHO (ID_KiemTra, ID_DeTai, Dot, NgayKiemTra, ID_NguoiDung, PhanTramKiemTra, KetLuan, KienNghi) VALUES
 ('KT-2026-001', '26.KA.02', 1, '2026-12-07', 'TK02', 35,
  N'Khối lượng thực tế thấp hơn số tự báo: mới hoàn thành tiền xử lý một phần dữ liệu, chưa thử nghiệm mô hình dự báo nào.',
  N'Điều chỉnh');

COMMIT TRANSACTION;
GO

PRINT N'Đã nạp xong dữ liệu giả lập.';
GO
