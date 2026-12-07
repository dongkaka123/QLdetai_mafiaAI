# Kế hoạch kiểm thử — HTTT quản lý đề tài NCKH (Nhóm 13)

## 1. Mục tiêu

Kiểm tra trực tiếp ở tầng API (không qua giao diện) rằng:

- xác thực và phiên đăng nhập có hiệu lực ngay khi đăng xuất, khóa tài khoản hoặc thu hồi phiên;
- quyền chức năng của N1, N2, N3 được chặn ngay ở API;
- tài khoản không gắn phạm vi: mọi vai trò làm việc trên dữ liệu toàn Học viện; khi lập phiếu, N1 (BP1) phải chọn Khoa/Viện hoặc Tiểu đoàn gửi hồ sơ, hệ thống kiểm tra lựa chọn này và kiểm tra đề tài thuộc đúng Khoa/Viện đã chọn;
- các quy tắc nghiệp vụ R1–R4, R6, R9 và các ràng buộc miền giá trị từ chối đúng dữ liệu sai, kể cả ở giá trị biên;
- chức năng quản trị và nhật ký hoạt động đúng; trigger chặn sửa và xóa nhật ký;
- số liệu báo cáo MB05, MB06, MB07 khớp với dữ liệu chi tiết; tệp CSV đúng định dạng;
- các API danh sách phân trang thống nhất (`trang`, `kichThuoc`; trả `{ danhSach, tongSo, trang, kichThuoc, tongTrang }`), chặn tham số ngoài khoảng; `tongSo` và `tongHop` tính trên toàn tập lọc; CSV và API danh mục (dropdown) không bị cắt trang;
- một đề tài đi trọn vòng đời Đề xuất → Đăng ký → Tiến độ 2 đợt → Nghiệm thu mà không gặp lỗi.

## 2. Phạm vi

| Trong phạm vi tự động | Ngoài phạm vi tự động (kiểm tra tay) |
|---|---|
| Toàn bộ API `/api/xacthuc`, `/api/dexuat`, `/api/dangky`, `/api/tiendo`, `/api/nghiemthu`, `/api/detai`, `/api/hotro`, `/api/baocao`, `/api/quantri` | Giao diện React: bố cục, điều hướng, hộp xác nhận, hiển thị dd/MM/yyyy (xem 10 tình huống demo trong `README.md`) |
| Trigger `TRG_NhatKy_KhongSuaXoa` (gọi trực tiếp bằng `sqlcmd`) | Sao lưu và kiểm tra bản sao (`/api/quantri/saoluu`): ghi tệp `.bak` vào thư mục của SQL Server, không nên chạy lặp lại trong bộ test |
| | Hết hạn phiên sau 8 giờ (bộ test chỉ kiểm tra thời điểm hết hạn được cấp là +8 giờ) |
| | Mở tệp CSV bằng Excel |

## 3. Môi trường và điều kiện tiên quyết

| Mục | Giá trị |
|---|---|
| CSDL | SQL Server LocalDB `(localdb)\MSSQLLocalDB`, CSDL `QL_DeTai_NCKH_Nhom13`, **vừa nạp sạch** từ `01_schema.sql` + `02_seed.sql` |
| API | ASP.NET Core 8, mặc định `http://localhost:5280` (có thể chỉ định cổng khác bằng `--api`) |
| Công cụ | Node.js ≥ 18 (dùng `fetch` có sẵn, không cài thêm gói); `sqlcmd` trong PATH (dùng cho nhóm E và tham số `--nap-lai-csdl`) |
| Ngày máy | Trong khoảng **07/12/2026 – 19/12/2026**. Các kỳ vọng phụ thuộc mốc hạn của dữ liệu giả lập: hạn đợt 1 của kế hoạch nạp sẵn 05/12/2026 (Đỏ/Vàng), hạn đợt 1 sinh mới 20/12/2026 (Chưa đến hạn), hạn đề xuất và đăng ký 31/12/2026 |

Bộ test **ghi dữ liệu** vào CSDL (tạo phiếu, khóa và mở khóa tài khoản, tạo tài khoản `kiemthu.moi`…), và các ca được thiết kế cho CSDL sạch. Vì vậy, mỗi lần chạy cần nạp sạch CSDL trước, và chạy xong thì nạp sạch lại trước khi demo.

## 4. Cách chạy

```powershell
cd src
# 1. Chạy API (cửa sổ riêng), ví dụ bằng start.ps1 hoặc: cd backend\NCKH.Api; dotnet run
# 2. Nạp sạch CSDL và chạy toàn bộ bộ test, ghi bảng kết quả ra tệp Markdown:
node tools/kiem-thu-api.mjs --nap-lai-csdl --markdown ket-qua-kiem-thu.md
# 3. Chạy xong, nạp sạch lại CSDL trước khi demo:
.\start.ps1 -TaoLaiCSDL      # hoặc chạy lại 01_schema.sql + 02_seed.sql bằng sqlcmd
```

| Tham số | Ý nghĩa |
|---|---|
| `--api <URL>` | Địa chỉ API (mặc định `http://localhost:5280`; hoặc đặt biến môi trường `NCKH_API`) |
| `--nap-lai-csdl` | Chạy `01_schema.sql` và `02_seed.sql` bằng `sqlcmd` trước khi kiểm thử |
| `--markdown <tệp>` | Ghi bảng tổng hợp và bảng chi tiết từng ca ra tệp Markdown |

Mã thoát: `0` nếu mọi ca Đạt, `1` nếu có ca Lỗi, `2` nếu không kết nối được API hoặc không nạp được CSDL. Mỗi nhóm được bọc riêng: nếu kịch bản của một nhóm gặp ngoại lệ, nhóm đó ghi một ca `X!!` Lỗi và các nhóm sau vẫn chạy tiếp.

## 5. Thiết kế 9 nhóm ca kiểm thử

Các nhóm chạy theo thứ tự A → B → C → D → E → F → P → H → S trên cùng một CSDL. Một số ca dựa vào dữ liệu do ca trước tạo ra; ví dụ D24 dùng phiếu đăng ký do D23 tạo.

### A — Xác thực & phiên (19 ca)
Đăng nhập đúng và kiểm tra hạn phiên 8 giờ. Sai mật khẩu hoặc sai tên đăng nhập đều trả về 401 với cùng một thông báo; bỏ trống trả về 400. Đăng nhập đúng đưa bộ đếm sai về 0. Tài khoản `bp1.troly2` nhập sai 5 lần thì bị khóa (lần thứ 5 trả về 403); khi đã khóa, nhập đúng mật khẩu vẫn bị từ chối, CSDL ghi `BiKhoa = 1` và `LanSaiDangNhap = 5`; quản trị mở khóa xong thì đăng nhập lại được. Gọi API không có token hoặc với token rác trả về 401. Đăng xuất chỉ cắt phiên hiện tại, phiên khác vẫn dùng được. Khóa một tài khoản đang có 2 phiên thì cả 2 token bị 401 ngay. Quản trị thu hồi một phiên thì token của phiên đó bị 401. Tự đổi mật khẩu: sai mật khẩu cũ, mật khẩu mới dưới 6 ký tự, và đổi thành công (sau đó mật khẩu cũ bị từ chối).

