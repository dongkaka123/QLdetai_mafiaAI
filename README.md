# HTTT quản lý đề tài NCKH của học viên, sinh viên — Nhóm 13

| Thành phần | Công nghệ | Địa chỉ |
|---|---|---|
| CSDL | SQL Server LocalDB `(localdb)\MSSQLLocalDB`, CSDL `QL_DeTai_NCKH_Nhom13` | `database/` |
| API | ASP.NET Core 8 Web API + Dapper | http://localhost:5280 (Swagger: `/swagger`) |
| Giao diện | React 18 + TypeScript + Vite 5 | http://localhost:5273 |

## 1. Chạy

Cần có: SQL Server Express LocalDB, `sqlcmd`, .NET SDK 8, Node.js (kèm npm).

```powershell
cd src
.\start.ps1               # lần đầu tự tạo CSDL; các lần sau giữ nguyên dữ liệu
.\start.ps1 -TaoLaiCSDL   # xóa và tạo sạch lại CSDL (01_schema.sql + 02_seed.sql) rồi chạy
```

Nếu máy chặn chạy script: `powershell -ExecutionPolicy Bypass -File .\start.ps1`.

`start.ps1` làm lần lượt các việc sau:

1. Kiểm tra các công cụ cần có.
2. Kiểm tra cổng 5280 và 5273. Nếu cổng đang bị chiếm, script báo tên và đường dẫn chương trình rồi dừng; script không tắt chương trình nào.
3. Nạp CSDL nếu chưa có.
4. Chạy `dotnet build`, và `npm install` nếu chưa có thư mục `node_modules`.
5. Mở hai cửa sổ "NCKH API" và "NCKH Giao dien", rồi mở trình duyệt.

Muốn dừng chương trình thì đóng hai cửa sổ đó.

Chạy tay (không dùng script):

```powershell
sqlcmd -S "(localdb)\MSSQLLocalDB" -E -I -b -f 65001 -i database\01_schema.sql
sqlcmd -S "(localdb)\MSSQLLocalDB" -E -I -b -f 65001 -i database\02_seed.sql
cd backend\NCKH.Api; dotnet run          # cửa sổ 1
cd frontend; npm install; npm run dev    # cửa sổ 2
```

Mặc định hệ thống tính ngày theo ngày của máy. Dữ liệu mẫu được dựng cho ngày demo **07/12/2026**; hạn đề xuất và hạn đăng ký năm học 2026-2027 đặt là 31/12/2026.

## 2. Tài khoản mẫu (mật khẩu chung: `123456`)

BP1 và BP2 đều thuộc Ban QLKHQS. Khoa/Viện và Tiểu đoàn là đơn vị bên ngoài gửi hồ sơ lên. Vì vậy tài khoản không gắn với Khoa hay Đơn vị nào: quyền chỉ chia theo 3 nhóm N1, N2, N3, và mọi tài khoản đều làm việc trên dữ liệu toàn Học viện. Khi BP1 lập phiếu, người lập tự chọn Khoa/Viện (với phiếu Đề xuất, Tiến độ, Nghiệm thu) hoặc Tiểu đoàn (với phiếu Đăng ký) đã gửi hồ sơ.

| Tên đăng nhập — Họ tên (giả lập) | Nhóm | Dùng để | Bị chặn (API trả 403) |
|---|---|---|---|
| `bp1.hanhchinh` — Đại úy Nguyễn Văn Thắng, Trợ lý hành chính BP1 – Ban QLKHQS | N1 | Lập cả 4 loại phiếu; xem tra cứu, cảnh báo, danh sách kiểm tra tại chỗ; lập và xuất CSV báo cáo MB05–MB07 toàn Học viện | Thẩm định, mở/kết luận kiểm tra tại chỗ, quản trị |
| `bp1.troly2` — Thượng úy Đỗ Thị Lan Anh, Trợ lý hành chính BP1 – Ban QLKHQS | N1 | Như trên. Dùng khi demo khóa tài khoản hoặc nhập sai mật khẩu 5 lần | Như trên |
| `bp2.thamdinh` — Thiếu tá Ngô Quang Vinh, Cán bộ quản lý đề tài BP2 – Ban QLKHQS | N2 | Thẩm định 4 loại phiếu, cập nhật đăng ký; xem tra cứu, báo cáo, cảnh báo; mở và kết luận kiểm tra tại chỗ | Lập phiếu, quản trị |
| `quantri` — Đại úy Phan Đức Long, Quản trị hệ thống | N3 | Toàn bộ màn hình Quản trị: tài khoản, nhóm quyền, phiên, danh mục, năm học, nhật ký, sao lưu | Lập phiếu, thẩm định, báo cáo nghiệp vụ, cảnh báo |

## 3. Mười tình huống demo

Trước khi demo, chạy `.\start.ps1 -TaoLaiCSDL` để có dữ liệu sạch. Các tình huống nên chạy theo thứ tự dưới đây.

