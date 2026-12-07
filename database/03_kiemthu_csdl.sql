/* =====================================================================
   03_kiemthu_csdl.sql — Tự kiểm lược đồ, ràng buộc, trigger và view
   Chạy sau 01_schema.sql + 02_seed.sql:
     sqlcmd -S "(localdb)\MSSQLLocalDB" -E -I -f 65001 -W -s " | " -i 03_kiemthu_csdl.sql
   Mọi phép thử ghi dữ liệu đều nằm trong giao dịch và bị ROLLBACK,
   nên chạy bao nhiêu lần cũng không để lại dữ liệu (kể cả NHATKY).
   Dòng "ĐẠT" = ràng buộc hoạt động đúng; "THẤT BẠI" = cần xem lại.
   ===================================================================== */
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
USE QL_DeTai_NCKH_Nhom13;
GO
PRINT N'===== KT1. Số lượng đối tượng =====';
SELECT
  (SELECT COUNT(*) FROM sys.tables  WHERE is_ms_shipped = 0) AS SoBang,
  (SELECT COUNT(*) FROM sys.views   WHERE is_ms_shipped = 0) AS SoView,
  (SELECT COUNT(*) FROM sys.triggers WHERE parent_class = 1) AS SoTrigger,
  (SELECT COUNT(*) FROM sys.check_constraints)              AS SoCheck,
  (SELECT COUNT(*) FROM sys.foreign_keys)                   AS SoFK;
SELECT t.name AS Bang, (SELECT COUNT(*) FROM sys.columns c WHERE c.object_id = t.object_id) AS SoCot
  FROM sys.tables t ORDER BY t.name;
SELECT name AS ViewTrigger, type_desc FROM sys.objects WHERE type IN ('V','TR') ORDER BY type, name;
GO
PRINT N'===== KT2. Số bản ghi seed =====';
SELECT 'DETAI' Bang, COUNT(*) SoBanGhi FROM DETAI UNION ALL SELECT 'TAIKHOAN', COUNT(*) FROM TAIKHOAN
UNION ALL SELECT 'NAMHOC', COUNT(*) FROM NAMHOC UNION ALL SELECT 'CT_PHIEUDEXUAT', COUNT(*) FROM CT_PHIEUDEXUAT
UNION ALL SELECT 'CT_PHIEUDANGKY', COUNT(*) FROM CT_PHIEUDANGKY UNION ALL SELECT 'KEHOACHTIENDO', COUNT(*) FROM KEHOACHTIENDO
UNION ALL SELECT 'CT_PHIEUTIENDO', COUNT(*) FROM CT_PHIEUTIENDO UNION ALL SELECT 'CT_PHIEUNGHIEMTHU', COUNT(*) FROM CT_PHIEUNGHIEMTHU
UNION ALL SELECT 'KIEMTRATAICHO', COUNT(*) FROM KIEMTRATAICHO;
GO
PRINT N'===== KT3. Trigger chặn UPDATE/DELETE trên NHATKY (rollback, không để lại dòng) =====';
DECLARE @truoc INT = (SELECT COUNT(*) FROM NHATKY);
BEGIN TRY
  BEGIN TRAN;
  INSERT INTO NHATKY (ID_NguoiDung, MaChucNang, DoiTuong, HanhDong, KetQua, NoiDung)
  VALUES ('TK01', 'KIEMTHU', N'NHATKY', N'Thêm', N'Thành công', N'Dòng kiểm thử trigger');
  UPDATE NHATKY SET KetQua = N'Đã bị sửa' WHERE ID_NhatKy = SCOPE_IDENTITY();
  PRINT N'KT3a THẤT BẠI: UPDATE không bị chặn'; ROLLBACK;
END TRY
BEGIN CATCH
  IF XACT_STATE() <> 0 ROLLBACK;
  PRINT CONCAT(N'KT3a ĐẠT - UPDATE bị chặn: lỗi ', ERROR_NUMBER(), N' - ', ERROR_MESSAGE());