### B — Phân quyền theo 3 nhóm N1 / N2 / N3 ngay ở API (21 ca)
Gọi thẳng API, bỏ qua giao diện. Mỗi lệnh lập phiếu gửi thân yêu cầu hợp lệ (có Khoa/Tiểu đoàn), để chắc chắn mã 403 đến từ phân quyền chứ không phải từ kiểm tra dữ liệu:
- **N1** (`bp1.hanhchinh`, `bp1.troly2` – BP1): không được thẩm định 4 loại phiếu, cập nhật đăng ký, mở hoặc kết luận kiểm tra tại chỗ, hay vào quản trị → 403;
- **N2** (`bp2.thamdinh` – BP2): không được lập 4 loại phiếu hay vào quản trị (tài khoản, danh mục) → 403;
- **N3** (`quantri`): không được lập 4 loại phiếu, thẩm định 4 loại phiếu, cập nhật đăng ký, xem báo cáo MB05–MB07 hay CSV, xem cảnh báo, xem/mở kiểm tra tại chỗ → 403.

Ca đối chứng (→ 200):
- N3 vào quản trị và tra cứu đề tài được;
- N2 xem được báo cáo, CSV, cảnh báo, danh sách kiểm tra, tra cứu và danh sách 4 loại phiếu;
- N1 lập và xuất CSV được báo cáo MB05–MB07; xem được cảnh báo, danh sách kiểm tra tại chỗ, tra cứu và danh sách 4 loại phiếu.

### C — Dữ liệu toàn Học viện & chọn Khoa/Tiểu đoàn khi lập phiếu (26 ca)
- **Xem toàn Học viện:**
  - danh sách 4 loại phiếu của N1 có phiếu của cả `KA` và `KB`, cả `TD1` và `TD2`;
  - N1 mở được chi tiết phiếu của mọi Khoa/Tiểu đoàn;
  - tra cứu thấy đề tài cả 2 khoa, lọc `idKVT=KB` thì chỉ còn đề tài `KB`;
  - hồ sơ đề tài do Tiểu đoàn 2 thực hiện hiện đủ đăng ký, kế hoạch, tiến độ.
- **Bắt buộc chọn nơi gửi hồ sơ:**
  - lập đề xuất, tiến độ, nghiệm thu mà không chọn Khoa/Viện → 400; chọn Khoa/Viện không tồn tại (`KX`) → 400;
  - lập đăng ký mà không chọn Tiểu đoàn → 400; chọn Tiểu đoàn không tồn tại (`TD9`) → 400.
- **Phiếu ghi đúng lựa chọn:**
  - BP1 chọn `KB` khi lập đề xuất → phiếu thuộc `KB`, `TenKVT` đúng tên Khoa, mã đề tài sinh theo khoa đã chọn (`26.KB.nn`), người lập là người của phiên;
  - chọn Tiểu đoàn 1 khi lập đăng ký → phiếu ghi `TD1`.
- **Đề tài phải thuộc Khoa/Viện đã chọn:** chọn `KA` để lập tiến độ cho `26.KB.04`, hoặc nghiệm thu cho `25.KB.01` → 400 "Đề tài … không thuộc Khoa/Viện đã chọn".
- **Danh sách "có thể nộp":** tiến độ và nghiệm thu lọc theo `idKVT` được chọn; bỏ trống `idKVT` → 400.
- **Cảnh báo, kiểm tra tại chỗ, báo cáo:**
  - cảnh báo của N1 có đề tài cả 2 khoa;
  - N1 xem được danh sách kiểm tra tại chỗ;
  - MB05, MB06, MB07 và CSV do N1 lập đều ghi "Phạm vi: Toàn Học viện" và có dữ liệu của cả 2 Khoa/Viện, 2 Tiểu đoàn.

### D — Toàn vẹn nghiệp vụ & dữ liệu biên (50 ca)
- **Đề xuất:**
  - R2: cán bộ đã đủ 3 đề tài; một phiếu có 4 đề tài cùng một cán bộ;
  - tên đề tài: trống, 251 ký tự (bị từ chối), đúng 250 ký tự (được nhận);
  - cán bộ hướng dẫn trống; tên trùng trong cùng phiếu (khác hoa/thường); tên trùng với đề tài đã có (409);
  - R1: năm học đã quá hạn; năm học không tồn tại.
- **Đăng ký:**
  - điểm TBNH: 6,99 (R4), 10,01, số âm, 3 chữ số thập phân đều bị từ chối; đúng 7,00 được nhận (biên dưới);
  - học viên: 4 người (R3), sai định dạng, mã học viên lặp;
  - đề tài: đã có đăng ký Đạt (409); R6 (đề xuất chưa thẩm định / Không đạt); R1; một đề tài lặp trong phiếu; đề tài đang có đăng ký chờ thẩm định (409);
  - cập nhật đăng ký khi không còn đề tài nào cần sinh kế hoạch (409).
- **Tiến độ:** phần trăm 100,01 hoặc âm; đợt 3; đề tài chưa có kế hoạch; nộp lại đợt đã Đạt (409).
- **Thẩm định:**
  - không ghi đè dòng đã thẩm định: trả về 409 và kết luận cũ vẫn giữ nguyên;
  - kết luận ngoài miền Dat/KhongDat; đề tài không thuộc phiếu; phiếu không tồn tại.
- **Nghiệm thu:**
  - nộp khi thiếu đợt 2, hoặc thiếu cả đợt 1 và 2;
  - điểm 10,5; thiếu điểm;
  - điểm 4,99: API xếp loại Không đạt; kết luận Đạt bị chặn theo R9; kết luận Không đạt được nhận; thẩm định lại bị chặn.
- **Kiểm tra tại chỗ:**
  - ngày kiểm tra sau hôm nay; đề tài chưa có kế hoạch;
  - chặn mở phiếu thứ 2 khi đề tài còn phiếu chưa kết luận (409);
  - kiến nghị ngoài miền; phần trăm 130;
  - kết luận ghi được một lần, ghi lần 2 bị chặn (409); kết luận xong thì mở được phiếu mới.

### E — Quản trị & nhật ký (26 ca)
- **Tạo tài khoản:**
  - bị từ chối khi: trùng tên (409); mật khẩu dưới 6 ký tự; tên có dấu; họ tên trống; nhóm không tồn tại;
  - tạo tài khoản N1 hợp lệ (không gán Khoa/Đơn vị) thì đăng nhập được với nhóm N1; tài khoản này xem được báo cáo toàn Học viện nhưng gọi quản trị thì nhận 403.
- **Bảo vệ tài khoản quản trị:** không tự khóa mình, không tự đổi nhóm của mình.
- **Thao tác khác trên tài khoản:**
  - mở khóa tài khoản đang không bị khóa (409); đặt lại mật khẩu quá ngắn;
  - đổi nhóm N1 → N2: token cấp trước khi đổi bị áp nhóm mới ngay (lập phiếu → 403); đổi tiếp N2 → N3: cùng token vào quản trị được ngay;
  - sửa họ tên, chức vụ; danh sách tài khoản không còn cột phạm vi (`ID_KVT`, `ID_DonVi`, `PhamVi`).
- **Danh mục và cấu hình:** thêm khoa trùng mã (409); xóa khoa đang được tham chiếu (409); thêm rồi xóa đơn vị chưa được dùng; cấu hình nhật ký ngoài miền.
- **Nhật ký có ghi:** tạo tài khoản (thành công và thất bại), đăng nhập thất bại, lập phiếu bị từ chối theo R2, khóa/mở khóa.
- **Trigger chặn sửa/xóa nhật ký:** chạy `UPDATE` và `DELETE` trên `NHATKY` bằng `sqlcmd`; trigger báo lỗi, số dòng không đổi, không dòng nào bị sửa.
- Xem nhật ký với số trang 0 → 400.

