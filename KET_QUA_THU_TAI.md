# Kết quả thử tải API

Tệp này do `node tools/thu-tai.mjs <số luồng> --ghi KET_QUA_THU_TAI.md` ghi ra (cách chạy: xem `README.md`, mục 4).

**Điều kiện đo:**
- CSDL vừa nạp sạch bằng `01_schema.sql` + `02_seed.sql` (dữ liệu giả lập: 16 đề tài, 20 dòng kế hoạch tiến độ, 4 tài khoản).
- Công cụ đăng nhập bằng `bp2.thamdinh` (N2). Mọi tài khoản đều thấy dữ liệu toàn Học viện, nên đây là tập dữ liệu đầy đủ.
- Các API danh sách đã phân trang: mỗi yêu cầu lấy trang 1, `kichThuoc=10` (cỡ trang mặc định của màn hình). Mỗi yêu cầu vẫn đếm `tongSo` và tính bảng tổng hợp (`tongHop`, `TheoKhoa`) trên toàn tập lọc. Cột "Dòng trả / tongSo" ghi số dòng của trang và tổng số dòng.
- API chạy bản build Debug mới nhất (đã có phân trang, quyền Sửa, tìm kiếm/lọc và quản lý năm học) ở cổng chuẩn 5280. API, LocalDB và công cụ thử tải chạy trên cùng một máy.
- Mỗi đường dẫn chạy lần lượt: 1 yêu cầu làm nóng (không tính), sau đó phát cùng lúc N yêu cầu.
- "Số lỗi" là số yêu cầu bị lỗi kết nối, trả mã HTTP khác 200, hoặc có thân phản hồi không đúng dạng `{ danhSach, tongSo, trang, kichThuoc, tongTrang }`.
- P95 tính theo phương pháp nearest-rank. "Tổng" là khoảng thời gian từ lúc phát yêu cầu đầu tiên đến lúc yêu cầu cuối cùng xong.

Số liệu chỉ phản ánh dữ liệu mẫu nhỏ trên máy phát triển, không đại diện cho máy chủ triển khai thật.

## 50 yêu cầu đồng thời / đường dẫn

Chạy lúc 16:26:10 7/12/2026 — API http://localhost:5280 — tài khoản `bp2.thamdinh` (N2, dữ liệu toàn Học viện).

| Đường dẫn | URL | Số yêu cầu | Số lỗi | Dòng trả / tongSo | TB (ms) | P95 (ms) | Tổng (ms) |
|---|---|---:|---:|---:|---:|---:|---:|
| Tra cứu đề tài | `/api/detai?trang=1&kichThuoc=10` | 50 | 0 | 10/16 | 56.9 | 70.5 | 79.4 |
| Cảnh báo tiến độ | `/api/hotro/canhbao?mucCanhBao=Đỏ&mucCanhBao=Vàng&mucCanhBao=Xanh&mucCanhBao=Chưa đến hạn&trang=1&kichThuoc=10` | 50 | 0 | 10/20 | 16 | 22.3 | 30.1 |
| Báo cáo MB06 | `/api/baocao/mb06?idNamHoc=2026-2027&dot=1&trang=1&kichThuoc=10` | 50 | 0 | 7/7 | 18.1 | 27.7 | 34.9 |

## 200 yêu cầu đồng thời / đường dẫn

Chạy lúc 16:26:11 7/12/2026 — API http://localhost:5280 — tài khoản `bp2.thamdinh` (N2, dữ liệu toàn Học viện).

| Đường dẫn | URL | Số yêu cầu | Số lỗi | Dòng trả / tongSo | TB (ms) | P95 (ms) | Tổng (ms) |
|---|---|---:|---:|---:|---:|---:|---:|
| Tra cứu đề tài | `/api/detai?trang=1&kichThuoc=10` | 200 | 0 | 10/16 | 151 | 175.9 | 203.1 |
| Cảnh báo tiến độ | `/api/hotro/canhbao?mucCanhBao=Đỏ&mucCanhBao=Vàng&mucCanhBao=Xanh&mucCanhBao=Chưa đến hạn&trang=1&kichThuoc=10` | 200 | 0 | 10/20 | 66 | 90.8 | 120.7 |
| Báo cáo MB06 | `/api/baocao/mb06?idNamHoc=2026-2027&dot=1&trang=1&kichThuoc=10` | 200 | 0 | 7/7 | 55 | 76.2 | 106.9 |

## So sánh với các lần đo trước

Cả ba lần đo đều trong ngày 7/12/2026, CSDL nạp sạch trước khi đo. TB / P95 (ms):

| Đường dẫn | Số yêu cầu | 15:41 — trước phân trang (trả toàn bộ danh sách) | 16:00 — có phân trang, cổng 5281 | 16:26 — bản mới nhất, cổng 5280 |
|---|---:|---:|---:|---:|
| Tra cứu đề tài | 50 | 39.7 / 45.8 | 52.9 / 74.4 | 56.9 / 70.5 |
| Cảnh báo tiến độ | 50 | 19 / 25.1 | 24.8 / 34.6 | 16 / 22.3 |
| Báo cáo MB06 | 50 | 25.4 / 31.6 | 16.8 / 24.2 | 18.1 / 27.7 |
| Tra cứu đề tài | 200 | 132.1 / 147.2 | 139.4 / 158.4 | 151 / 175.9 |
| Cảnh báo tiến độ | 200 | 68 / 91.5 | 94 / 148.4 | 66 / 90.8 |
| Báo cáo MB06 | 200 | 93.5 / 121.3 | 52.8 / 78.8 | 55 / 76.2 |

Nhận xét:
- Ở cả ba lần, mọi yêu cầu đều trả 200 đúng dạng phân trang (0 lỗi ở mức 50 và 200 yêu cầu đồng thời).
- Bước bổ sung quyền Sửa, tìm kiếm/lọc và năm học không đổi mã của ba đường dẫn được đo (tra cứu đề tài, cảnh báo, MB06). Vì vậy chênh lệch giữa lần 16:00 và 16:26 là dao động giữa hai lần chạy và do đổi cổng/phiên chạy API. Cảnh báo nhanh hơn rõ (200 yêu cầu: TB 94 → 66 ms), tra cứu đề tài chậm hơn một ít (TB 139,4 → 151 ms), MB06 gần như không đổi.
- So với lần đo trước phân trang: tra cứu đề tài vẫn chậm hơn một ít. Một trang 10 dòng gần bằng toàn bộ 16 đề tài, nên số dòng phải truyền gần như không giảm, trong khi mỗi yêu cầu phải chạy thêm câu đếm `tongSo` và câu tính `tongHop.TheoTrangThai`. Cảnh báo ở lần này xấp xỉ lần trước phân trang. MB06 nhanh hơn ở cả hai lần có phân trang, nhưng lần đo không tách được nguyên nhân.

Số đo trên cùng một máy dao động vài chục ms giữa các lần chạy. Vì vậy chênh lệch ở trên chưa đủ để kết luận phân trang nhanh hơn hay chậm hơn. Lợi ích chính của phân trang là mỗi lần chỉ truyền và hiển thị tối đa `kichThuoc` dòng. Lợi ích này chỉ thấy rõ khi bảng có nhiều dòng, nhất là `NHATKY`. Bộ dữ liệu mẫu hiện tại chưa đo được điều đó.