END CATCH;
BEGIN TRY
  BEGIN TRAN;
  INSERT INTO NHATKY (ID_NguoiDung, MaChucNang, DoiTuong, HanhDong, KetQua, NoiDung)
  VALUES ('TK01', 'KIEMTHU', N'NHATKY', N'Thêm', N'Thành công', N'Dòng kiểm thử trigger');
  DELETE FROM NHATKY WHERE ID_NhatKy = SCOPE_IDENTITY();
  PRINT N'KT3b THẤT BẠI: DELETE không bị chặn'; ROLLBACK;
END TRY
BEGIN CATCH
  IF XACT_STATE() <> 0 ROLLBACK;
  PRINT CONCAT(N'KT3b ĐẠT - DELETE bị chặn: lỗi ', ERROR_NUMBER(), N' - ', ERROR_MESSAGE());
END CATCH;
SELECT @truoc AS SoDongNhatKyTruoc, (SELECT COUNT(*) FROM NHATKY) AS SoDongNhatKySau,
       (SELECT COUNT(*) FROM NHATKY WHERE MaChucNang = 'KIEMTHU') AS SoDongKIEMTHU;
GO
PRINT N'===== KT3c. Cấu hình nhật ký =====';
SELECT MaCauHinh, GiaTri, ID_NguoiCapNhat FROM CAUHINH_NHATKY ORDER BY MaCauHinh;
GO
PRINT N'===== KT4. R2 định mức hướng dẫn (rollback) =====';
-- 4a: TS Nguyễn Văn Minh đã có 3 đề tài, thêm 1 (viết thường, thừa khoảng trắng) -> phải bị chặn
BEGIN TRY
  BEGIN TRAN;
  INSERT INTO DETAI (ID_DeTai, TenDeTai, CanBoHD, ID_NamHoc) VALUES ('26.KA.99', N'Thử R2', N'  ts nguyễn văn minh ', '2026-2027');
  INSERT INTO PHIEUDEXUAT (ID_PhieuDX, NgayLap, ID_KVT, TenKVT, ID_NguoiDung, TenNguoiDung) VALUES ('DX-TEST-1', '2026-06-29', 'KA', N'Viện Công nghệ thông tin và Truyền thông', 'TK03', N'x');
  INSERT INTO CT_PHIEUDEXUAT (ID_PhieuDX, ID_DeTai) VALUES ('DX-TEST-1', '26.KA.99');
  PRINT N'KT4a THẤT BẠI: không bị chặn'; ROLLBACK;
END TRY
BEGIN CATCH IF XACT_STATE() <> 0 ROLLBACK; PRINT CONCAT(N'KT4a ĐẠT: lỗi ', ERROR_NUMBER(), N' - ', ERROR_MESSAGE()); END CATCH;
-- 4b: TS Phạm Thị Thu Hà đang tính 1 đề tài (KA.05 bị từ chối không tính); một phiếu mới 3 dòng -> 4 > 3, bị chặn
BEGIN TRY
  BEGIN TRAN;
  INSERT INTO DETAI (ID_DeTai, TenDeTai, CanBoHD, ID_NamHoc) VALUES ('26.KA.96', N'Thử R2', N'TS Phạm Thị Thu Hà', '2026-2027'), ('26.KA.97', N'Thử R2', N'TS Phạm Thị Thu Hà', '2026-2027'), ('26.KA.98', N'Thử R2', N'TS Phạm Thị Thu Hà', '2026-2027');
  INSERT INTO PHIEUDEXUAT (ID_PhieuDX, NgayLap, ID_KVT, TenKVT, ID_NguoiDung, TenNguoiDung) VALUES ('DX-TEST-2', '2026-06-29', 'KA', N'Viện Công nghệ thông tin và Truyền thông', 'TK03', N'x');
  INSERT INTO CT_PHIEUDEXUAT (ID_PhieuDX, ID_DeTai) VALUES ('DX-TEST-2', '26.KA.96'), ('DX-TEST-2', '26.KA.97'), ('DX-TEST-2', '26.KA.98');
  PRINT N'KT4b THẤT BẠI: không bị chặn'; ROLLBACK;