### F — Báo cáo MB05/MB06/MB07 & CSV (13 ca)
- **MB05:** thông tin chung đúng; tổng theo khoa khớp với danh sách chi tiết và với tổng theo đơn vị.
- **MB06 đợt 1:**
  - `26.KA.02` và `26.KA.04` ở mức Đỏ; số Đỏ, số đã nộp và số có kế hoạch khớp với chi tiết;
  - thiếu tham số đợt → 400.
- **MB07 năm 2025-2026:** 3 đề tài thực hiện, 2 đã nghiệm thu (1 Giỏi, 1 Không đạt), 1 chờ thẩm định.
- **Tham số năm học:** năm học không tồn tại hoặc bỏ trống → 400.
- **CSV cả 3 mẫu:**
  - `text/csv`, có BOM UTF-8 (EF BB BF), có tên tệp;
  - mọi dòng gồm các ô trong ngoặc kép, phân cách bằng dấu phẩy, tiếng Việt hiển thị đúng;
  - số thập phân dùng dấu chấm (`"7.85"`).
- Xem hoặc xuất báo cáo được ghi nhật ký (mã 03.00.12).

### P — Phân trang các API danh sách (17 ca)
Tham số `trang` (mặc định 1, phải ≥ 1) và `kichThuoc` (mặc định 10, trong khoảng 1–100); kết quả `{ danhSach, tongSo, trang, kichThuoc, tongTrang }`. Bộ test lấy số đối chiếu trực tiếp từ CSDL bằng `sqlcmd`.
- **Định dạng và mặc định:** cả 14 API danh sách (4 loại phiếu, tra cứu đề tài, cảnh báo, kiểm tra tại chỗ, MB05/MB06/MB07 xem trên màn hình, tài khoản, phiên, nhật ký, lịch sử sao lưu), khi không truyền tham số, trả đúng định dạng với `trang = 1`, `kichThuoc = 10`, số dòng đúng với trang.
- **Trang 1 / trang 2:** với tra cứu đề tài (`kichThuoc=5`), phiếu đề xuất (`kichThuoc=2`), nhật ký (`kichThuoc=5`), MB06 (`kichThuoc=2`): hai trang không trùng nhau và nối lại đúng thứ tự của toàn bộ kết quả; nhật ký giảm dần liên tục qua hai trang.
- **Tổng số khớp:** `tongSo` của tra cứu đề tài, phiếu đề xuất, tài khoản, nhật ký, kiểm tra tại chỗ bằng số dòng đếm trong CSDL, như nhau ở mọi trang; `tongTrang = ⌈tongSo / kichThuoc⌉`; trang vượt `tongTrang` trả danh sách rỗng, `tongSo` giữ nguyên.
- **Số tổng tính trên toàn tập lọc, không riêng trang:** với `kichThuoc=1`, `tongHop.TheoTrangThai` của tra cứu cộng lại bằng `tongSo`; `tongHop.SoChoThamDinh` của phiếu đề xuất, `tongHop.SoDo` của cảnh báo, `tongHop.SoBiKhoa` của tài khoản khớp CSDL; bảng `TheoKhoa` của MB06 giống nhau ở mọi trang và tổng "có kế hoạch" bằng `tongSo`.
- **Chặn tham số sai:** `trang=0`, `trang=-1`, `kichThuoc=0`, `101`, `500`, `kichThuoc=abc` → 400 tiếng Việt; biên `kichThuoc=1` và `100` → 200; cả 14 API đều chặn `trang=0` và `kichThuoc=500`.
- **Không cắt trang:** CSV MB05 vẫn xuất đủ đề tài kể cả khi gửi `trang=2&kichThuoc=1`; API dropdown (danh mục Khoa, Đơn vị, Năm học, đề tài có thể nộp, nhóm quyền) vẫn trả mảng.

Các ca của nhóm khác đọc danh sách qua hàm `DS()`: lấy lần lượt các trang `kichThuoc=100` cho tới `tongTrang`, nên vẫn kiểm trên toàn bộ dữ liệu.

### H — Luồng trọn vòng Đề xuất → Đăng ký → Tiến độ 2 đợt → Nghiệm thu (22 ca)
BP1 (`bp1.hanhchinh`) chọn Khoa Vô tuyến điện tử và lập phiếu đề xuất đề tài mới; BP2 (`bp2.thamdinh`) thẩm định Đạt. BP1 (`bp1.troly2`) chọn Tiểu đoàn 2 và lập phiếu đăng ký với 2 học viên, điểm 8,20; thẩm định Đạt, rồi cập nhật đăng ký để sinh 2 dòng kế hoạch:
- đợt 1: hạn 20/12/2026, 60%;
- đợt 2: hạn 31/03/2027, 100%.

Lúc này đề tài ở mức *Chưa đến hạn*. BP1 (chọn Khoa Vô tuyến điện tử) lập phiếu tiến độ đợt 1 được 65% (mức Xanh), thẩm định Đạt; đợt 2 được 100%, thẩm định Đạt. Sau đó BP1 lập phiếu nghiệm thu với điểm 8,50 (xếp loại Giỏi); nộp lại khi đang chờ thẩm định bị chặn (409); thẩm định Đạt.

Sau mỗi bước, ca kiểm thử đối chiếu trạng thái đề tài trên `/api/detai` và kiểm tra đề tài có trong danh sách "có thể đăng ký / nộp" (lọc theo Khoa Vô tuyến điện tử). Cuối luồng, ca kiểm thử xác nhận:
- hồ sơ xuyên suốt có đủ 1 đề xuất, 1 đăng ký, 2 kế hoạch, 2 tiến độ, 1 nghiệm thu;
- MB07 năm 2026-2027 có đề tài này;
- nhật ký có dòng Thành công cho đủ 9 mã chức năng của luồng, gắn đúng mã phiếu.

### S — Sửa phiếu (N1), sửa hồ sơ đề tài (N2), tìm kiếm/lọc, năm học (N3) (37 ca)
Nhóm tự tạo phiếu và đề tài riêng nên không phụ thuộc trạng thái do các nhóm trước để lại.
- **N1 sửa phiếu (chỉ sửa nội dung dòng):** sửa phiếu đề xuất, đăng ký, tiến độ, nghiệm thu còn chờ thẩm định → 200, CSDL cập nhật, số phiếu/đợt/danh sách đề tài giữ nguyên, NHATKY ghi mã lập phiếu tương ứng với hành động Sửa. Gửi thiếu dòng hoặc thêm đề tài ngoài phiếu → 400. Kiểm tra lại quy tắc như lúc lập: trùng tên đề tài khác cùng năm → 409; đổi cán bộ hướng dẫn sang người đã đủ định mức → 400 R2; R1 (N3 lùi hạn đề xuất về hôm qua thì sửa phiếu đề xuất bị chặn, sau đó đặt lại hạn cũ); R3, R4, miền điểm 0–10 và phần trăm 0–100; xếp loại nghiệm thu tính lại theo điểm mới (R9). Phiếu đã có dòng được thẩm định (Đạt hoặc Không đạt) → 400, dữ liệu không đổi, NHATKY ghi Thất bại. N2, N3 gọi PUT → 403; phiếu không tồn tại → 404.
- **N2 sửa hồ sơ đề tài (`PUT /api/detai/{id}`):** đề tài đang chờ thẩm định nghiệm thu vẫn sửa được (NHATKY mã tạm 02.00.01); đề tài đã có kết luận nghiệm thu → 400. Trùng tên → 409; đổi cán bộ sang người đã đủ định mức → 400 R2; đổi sang người chưa đủ định mức → 200. N1, N3 → 403; đề tài không tồn tại → 404.
- **Tìm kiếm và lọc:** `tuKhoa` theo số phiếu, mã đề tài, tên đề tài; lọc Khoa (`idKVT`) cho đề xuất/tiến độ/nghiệm thu và Tiểu đoàn (`idDonVi`) cho đăng ký, đối chiếu số phiếu trong CSDL; `trangThaiThamDinh` (`ChoThamDinh` / `DaXong`) trên 4 danh sách, hai tập cộng lại bằng toàn bộ; giá trị sai → 400; lọc kết hợp phân trang trả đúng dòng thứ 2. Tài khoản lọc theo `tuKhoa`, `idNhom`, `biKhoa` khớp CSDL; Khoa/Viện và Đơn vị lọc theo `tuKhoa` (vẫn trả mảng, không phân trang).
- **Năm học (N3):** xem danh sách (đúng một năm đang mở); N1, N2 gọi cả 4 phương thức → 403; thêm năm 2027-2028; thêm sai (mã sai dạng, trùng mã, kế hoạch đợt 2 < đợt 1, ngày kết thúc trước ngày bắt đầu, điểm 11, định mức 0, thiếu hạn) bị chặn; sửa tham số R2/R3/R4/hạn; chuyển năm đang mở qua lại, luôn đúng một năm `DangMo = 1`; không bỏ mở và không xóa được năm đang mở; không xóa được năm đã có đề tài (409); xóa năm chưa có đề tài → 200; NHATKY mã tạm 03.00.13 cho Thêm/Sửa/Xóa; CSDL chặn trực tiếp hai năm cùng mở bằng chỉ mục `UX_NAMHOC_DangMo`.