| # | Tài khoản | Thao tác | Kết quả mong đợi |
|---|---|---|---|
| TH1 | `bp1.hanhchinh` | Vào **Đề xuất đề tài** → **+ Lập phiếu đề xuất**. Chọn Khoa/Viện **Viện Công nghệ thông tin và Truyền thông**, năm học 2026-2027. Nhập 2 đề tài, cán bộ hướng dẫn lần lượt là "TS Phạm Thị Thu Hà" và "ThS Đặng Quốc Bảo" (mỗi người đang hướng dẫn 1 đề tài) → **Gửi phiếu đề xuất** | Phiếu mới `DX-2026-004` được tạo cho Viện CNTT và Truyền thông, hai mã đề tài mới là `26.KA.07` và `26.KA.08`. Hai đề tài ở trạng thái *Chờ thẩm định*. Nhật ký có dòng 01.01.01 |
| TH2 | `bp1.hanhchinh` | Lập phiếu đề xuất 1 đề tài cho Viện CNTT và Truyền thông, cán bộ hướng dẫn **"TS Nguyễn Văn Minh"** (đã có 3/3 đề tài) | Hệ thống từ chối với thông báo R2 vượt định mức hướng dẫn. Không có phiếu nào được tạo |
| TH3 | `bp2.thamdinh` | Vào **Thẩm định đề xuất** → chọn `DX-2026-004` (hoặc `DX-2026-003`). Chọn Đạt/Không đạt cho từng đề tài → **Lưu kết luận thẩm định** → xác nhận | Đề tài Đạt vào danh mục (*Đã duyệt*). Khi phiếu đã hết dòng chờ, nút lưu ẩn đi và hiện nhãn *Phiếu đã thẩm định xong* |
| TH4 | `bp1.hanhchinh` | Vào **Đăng ký đề tài** → **+ Lập phiếu đăng ký**. Chọn Tiểu đoàn **Tiểu đoàn 2**, chọn `26.KA.06`, nhập học viên `HV260209 - Cao Tiến Lực`, điểm **6,20** → gửi | Hệ thống từ chối với thông báo R4: điểm TBNH của chủ trì dưới 7,00 |
| TH5 | `bp1.hanhchinh` → `bp2.thamdinh` | `bp1.hanhchinh` lập phiếu đăng ký cho **Tiểu đoàn 1**: đề tài `26.KA.06`, học viên `HV260108 - Phùng Văn Kiên`, điểm 7,50. Sau đó `bp2.thamdinh` vào **Thẩm định đăng ký**, chọn phiếu mới, kết luận **Đạt**, rồi bấm **Cập nhật đăng ký** → xác nhận | Hệ thống báo "Đã sinh 2 dòng kế hoạch tiến độ". `26.KA.06` chuyển sang *Đang thực hiện*. (Có thể thử thêm: phiếu `DK-2026-001` có `26.KB.03` Đạt nhưng chưa cập nhật) |
| TH6 | `bp2.thamdinh` (hoặc `bp1.hanhchinh`) | Vào **Hỗ trợ quyết định**. Mặc định lọc mức Đỏ + Vàng | Đỏ: `26.KA.02` (lệch 22 điểm %), `26.KA.04` (quá hạn chưa nộp). Vàng: `26.KA.03` (lệch 15), `26.KB.05` (nộp sau hạn). Nếu đã làm TH5, `26.KA.06` có hạn đợt 1 là 20/12/2026 nên ở mức *Chưa đến hạn* (không hiện khi lọc Đỏ + Vàng) |
| TH7 | `bp2.thamdinh` | Ở dòng đỏ `26.KA.04`, bấm **Mở kiểm tra** → xác nhận. Ở bảng "Phiếu kiểm tra tại chỗ", bấm **Ghi kết luận** → nhập % kiểm tra, nội dung kết luận, kiến nghị **Điều chỉnh** → xác nhận | Tạo phiếu `KT-2026-002`. Trong lúc phiếu còn mở, nút "Mở kiểm tra" của đề tài này bị khóa. Sau khi ghi kết luận, phiếu chuyển sang *Đã kết luận* |
| TH8 | `bp1.hanhchinh`, `bp2.thamdinh`, `quantri` | Kiểm chứng phân quyền chéo giữa 3 vai trò. Đăng nhập lần lượt từng tài khoản và xem menu, nút thao tác. Với `bp1.hanhchinh`, vào **Tiến độ** → **+ Lập phiếu tiến độ**, đổi ô Khoa/Viện giữa hai khoa. Muốn kiểm ở mức API, chạy nhóm B của `kiem-thu-api.mjs` (mục 4) | **N1** (`bp1.hanhchinh`): có menu lập 4 loại phiếu, Tra cứu, Hỗ trợ quyết định, Báo cáo. Không có nút thẩm định, nút "Mở kiểm tra"/"Ghi kết luận", menu Quản trị. Danh sách đề tài lọc theo khoa đang chọn. **N2** (`bp2.thamdinh`): có menu Thẩm định 4 loại phiếu, nút Mở kiểm tra. Không có nút "+ Lập phiếu…", menu Quản trị. **N3** (`quantri`): chỉ có Tổng quan, Tra cứu đề tài, Quản trị hệ thống. Gõ tay `#/baocao` hay `#/dexuat` thì quay về Tổng quan. Gọi thẳng API ngoài quyền thì nhận 403 kèm thông báo tiếng Việt. Báo cáo của N1 và N2 đều ghi "Phạm vi: Toàn Học viện" |
| TH9 | `quantri` + `bp1.troly2` | Đăng nhập `bp1.troly2` ở một tab khác. `quantri` vào **Quản trị → Tài khoản** → **Khóa** `bp1.troly2` → xác nhận. Quay lại tab `bp1.troly2` và bấm bất kỳ thao tác nào. Cách khác: nhập sai mật khẩu `bp1.troly2` 5 lần | Tab `bp1.troly2` tự quay về trang đăng nhập kèm thông báo; đăng nhập lại bị từ chối. Sai 5 lần thì tài khoản tự bị khóa. Mở khóa ở tab Tài khoản |
| TH10 | (sqlcmd) | Chạy: `sqlcmd -S "(localdb)\MSSQLLocalDB" -E -I -f 65001 -d QL_DeTai_NCKH_Nhom13 -Q "UPDATE NHATKY SET KetQua = N'Sửa' WHERE ID_NhatKy = 1"` (thử tương tự với `DELETE FROM NHATKY`) | Trigger `TRG_NhatKy_KhongSuaXoa` báo lỗi và hủy lệnh. Nhật ký không bị thay đổi |