END TRY
BEGIN CATCH IF XACT_STATE() <> 0 ROLLBACK; PRINT CONCAT(N'KT4b ĐẠT: lỗi ', ERROR_NUMBER(), N' - ', ERROR_MESSAGE()); END CATCH;
-- 4c: TS Phạm Thị Thu Hà thêm 2 đề tài (1 + 2 = 3 = định mức) -> được phép; đề tài bị KhongDat không tính
BEGIN TRY
  BEGIN TRAN;
  INSERT INTO DETAI (ID_DeTai, TenDeTai, CanBoHD, ID_NamHoc) VALUES ('26.KA.97', N'Thử R2', N'TS Phạm Thị Thu Hà', '2026-2027'), ('26.KA.98', N'Thử R2', N'TS Phạm Thị Thu Hà', '2026-2027');
  INSERT INTO PHIEUDEXUAT (ID_PhieuDX, NgayLap, ID_KVT, TenKVT, ID_NguoiDung, TenNguoiDung) VALUES ('DX-TEST-3', '2026-06-29', 'KA', N'Viện Công nghệ thông tin và Truyền thông', 'TK03', N'x');
  INSERT INTO CT_PHIEUDEXUAT (ID_PhieuDX, ID_DeTai) VALUES ('DX-TEST-3', '26.KA.97'), ('DX-TEST-3', '26.KA.98');
  PRINT N'KT4c ĐẠT: đủ định mức 3 vẫn được lưu'; ROLLBACK;
END TRY
BEGIN CATCH IF XACT_STATE() <> 0 ROLLBACK; PRINT CONCAT(N'KT4c THẤT BẠI: ', ERROR_MESSAGE()); END CATCH;
-- 4d: chuyển KA.05 (KhongDat) về ChoThamDinh -> TS Hà thành 2; thêm 2 đề tài như 4c -> 4 > 3, bị chặn
BEGIN TRY
  BEGIN TRAN;
  UPDATE CT_PHIEUDEXUAT SET KetLuanThamDinh = 'ChoThamDinh' WHERE ID_DeTai = '26.KA.05';
  INSERT INTO DETAI (ID_DeTai, TenDeTai, CanBoHD, ID_NamHoc) VALUES ('26.KA.97', N'Thử R2', N'TS Phạm Thị Thu Hà', '2026-2027'), ('26.KA.98', N'Thử R2', N'TS Phạm Thị Thu Hà', '2026-2027');
  INSERT INTO PHIEUDEXUAT (ID_PhieuDX, NgayLap, ID_KVT, TenKVT, ID_NguoiDung, TenNguoiDung) VALUES ('DX-TEST-4', '2026-06-29', 'KA', N'Viện Công nghệ thông tin và Truyền thông', 'TK03', N'x');
  INSERT INTO CT_PHIEUDEXUAT (ID_PhieuDX, ID_DeTai) VALUES ('DX-TEST-4', '26.KA.97'), ('DX-TEST-4', '26.KA.98');
  PRINT N'KT4d THẤT BẠI: không bị chặn'; ROLLBACK;
END TRY
BEGIN CATCH IF XACT_STATE() <> 0 ROLLBACK; PRINT CONCAT(N'KT4d ĐẠT: lỗi ', ERROR_NUMBER(), N' - ', ERROR_MESSAGE()); END CATCH;
-- 4e: đổi cán bộ HD của 26.KA.06 sang TS Nguyễn Văn Minh (đã đủ 3) -> trigger trên DETAI chặn
BEGIN TRY
  BEGIN TRAN;
  UPDATE DETAI SET CanBoHD = N'TS Nguyễn Văn Minh' WHERE ID_DeTai = '26.KA.06';
  PRINT N'KT4e THẤT BẠI: không bị chặn'; ROLLBACK;