## 6. Kết quả chạy thật

### 6.1. Diễn biến

| Lần | Điều kiện | Kết quả | Ghi chú |
|---|---|---|---|
| 1 | CSDL nạp sạch; API ở `http://localhost:5281` (cổng 5280 đang được chương trình khác dùng) | 178 ca: **176 Đạt, 2 Lỗi** (C20, C21) | Cả 2 ca lỗi do **kỳ vọng của script sai**, không phải lỗi hệ thống. Khi không truyền `idNamHoc`, API cảnh báo trả mọi năm học: C20 có thêm `25.KB.01` (vẫn thuộc Khoa B) nhưng script chỉ chấp nhận mã `26.KB.`; C21 có các đề tài `25.KA.*` mà TĐ1 đăng ký Đạt năm 2025-2026, nhưng script chỉ đối chiếu với phiếu DK-2026-001. Đã sửa: C20 nhận mọi mã `nn.KB.`; C21 lọc `idNamHoc=2026-2027`. Không sửa mã nguồn hệ thống |
| 2 | Nạp sạch lại (`--nap-lai-csdl`), cùng API | 178 ca: **178 Đạt, 0 Lỗi** | Kết quả chính thức của Bước 5 |
| 3 | Nghiệm thu (Bước 6): API ở cổng chuẩn `http://localhost:5280`, nạp sạch bằng `--nap-lai-csdl` | 178 ca: **178 Đạt, 0 Lỗi** | Script giữ nguyên như lần 2; kết quả từng ca trùng với lần 2 |
| 4 | Sau khi cập nhật dữ liệu mẫu `02_seed.sql` (tên khoa/viện, tài khoản, cán bộ hướng dẫn, học viên, đề tài) và chỉnh lại các ca kiểm chuỗi tên; API ở `http://localhost:5281` (cổng 5280 đang có phiên chạy `start.ps1` của nhóm), nạp sạch bằng `--nap-lai-csdl` | 178 ca: **178 Đạt, 0 Lỗi** | Kết quả chính thức của bản dữ liệu mẫu lần 1. Kèm theo `03_kiemthu_csdl.sql`: 22/22 ĐẠT |
| 5 | Sau khi đối chiếu lại quy trình: bỏ phạm vi trên tài khoản (BP1, BP2 đều thuộc Ban QLKHQS), còn 4 tài khoản theo 3 nhóm N1/N2/N3, N1 chọn Khoa/Viện hoặc Tiểu đoàn khi lập phiếu; cập nhật dữ liệu mẫu (thủ trưởng Tiểu đoàn, 10 học viên 2026-2027). Viết lại nhóm B, C, E; nhóm A, D, F, H đổi tài khoản và thêm Khoa/Tiểu đoàn vào thân yêu cầu. API ở `http://localhost:5281` (cổng 5280 đang có phiên `start.ps1` của nhóm), nạp sạch bằng `--nap-lai-csdl` | 177 ca: **177 Đạt, 0 Lỗi** | Kết quả chính thức của bản bỏ phạm vi trên tài khoản. Kèm theo `03_kiemthu_csdl.sql`: 22/22 ĐẠT |
| 7 | Sau khi thêm quyền Sửa cho N1 (4 loại phiếu), Sửa hồ sơ đề tài cho N2, tìm kiếm/lọc, quản lý năm học cho N3 (cột `DangMo`): thêm nhóm S (37 ca). API mới ở cổng chuẩn `http://localhost:5280`, nạp sạch bằng `--nap-lai-csdl` | 231 ca: **231 Đạt, 0 Lỗi** | Kết quả chính thức hiện hành, chi tiết ở mục 6.2. Chạy 2 lần, cả 2 lần 231/231 |
| 6 | Sau khi phân trang các API danh sách (`trang`, `kichThuoc`; `tongSo`, `tongHop` tính trên toàn tập lọc): thêm nhóm P (17 ca); các ca đọc danh sách ở nhóm A, C, E, F, H chuyển sang định dạng mới (`danhSach`, `tongSo`; nhật ký bỏ tham số `soDong`). API ở `http://localhost:5281`, nạp sạch bằng `--nap-lai-csdl` | 194 ca: **194 Đạt, 0 Lỗi** | Lần chạy đầu sau khi sửa cũng 194/194 |

Sau mỗi lần chạy, CSDL đã được nạp sạch lại (`01_schema.sql` + `02_seed.sql`).

### 6.2. Kết quả lần chạy chính thức (sau khi thêm Sửa, tìm kiếm/lọc và năm học)

Chạy lúc 16:21:21 7/12/2026 — API http://localhost:5280 — 231 ca: 231 Đạt, 0 Lỗi.

| Nhóm | Nội dung | Số ca | Đạt | Lỗi |
|---|---|---:|---:|---:|
| A | Xác thực & phiên | 19 | 19 | 0 |
| B | Phân quyền N1 / N2 / N3 | 21 | 21 | 0 |
| C | Toàn Học viện & chọn Khoa/Tiểu đoàn | 26 | 26 | 0 |
| D | Toàn vẹn nghiệp vụ & dữ liệu biên | 50 | 50 | 0 |
| E | Quản trị & nhật ký | 26 | 26 | 0 |
| F | Báo cáo & CSV | 13 | 13 | 0 |
| P | Phân trang | 17 | 17 | 0 |
| H | Luồng trọn vòng | 22 | 22 | 0 |
| S | Sửa phiếu, sửa đề tài, tìm kiếm & năm học | 37 | 37 | 0 |
| | **Tổng** | **231** | **231** | **0** |