Một số điểm khác có thể kiểm tra thêm:

- **Báo cáo** MB05/MB06/MB07 → **Xuất CSV**: tệp UTF-8 có BOM, phân cách bằng dấu phẩy, mở được bằng Excel.
- **Tra cứu đề tài** → bấm vào một dòng để xem hồ sơ xuyên suốt của đề tài.
- **Thẩm định nghiệm thu**: đề tài có điểm dưới 5,00 (xếp loại Không đạt) không được kết luận Đạt (R9, API kiểm tra).
- **Quản trị** → **Cấu hình & Sao lưu** → **Sao lưu ngay** → **Kiểm tra bản sao** (RESTORE VERIFYONLY).

## 4. Kiểm thử tự động và thử tải

Cả hai công cụ trong `tools/` chỉ dùng Node.js, không cần cài thêm gói. Trước khi chạy, API phải đang chạy (mặc định `http://localhost:5280`). Muốn gọi API ở địa chỉ khác thì thêm `--api <URL>`.

**Kiểm thử API** gồm 231 ca, chia 9 nhóm A–H, P và S (nhóm B kiểm phân quyền N1/N2/N3; nhóm C kiểm dữ liệu toàn Học viện và việc chọn Khoa/Tiểu đoàn khi lập phiếu; nhóm P kiểm phân trang; nhóm S kiểm sửa phiếu, sửa hồ sơ đề tài, tìm kiếm/lọc và quản lý năm học). Kế hoạch và kết quả xem trong `KE_HOACH_KIEM_THU.md`.

```powershell
node tools/kiem-thu-api.mjs --nap-lai-csdl --markdown ket-qua-kiem-thu.md
```

**Thử tải** 3 đường dẫn truy vấn nặng nhất: tra cứu đề tài `/api/detai`, cảnh báo tiến độ `/api/hotro/canhbao` (cả 4 mức) và báo cáo MB06 `/api/baocao/mb06`. Mỗi yêu cầu lấy trang 1, `kichThuoc=10`. Tham số đầu tiên là số yêu cầu đồng thời cho mỗi đường dẫn (mặc định 50).

```powershell
node tools/thu-tai.mjs 50
node tools/thu-tai.mjs 200
node tools/thu-tai.mjs 200 --ghi KET_QUA_THU_TAI.md   # ghi thêm bảng kết quả vào tệp
```

Với mỗi đường dẫn, công cụ in số yêu cầu, số lỗi (mã HTTP khác 200, lỗi kết nối, hoặc phản hồi không đúng dạng phân trang), số dòng trả về / `tongSo`, thời gian phản hồi trung bình, P95 và tổng thời gian, đơn vị ms. Công cụ đăng nhập bằng `bp2.thamdinh` (N2). Kết quả đo ngày 07/12/2026 ở mức 50 và 200 xem trong `KET_QUA_THU_TAI.md`.

Cả hai công cụ đều ghi dữ liệu vào CSDL: kiểm thử API tạo phiếu và tài khoản; thử tải ghi nhật ký truy xuất. Chạy xong, hãy dùng `.\start.ps1 -TaoLaiCSDL` để nạp sạch lại CSDL trước khi demo.