END TRY
BEGIN CATCH IF XACT_STATE() <> 0 ROLLBACK; PRINT CONCAT(N'KT4e ĐẠT: lỗi ', ERROR_NUMBER(), N' - ', ERROR_MESSAGE()); END CATCH;
GO
PRINT N'===== KT5. R4 điểm tối thiểu (rollback) =====';
BEGIN TRY
  BEGIN TRAN;
  INSERT INTO CT_PHIEUDANGKY (ID_PhieuDK, ID_DeTai, ID_DonVi, HocVien, DiemTBNH) VALUES ('DK-2026-002', '26.KA.06', 'TD2', N'HV260299 - Học viên thử', 6.20);
  PRINT N'KT5a THẤT BẠI: không bị chặn'; ROLLBACK;
END TRY
BEGIN CATCH IF XACT_STATE() <> 0 ROLLBACK; PRINT CONCAT(N'KT5a ĐẠT: lỗi ', ERROR_NUMBER(), N' - ', ERROR_MESSAGE()); END CATCH;
BEGIN TRY
  BEGIN TRAN;
  INSERT INTO CT_PHIEUDANGKY (ID_PhieuDK, ID_DeTai, ID_DonVi, HocVien, DiemTBNH) VALUES ('DK-2026-002', '26.KA.06', 'TD2', N'HV260299 - Học viên thử', 7.00);
  PRINT N'KT5b ĐẠT: điểm đúng 7,00 được lưu'; ROLLBACK;
END TRY
BEGIN CATCH IF XACT_STATE() <> 0 ROLLBACK; PRINT CONCAT(N'KT5b THẤT BẠI: ', ERROR_MESSAGE()); END CATCH;
GO
PRINT N'===== KT6. Khóa tài khoản bp1.hanhchinh (TK03) -> thu hồi phiên (rollback) =====';
BEGIN TRAN;
INSERT INTO PHIEN_DANGNHAP (ID_Phien, ID_NguoiDung, BatDau, HetHan) VALUES
 ('11111111-1111-1111-1111-111111111111', 'TK03', SYSDATETIME(), DATEADD(HOUR, 8, SYSDATETIME())),
 ('22222222-2222-2222-2222-222222222222', 'TK03', SYSDATETIME(), DATEADD(HOUR, 8, SYSDATETIME())),
 ('33333333-3333-3333-3333-333333333333', 'TK04', SYSDATETIME(), DATEADD(HOUR, 8, SYSDATETIME()));
UPDATE TAIKHOAN SET BiKhoa = 1, LanSaiDangNhap = 5 WHERE ID_NguoiDung = 'TK03';
SELECT ID_Phien, ID_NguoiDung, DaThuHoi FROM PHIEN_DANGNHAP ORDER BY ID_Phien;
ROLLBACK;
BEGIN TRY
  BEGIN TRAN; UPDATE TAIKHOAN SET LanSaiDangNhap = 5 WHERE ID_NguoiDung = 'TK04';
  PRINT N'KT6b THẤT BẠI'; ROLLBACK;