| Mã | Ca kiểm thử | Kết quả |
|---|---|---|
| A01 | Đăng nhập đúng → 200, có token, nhóm N1, không còn trường phạm vi, phiên hết hạn sau 8 giờ | Đạt |
| A02 | Sai mật khẩu và sai tên đăng nhập → cùng 401, cùng thông báo (không lộ tài khoản tồn tại) | Đạt |
| A03 | Bỏ trống tên đăng nhập/mật khẩu → 400 | Đạt |
| A04 | Đăng nhập đúng sau khi sai → bộ đếm sai mật khẩu về 0 | Đạt |
| A05 | Sai lần 1–4 → 401 | Đạt |
| A06 | Sai lần thứ 5 → 403, báo tài khoản đã bị khóa | Đạt |
| A07 | Đã khóa: nhập đúng mật khẩu vẫn bị từ chối 403 | Đạt |
| A08 | CSDL ghi BiKhoa = 1, LanSaiDangNhap = 5 | Đạt |
| A09 | Quản trị mở khóa → đăng nhập lại được | Đạt |
| A10 | GET /xacthuc/toi với token hợp lệ → 200 đúng người | Đạt |
| A11 | Không có token / token rác → 401 kèm thông báo tiếng Việt | Đạt |
| A12 | Đăng xuất → token đó bị từ chối ngay (401) | Đạt |
| A13 | Đăng xuất không ảnh hưởng phiên khác của cùng tài khoản | Đạt |
| A14 | Khóa tài khoản đang có 2 phiên → cả 2 token bị 401 ngay | Đạt |
| A15 | Quản trị thu hồi phiên → token của phiên đó bị 401 | Đạt |
| A16 | Đổi mật khẩu: sai mật khẩu cũ → 400 | Đạt |
| A17 | Đổi mật khẩu: mật khẩu mới < 6 ký tự → 400 | Đạt |
| A18 | Đổi mật khẩu thành công → mật khẩu cũ 401, mật khẩu mới 200 | Đạt |
| A19 | Đổi lại mật khẩu mẫu 123456 | Đạt |
| B01 | N1 (BP1) thẩm định phiếu đề xuất → 403 | Đạt |
| B02 | N1 thẩm định phiếu đăng ký → 403 | Đạt |
| B03 | N1 cập nhật đăng ký → 403 | Đạt |
| B04 | N1 thẩm định tiến độ → 403 | Đạt |
| B05 | N1 thẩm định nghiệm thu → 403 | Đạt |
| B06 | N1 mở phiếu kiểm tra tại chỗ / ghi kết luận → 403 | Đạt |
| B07 | N1 (cả 2 tài khoản BP1) gọi API quản trị (tài khoản, nhật ký) → 403 | Đạt |
| B08 | N2 (BP2) lập phiếu đề xuất → 403 | Đạt |
| B09 | N2 lập phiếu đăng ký → 403 | Đạt |
| B10 | N2 lập phiếu tiến độ → 403 | Đạt |
| B11 | N2 lập phiếu nghiệm thu → 403 | Đạt |
| B12 | N2 gọi API quản trị (tài khoản, danh mục) → 403 | Đạt |
| B13 | N3 (Quản trị) lập cả 4 loại phiếu → 403 | Đạt |
| B14 | N3 thẩm định cả 4 loại phiếu, cập nhật đăng ký → 403 | Đạt |
| B15 | N3 xem báo cáo MB05/MB06/MB07, xuất CSV → 403 | Đạt |
| B16 | N3 xem cảnh báo, danh sách / mở kiểm tra tại chỗ → 403 | Đạt |
| B17 | N3 gọi API quản trị, tra cứu đề tài → 200 | Đạt |
| B18 | N2 xem báo cáo MB05/MB06/MB07, CSV → 200 | Đạt |
| B19 | N2 xem cảnh báo, danh sách kiểm tra tại chỗ, tra cứu, danh sách 4 loại phiếu → 200 | Đạt |
| B20 | N1 lập & xuất CSV báo cáo MB05/MB06/MB07 toàn Học viện → 200 | Đạt |
| B21 | N1 xem cảnh báo, danh sách kiểm tra tại chỗ, tra cứu, danh sách 4 loại phiếu → 200 | Đạt |
| C01 | N1: danh sách phiếu đề xuất có phiếu của cả Viện CNTT (KA) và Khoa VTĐT (KB) | Đạt |
| C02 | N1: danh sách phiếu tiến độ có phiếu của cả KA và KB | Đạt |
| C03 | N1: danh sách phiếu nghiệm thu có phiếu của cả KA và KB | Đạt |
| C04 | N1: danh sách phiếu đăng ký có phiếu của cả Tiểu đoàn 1 và Tiểu đoàn 2 | Đạt |
| C05 | N1 mở chi tiết phiếu của mọi Khoa/Tiểu đoàn (DX-2026-002, TD-2026-001, NT-2025-002, DK-2026-002) → 200 | Đạt |
| C06 | N1 tra cứu: thấy đề tài cả KA và KB; lọc idKVT=KB → chỉ đề tài KB | Đạt |
| C07 | N1 xem hồ sơ đề tài 26.KA.03 (Tiểu đoàn 2 thực hiện) → thấy đăng ký, kế hoạch, tiến độ | Đạt |
| C08 | Lập phiếu đề xuất không chọn Khoa/Viện → 400 | Đạt |
| C09 | Lập phiếu đề xuất với Khoa/Viện không tồn tại (KX) → 400 | Đạt |
| C10 | BP1 chọn KB khi lập phiếu đề xuất → phiếu thuộc KB, TenKVT "Khoa Vô tuyến điện tử", mã đề tài 26.KB.nn, người lập là bp1.troly2 | Đạt |
| C11 | Lập phiếu đăng ký không chọn Tiểu đoàn → 400 | Đạt |
| C12 | Lập phiếu đăng ký với Tiểu đoàn không tồn tại (TD9) → 400 | Đạt |
| C13 | Lập phiếu tiến độ không chọn Khoa/Viện → 400 | Đạt |
| C14 | Lập phiếu tiến độ chọn KA cho đề tài 26.KB.04 → 400 "không thuộc Khoa/Viện đã chọn" | Đạt |
| C15 | Lập phiếu nghiệm thu chọn KA cho đề tài 25.KB.01 → 400 "không thuộc Khoa/Viện đã chọn" | Đạt |
| C16 | Lập phiếu nghiệm thu không chọn Khoa/Viện → 400 | Đạt |
| C17 | Đề tài có thể nộp tiến độ đợt 1: chọn KB → chỉ đề tài KB (có 26.KB.04); chọn KA → chỉ đề tài KA (có 26.KA.04) | Đạt |
| C18 | Đề tài có thể nộp tiến độ / nghiệm thu mà không chọn Khoa/Viện → 400 | Đạt |
| C19 | Đề tài đủ điều kiện nghiệm thu: chọn KA → có 25.KA.02, chỉ đề tài KA; chọn KB → không có đề tài KA | Đạt |
| C20 | N1: cảnh báo năm 2026-2027 (mọi mức) có đề tài của cả KA và KB | Đạt |
| C21 | N1: xem được danh sách phiếu kiểm tra tại chỗ (có KT-2026-001) | Đạt |
| C22 | MB05 do N1 lập: phạm vi "Toàn Học viện", tổng hợp đủ 2 Khoa/Viện và 2 Tiểu đoàn | Đạt |
| C23 | MB06 đợt 1 do N1 lập: có đề tài của cả KA và KB | Đạt |
| C24 | MB07 2025-2026 do N1 lập: có đề tài của cả KA và KB | Đạt |
| C25 | CSV MB05 do N1 xuất: ghi "Phạm vi: Toàn Học viện", có cả 2 Khoa/Viện và 2 Tiểu đoàn | Đạt |
| C26 | BP1 chọn Tiểu đoàn 1 khi lập phiếu đăng ký 26.KB.08 → phiếu ghi TD1, người lập là người của phiên | Đạt |
| D01 | R2: TS Nguyễn Văn Minh đã đủ 3 đề tài, đề xuất thêm 1 → 400 R2 | Đạt |
| D02 | R2: một phiếu có 4 đề tài cùng một cán bộ mới (0 + 4 > 3) → 400 R2 | Đạt |
| D03 | Tên đề tài trống (chỉ khoảng trắng) → 400 | Đạt |
| D04 | Tên đề tài 251 ký tự → 400 vượt quá 250 | Đạt |
| D05 | Tên đề tài đúng 250 ký tự (biên trên) → 200 | Đạt |
| D06 | Cán bộ hướng dẫn trống → 400 | Đạt |
| D07 | Hai đề tài trùng tên trong một phiếu (khác hoa/thường) → 400 | Đạt |
| D08 | Trùng tên đề tài đã đề xuất trong năm học (tên của 26.KA.01) → 409 | Đạt |
| D09 | R1: đề xuất vào năm học đã quá hạn đề xuất (2025-2026) → 400 R1 | Đạt |
| D10 | Năm học không tồn tại → 400 | Đạt |
| D11 | R4: điểm TBNH 6,99 (< 7,00) → 400 R4 | Đạt |
| D12 | Điểm TBNH 10,01 (> 10) → 400 | Đạt |
| D13 | Điểm TBNH âm → 400 | Đạt |
| D14 | Điểm TBNH có 3 chữ số thập phân → 400 | Đạt |
| D15 | R3: 4 học viên (> 3) → 400 R3 | Đạt |
| D16 | Học viên sai định dạng "MaHV - HoTen" → 400 | Đạt |
| D17 | Mã học viên lặp trong danh sách → 400 | Đạt |
| D18 | Đăng ký trùng đề tài đã có đăng ký Đạt → 409 | Đạt |
| D19 | R6: đăng ký đề tài có đề xuất chưa thẩm định → 400 R6 | Đạt |
| D20 | R6: đăng ký đề tài có đề xuất Không đạt → 400 R6 | Đạt |
| D21 | R1: đăng ký đề tài của năm học đã quá hạn đăng ký → 400 R1 | Đạt |
| D22 | Một đề tài lặp 2 lần trong phiếu đăng ký → 400 | Đạt |
| D23 | Điểm TBNH đúng 7,00 (biên dưới) → 200 | Đạt |
| D24 | Đăng ký (cho Tiểu đoàn 1) đề tài đang có đăng ký chờ thẩm định của Tiểu đoàn 2 → 409 | Đạt |
| D25 | Cập nhật đăng ký khi không còn đề tài Đạt chưa có kế hoạch → 409 | Đạt |
| D26 | Phần trăm thực tế 100,01 (> 100) → 400 | Đạt |
| D27 | Phần trăm thực tế âm → 400 | Đạt |
| D28 | Đợt tiến độ = 3 → 400 | Đạt |
| D29 | Tiến độ cho đề tài chưa cập nhật đăng ký (chưa có kế hoạch) → 400 | Đạt |
| D30 | Nộp lại tiến độ đợt 1 khi đợt 1 đã Đạt → 409 | Đạt |
| D31 | Thẩm định lại dòng đã kết luận → 409, không ghi đè | Đạt |
| D32 | Sau D31, kết luận của 26.KA.01 vẫn là Đạt | Đạt |
| D33 | Kết luận thẩm định ngoài miền (chỉ Dat/KhongDat) → 400 | Đạt |
| D34 | Thẩm định đề tài không thuộc phiếu → 400 | Đạt |
| D35 | Thẩm định phiếu không tồn tại → 404 | Đạt |
| D36 | Nghiệm thu đề tài mới chỉ Đạt tiến độ đợt 1 (26.KA.08) → 400 thiếu đợt 2 | Đạt |
| D37 | Nghiệm thu đề tài chưa có tiến độ Đạt nào → 400 thiếu đợt 1, 2 | Đạt |
| D38 | Điểm nghiệm thu 10,5 (> 10) → 400 | Đạt |
| D39 | Thiếu điểm nghiệm thu → 400 | Đạt |
| D40 | Nghiệm thu điểm 4,99 → 200, API xếp loại "Không đạt" | Đạt |
| D41 | R9: thẩm định Đạt khi điểm < 5 → 400 R9 | Đạt |
| D42 | R9: kết luận Không đạt cho điểm < 5 → 200 | Đạt |
| D43 | Thẩm định lại phiếu nghiệm thu đã kết luận → 409 | Đạt |
| D44 | Mở phiếu kiểm tra với ngày sau hôm nay → 400 | Đạt |
| D45 | Mở phiếu kiểm tra cho đề tài chưa có kế hoạch → 400 | Đạt |
| D46 | Mở phiếu kiểm tra thứ 2 khi đề tài còn phiếu chưa kết luận → 409 | Đạt |
| D47 | Kiến nghị ngoài miền (Tiếp tục/Điều chỉnh/Dừng) → 400 | Đạt |
| D48 | Phần trăm kiểm tra 130 → 400 | Đạt |
| D49 | Ghi kết luận → 200; ghi lần 2 → 409 (không ghi đè) | Đạt |
| D50 | Sau khi kết luận, mở phiếu kiểm tra mới cho đề tài → 200 | Đạt |
| E01 | Tạo tài khoản trùng tên đăng nhập → 409 | Đạt |
| E02 | Mật khẩu < 6 ký tự → 400 | Đạt |
| E03 | Tên đăng nhập có dấu → 400 | Đạt |
| E04 | Họ tên trống → 400 | Đạt |
| E05 | Nhóm ngoài N1/N2/N3 → 400 | Đạt |
| E06 | Tạo tài khoản N1 hợp lệ (không gán Khoa/Đơn vị) → 200, đăng nhập được với nhóm N1 | Đạt |
| E07 | Tài khoản N1 mới: xem báo cáo toàn Học viện → 200, gọi API quản trị → 403 | Đạt |
| E08 | Quản trị tự khóa chính mình → 400 | Đạt |
| E09 | Quản trị tự đổi nhóm của chính mình → 400 | Đạt |
| E10 | Mở khóa tài khoản đang không bị khóa → 409 | Đạt |
| E11 | Đặt lại mật khẩu < 6 ký tự → 400 | Đạt |
| E12 | Đổi nhóm N1 → N2: token cấp trước khi đổi bị áp nhóm mới ngay (lập phiếu đề xuất → 403) | Đạt |
| E13 | Đổi nhóm N2 → N3: cùng token gọi API quản trị → 200 ngay | Đạt |
| E14 | Sửa họ tên, chức vụ → 200; danh sách tài khoản không còn cột phạm vi (ID_KVT, ID_DonVi, PhamVi) | Đạt |
| E15 | Thêm khoa trùng mã → 409 | Đạt |
| E16 | Xóa khoa đang được tham chiếu → 409 | Đạt |
| E17 | Thêm rồi xóa đơn vị chưa được tham chiếu → 200 | Đạt |
| E18 | Cấu hình nhật ký ngoài miền (SoNgayLuu âm, GhiTruyXuat = 2) → 400 | Đạt |
| E19 | Nhật ký ghi tạo tài khoản thành công (03.00.04, Thêm, Thành công) | Đạt |
| E20 | Nhật ký ghi cả thao tác bị từ chối (tạo tài khoản lỗi → Thất bại) | Đạt |
| E21 | Nhật ký ghi đăng nhập thất bại (03.00.01) | Đạt |
| E22 | Nhật ký ghi lập phiếu đề xuất bị từ chối (R2…) là Thất bại | Đạt |
| E23 | Nhật ký ghi khóa/mở khóa tài khoản (03.00.07) | Đạt |
| E24 | Trigger chặn UPDATE trên NHATKY (sqlcmd báo lỗi, không dòng nào bị sửa) | Đạt |
| E25 | Trigger chặn DELETE trên NHATKY (số dòng không đổi) | Đạt |
| E26 | Xem nhật ký với số trang 0 → 400 | Đạt |
| F01 | MB05: 200, mẫu MB05, năm học 2026-2027, phạm vi Toàn Học viện | Đạt |
| F02 | MB05: tổng "đề tài đề xuất" theo khoa = tổng số dòng danh sách (tongSo, tính trên toàn tập) | Đạt |
| F03 | MB05: tổng "đề tài đăng ký" theo khoa = tổng theo đơn vị | Đạt |
| F04 | MB06 đợt 1: 26.KA.02 và 26.KA.04 ở mức Đỏ; số Đỏ theo khoa khớp danh sách | Đạt |
| F05 | MB06: số "đã nộp" và số "có kế hoạch" theo khoa khớp danh sách chi tiết | Đạt |
| F06 | MB06 thiếu đợt → 400 | Đạt |
| F07 | MB07 2025-2026: 3 đề tài, 2 đã nghiệm thu (1 Giỏi, 1 Không đạt), 1 chờ thẩm định | Đạt |
| F08 | Báo cáo với năm học không tồn tại / bỏ trống năm học → 400 | Đạt |
| F09 | CSV MB05: 200, text/csv, BOM UTF-8 (EF BB BF), có tên tệp, mọi dòng là ô trong ngoặc kép phân cách dấu phẩy, tiếng Việt đúng | Đạt |
| F10 | CSV MB06: 200, text/csv, BOM UTF-8 (EF BB BF), có tên tệp, mọi dòng là ô trong ngoặc kép phân cách dấu phẩy, tiếng Việt đúng | Đạt |
| F11 | CSV MB07: 200, text/csv, BOM UTF-8 (EF BB BF), có tên tệp, mọi dòng là ô trong ngoặc kép phân cách dấu phẩy, tiếng Việt đúng | Đạt |
| F12 | CSV MB05: số thập phân dùng dấu chấm ("7.85"), không lẫn với dấu phân cách cột | Đạt |
| F13 | Xem/xuất báo cáo được ghi nhật ký (03.00.12) | Đạt |
| P01 | Không truyền tham số: cả 14 API danh sách trả { danhSach, tongSo, trang = 1, kichThuoc = 10, tongTrang } đúng số dòng | Đạt |
| P02 | Tra cứu đề tài kichThuoc=5: trang 1 và trang 2 mỗi trang 5 dòng, không trùng, nối lại đúng 10 dòng đầu của toàn bộ kết quả | Đạt |
| P03 | Tra cứu đề tài: tongSo = số đề tài trong CSDL, như nhau ở mọi trang và mọi cỡ trang; tongTrang = ⌈tongSo / kichThuoc⌉ | Đạt |
| P04 | Tra cứu kichThuoc=1: chỉ 1 dòng nhưng tongHop.TheoTrangThai cộng lại = tongSo = số đề tài năm 2026-2027 trong CSDL | Đạt |
| P05 | Trang vượt tongTrang → 200, danhSach rỗng, tongSo giữ nguyên | Đạt |
| P06 | trang=0 và trang=-1 → 400, thông báo tiếng Việt nêu tham số trang | Đạt |
| P07 | kichThuoc=500, 101, 0 → 400 (tiếng Việt, nêu khoảng 1–100); biên kichThuoc=1 và 100 → 200 | Đạt |
| P08 | Cả 14 API danh sách chặn trang=0 và kichThuoc=500 → 400 | Đạt |
| P09 | kichThuoc không phải số (abc) → 400 tiếng Việt | Đạt |
| P10 | Phiếu đề xuất kichThuoc=2: trang 1, 2 không trùng; tongSo = số phiếu trong CSDL; tongHop.SoChoThamDinh = số đề tài chờ thẩm định trong CSDL | Đạt |
| P11 | Cảnh báo kichThuoc=1 (mọi mức): 1 dòng; SoDo + SoVang + SoXanh + SoChuaDenHan = tongSo; SoDo = số dòng Đỏ trong CSDL | Đạt |
| P12 | Tài khoản kichThuoc=1: tongSo = số tài khoản trong CSDL; tongHop.SoBiKhoa khớp CSDL; có tongHop.SoPhienConHieuLuc | Đạt |
| P13 | Nhật ký kichThuoc=5: trang 1, 2 mỗi trang 5 dòng, mã giảm dần liên tục qua 2 trang (mới nhất trước); tongSo = số dòng NHATKY | Đạt |
| P14 | MB06 kichThuoc=2: danh sách chi tiết 2 dòng/trang, trang 2 khác trang 1; TheoKhoa vẫn đủ (tổng "có kế hoạch" = tongSo), giống nhau ở 2 trang | Đạt |
| P15 | CSV MB05 không phân trang (kể cả khi gửi trang=2&kichThuoc=1): có đủ 16 đề tài của báo cáo | Đạt |
| P16 | API dropdown (danh mục Khoa, Đơn vị, Năm học, đề tài có thể nộp, nhóm quyền) vẫn trả mảng, không phân trang | Đạt |
| P17 | Kiểm tra tại chỗ kichThuoc=1: tongSo = số phiếu kiểm tra trong CSDL, tongTrang = tongSo | Đạt |
| H01 | BP1 lập phiếu đề xuất cho Khoa VTĐT → 200, mã đề tài dạng 26.KB.nn | Đạt |
| H02 | Trạng thái: Chờ thẩm định đề xuất | Đạt |
| H03 | BP2 thẩm định đề xuất Đạt → trạng thái Đã duyệt (trong danh mục) | Đạt |
| H04 | Đề tài xuất hiện trong danh sách có thể đăng ký | Đạt |
| H05 | BP1 lập phiếu đăng ký cho Tiểu đoàn 2 (2 học viên, điểm 8,20) → 200; trạng thái Chờ thẩm định đăng ký | Đạt |
| H06 | Thẩm định đăng ký Đạt → trạng thái Đăng ký đạt - chờ cập nhật | Đạt |
| H07 | Cập nhật đăng ký → sinh 2 dòng kế hoạch; trạng thái Đang thực hiện | Đạt |
| H08 | Kế hoạch theo tham số năm học: đợt 1 hạn 20/12/2026 – 60%, đợt 2 hạn 31/03/2027 – 100% | Đạt |
| H09 | Hỗ trợ quyết định: đề tài mới ở mức "Chưa đến hạn" (đợt 1) | Đạt |
| H10 | Đề tài xuất hiện trong danh sách có thể nộp tiến độ đợt 1 khi chọn Khoa VTĐT | Đạt |
| H11 | BP1 lập phiếu tiến độ đợt 1 (Khoa VTĐT) (65%) → trạng thái Chờ thẩm định tiến độ đợt 1 | Đạt |
| H12 | Tiến độ 65% ≥ kế hoạch 60%, nộp đúng hạn → mức Xanh | Đạt |
| H13 | Thẩm định tiến độ đợt 1 Đạt → Đang thực hiện - tiến độ đợt 1 đạt | Đạt |
| H14 | BP1 lập phiếu tiến độ đợt 2 (Khoa VTĐT) (100%) → 200 | Đạt |
| H15 | Thẩm định tiến độ đợt 2 Đạt → Đang thực hiện - tiến độ đợt 2 đạt | Đạt |
| H16 | Đề tài xuất hiện trong danh sách đủ điều kiện nghiệm thu khi chọn Khoa VTĐT | Đạt |
| H17 | BP1 lập phiếu nghiệm thu (Khoa VTĐT) điểm 8,50 → xếp loại Giỏi; trạng thái Chờ thẩm định nghiệm thu | Đạt |
| H18 | Nộp nghiệm thu lần 2 khi đang chờ thẩm định → 409 | Đạt |
| H19 | Thẩm định nghiệm thu Đạt → trạng thái Đã nghiệm thu | Đạt |
| H20 | Hồ sơ xuyên suốt đủ: 1 đề xuất, 1 đăng ký, 2 kế hoạch, 2 tiến độ, 1 nghiệm thu | Đạt |
| H21 | MB07 2026-2027 có đề tài với điểm 8,50, xếp loại Giỏi, kết luận Đạt | Đạt |
| H22 | Nhật ký có dòng Thành công cho đủ 9 chức năng của luồng, gắn đúng mã phiếu | Đạt |
| S01 | N1 sửa phiếu đề xuất còn chờ thẩm định (đổi tên, mục tiêu, bộ môn) → 200; DETAI cập nhật; số phiếu và danh sách đề tài giữ nguyên | Đạt |
| S02 | Sửa phiếu đề xuất ghi NHATKY: mã 01.01.01, hành động Sửa, Thành công, đối tượng PHIEUDEXUAT <số phiếu> | Đạt |
| S03 | Sửa phiếu thiếu dòng hoặc thêm đề tài ngoài phiếu → 400 (chỉ sửa nội dung dòng, không thêm/bớt đề tài) | Đạt |
| S04 | Sửa phiếu đề xuất trùng tên đề tài khác cùng năm học (26.KA.01) → 409 | Đạt |
| S05 | Sửa phiếu đổi cán bộ hướng dẫn sang người đã đủ định mức (TS Nguyễn Văn Minh) → 400 R2 | Đạt |
| S06 | Sửa phiếu bỏ trống tên đề tài → 400 tiếng Việt | Đạt |
| S07 | N2, N3 gọi PUT sửa phiếu → 403; phiếu không tồn tại → 404 | Đạt |
| S08 | R1: N3 đặt hạn đề xuất 2026-2027 về hôm qua → N1 sửa phiếu đề xuất bị chặn 400 R1; đặt lại hạn cũ → 200 | Đạt |
| S09 | Phiếu đề xuất đã có dòng được thẩm định → N1 sửa bị chặn 400; DETAI không đổi; NHATKY ghi Thất bại | Đạt |
| S10 | N1 sửa phiếu đăng ký còn chờ (thêm học viên, điểm 8,50) → 200; CT_PHIEUDANGKY cập nhật; NHATKY 01.01.04 Sửa | Đạt |
| S11 | Sửa phiếu đăng ký: điểm 6 → 400 R4; 4 học viên → 400 R3; điểm 11 → 400 (0–10); dữ liệu giữ giá trị đã sửa | Đạt |
| S12 | Phiếu đăng ký đã thẩm định (Không đạt) → N1 sửa bị chặn 400 | Đạt |
| S13 | N1 sửa phiếu tiến độ còn chờ: 75,5% → 200, đợt giữ nguyên, NHATKY 01.02.01 Sửa; 120% → 400 | Đạt |
| S14 | Phiếu tiến độ đã thẩm định → N1 sửa bị chặn 400; phần trăm giữ 75,5 | Đạt |
| S15 | N1 sửa phiếu nghiệm thu còn chờ: điểm 9,20 → 200, xếp loại tính lại Xuất sắc (R9), NHATKY 01.03.01 Sửa; điểm 10,5 → 400 | Đạt |
| S16 | N2 sửa hồ sơ đề tài đang chờ thẩm định nghiệm thu → 200; DETAI cập nhật; NHATKY mã 02.00.01 Sửa Thành công | Đạt |
| S17 | Sau khi nghiệm thu được kết luận Đạt: N1 sửa phiếu nghiệm thu → 400; N2 sửa hồ sơ đề tài → 400 (đã có kết luận nghiệm thu) | Đạt |
| S18 | N2 sửa hồ sơ: trùng tên đề tài khác cùng năm → 409; đổi cán bộ hướng dẫn sang người đã đủ định mức → 400 R2; bỏ trống cán bộ → 400 | Đạt |
| S19 | N2 đổi cán bộ hướng dẫn sang người chưa đủ định mức → 200; CanBoHD, BoMon cập nhật | Đạt |
| S20 | N1, N3 gọi PUT /api/detai/{id} → 403; đề tài không tồn tại → 404 | Đạt |
| S21 | Danh sách phiếu đề xuất tuKhoa theo số phiếu, mã đề tài, tên đề tài → đều chỉ trả đúng phiếu chứa đề tài đó | Đạt |
| S22 | Lọc Khoa (idKVT) cho đề xuất/tiến độ/nghiệm thu, lọc Tiểu đoàn (idDonVi) cho đăng ký: mọi dòng đúng đơn vị, tongSo = số phiếu trong CSDL | Đạt |
| S23 | Lọc trạng thái thẩm định (ChoThamDinh / DaXong) trên 4 danh sách phiếu: đúng điều kiện, hai tập cộng lại bằng toàn bộ | Đạt |
| S24 | trangThaiThamDinh không hợp lệ → 400 tiếng Việt | Đạt |
| S25 | Lọc kết hợp phân trang (idKVT=KA, còn chờ, kichThuoc=1, trang=2): tongSo khớp tập lọc, trả đúng dòng thứ 2 | Đạt |
| S26 | Tài khoản: tuKhoa, lọc nhóm, lọc trạng thái khóa khớp CSDL; nhóm không hợp lệ → 400 | Đạt |
| S27 | Khoa/Viện và Đơn vị: tuKhoa trả mảng các dòng khớp (không phân trang); từ khóa không khớp → mảng rỗng | Đạt |
| S28 | N3 xem năm học: đủ năm trong CSDL, đúng một năm đang mở (2026-2027), có số đề tài | Đạt |
| S29 | N1, N2 gọi GET/POST/PUT/DELETE /api/quantri/namhoc → 403 cả 8 yêu cầu | Đạt |
| S30 | N3 thêm năm học 2027-2028 (không mở) → 200; NAMHOC có năm mới, DangMo = 0; NHATKY 03.00.13 Thêm | Đạt |
| S31 | Thêm năm học sai: mã sai dạng → 400; trùng mã → 409; kế hoạch đợt 2 < đợt 1, ngày kết thúc trước ngày bắt đầu, điểm 11, định mức 0, thiếu hạn → 400 | Đạt |
| S32 | N3 sửa tham số năm 2027-2028 (R2 = 4, R3 = 4, R4 = 6,50, hạn đề xuất 30/11/2027) → 200; CSDL cập nhật; NHATKY 03.00.13 Sửa | Đạt |
| S33 | Chuyển năm đang mở sang 2027-2028 → 200; CSDL chỉ còn đúng 1 năm DangMo = 1 là 2027-2028; danh mục năm học trả DangMo | Đạt |
| S34 | Bỏ mở năm đang mở (DangMo = false) → 400; xóa năm đang mở → 400; vẫn đúng 1 năm mở | Đạt |
| S35 | Chuyển lại năm mở về 2026-2027 → 200; xóa năm 2025-2026 đã có đề tài → 409, năm vẫn còn | Đạt |
| S36 | Xóa năm 2027-2028 (chưa có đề tài, không mở) → 200; NAMHOC không còn năm này; NHATKY 03.00.13 Xóa | Đạt |
| S37 | CSDL chặn trực tiếp hai năm cùng mở (UPDATE NAMHOC SET DangMo = 1 vi phạm UX_NAMHOC_DangMo) | Đạt |