END TRY
BEGIN CATCH IF XACT_STATE() <> 0 ROLLBACK; PRINT CONCAT(N'KT6b ĐẠT - sai 5 lần mà chưa khóa bị CHECK chặn: ', ERROR_NUMBER()); END CATCH;
GO
PRINT N'===== KT7. Một số CHECK/FK/UNIQUE (rollback) =====';
DECLARE @lenh TABLE (Ma VARCHAR(10), Sql NVARCHAR(1000));
INSERT INTO @lenh VALUES
 ('7a', N'UPDATE CT_PHIEUDANGKY SET DiemTBNH = 10.5 WHERE ID_DeTai = ''26.KA.01'''),
 ('7b', N'UPDATE CT_PHIEUTIENDO SET PhanTramThucTe = 120 WHERE ID_DeTai = ''26.KA.01'''),
 ('7c', N'UPDATE PHIEUTIENDO SET Dot = 3 WHERE ID_PhieuTD = ''TD-2026-001'''),
 ('7d', N'UPDATE PHIEUDEXUAT SET NgayLap = DATEADD(DAY, 1, CAST(GETDATE() AS DATE)) WHERE ID_PhieuDX = ''DX-2026-001'''),
 ('7e', N'UPDATE TAIKHOAN SET LanSaiDangNhap = -1 WHERE ID_NguoiDung = ''TK03'''),
 ('7f', N'UPDATE KIEMTRATAICHO SET KienNghi = N''Huỷ'' WHERE ID_KiemTra = ''KT-2026-001'''),
 ('7g', N'UPDATE CT_PHIEUDANGKY SET ID_DonVi = ''TD2'' WHERE ID_PhieuDK = ''DK-2026-001'' AND ID_DeTai = ''26.KA.01'''),
 ('7h', N'INSERT INTO CT_PHIEUDANGKY (ID_PhieuDK, ID_DeTai, ID_DonVi, DiemTBNH) VALUES (''DK-2026-002'', ''26.KA.01'', ''TD2'', 8)'),
 ('7i', N'INSERT INTO TAIKHOAN (ID_NguoiDung, TenDangNhap, MatKhauBam, HoTen, NgayDoiMatKhau) VALUES (''TK99'', ''BP1.HANHCHINH'', ''x'', N''x'', SYSDATETIME())'),
 ('7j', N'DELETE FROM KHOAVIENTRUNGTAM WHERE ID_KVT = ''KA'''),
 ('7k', N'INSERT INTO NHOMND (ID_Nhom, TenNhom) VALUES (''N4'', N''x'')'),
 ('7l', N'UPDATE DETAI SET CanBoHD = N''   '' WHERE ID_DeTai = ''26.KB.07''');
DECLARE @ma VARCHAR(10), @sql NVARCHAR(1000);
DECLARE c CURSOR LOCAL FAST_FORWARD FOR SELECT Ma, Sql FROM @lenh;
OPEN c; FETCH NEXT FROM c INTO @ma, @sql;
WHILE @@FETCH_STATUS = 0
BEGIN
  BEGIN TRY
    BEGIN TRAN; EXEC sp_executesql @sql; ROLLBACK;
    PRINT CONCAT(N'KT', @ma, N' THẤT BẠI (không bị chặn): ', @sql);
  END TRY
  BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK;
    PRINT CONCAT(N'KT', @ma, N' ĐẠT - lỗi ', ERROR_NUMBER(), N': ', LEFT(ERROR_MESSAGE(), 150));
  END CATCH;
  FETCH NEXT FROM c INTO @ma, @sql;
END;
CLOSE c; DEALLOCATE c;
GO
PRINT N'===== KT8. vw_TrangThaiDeTai =====';
SELECT ID_DeTai, ID_NamHoc, ID_KVT, CanBoHD, GiaiDoan, Dot, ID_PhieuMoiNhat, KetLuanThamDinh, TrangThai
  FROM vw_TrangThaiDeTai ORDER BY ID_NamHoc, ID_DeTai;
GO
PRINT N'===== KT9. vw_DoLechTienDo (ngày hiện tại của máy chủ) =====';
SELECT CONVERT(VARCHAR(10), GETDATE(), 103) AS HomNay;
SELECT ID_DeTai, ID_KVT, Dot, CONVERT(VARCHAR(10), HanNop, 103) AS HanNop, PhanTramKeHoach AS KeHoach,
       ID_PhieuTD, CONVERT(VARCHAR(10), NgayNop, 103) AS NgayNop, PhanTramThucTe AS ThucTe, DoLech,
       MucCanhBao, LyDo
  FROM vw_DoLechTienDo ORDER BY ID_NamHoc, ID_DeTai, Dot;
GO
PRINT N'===== KT10. Dữ liệu còn nguyên sau kiểm thử =====';
SELECT (SELECT COUNT(*) FROM DETAI) AS SoDeTai, (SELECT COUNT(*) FROM PHIEN_DANGNHAP) AS SoPhien,
       (SELECT COUNT(*) FROM NHATKY) AS SoDongNhatKy,
       (SELECT BiKhoa FROM TAIKHOAN WHERE ID_NguoiDung = 'TK03') AS TK03_BiKhoa,
       (SELECT KetLuanThamDinh FROM CT_PHIEUDEXUAT WHERE ID_DeTai = '26.KA.05') AS KA05_KetLuan;
GO
