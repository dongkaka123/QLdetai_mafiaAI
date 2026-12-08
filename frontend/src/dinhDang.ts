// Định dạng hiển thị: ngày dd/MM/yyyy, số kiểu Việt Nam (dấu phẩy thập phân).
// Chỉ đổi cách hiển thị, không tính toán nghiệp vụ.

/** "2026-12-07T00:00:00" -> "07/12/2026" (tách chuỗi, không qua Date để tránh lệch múi giờ). */
export function ngay(giaTri: unknown): string {
  if (giaTri == null || giaTri === '') return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(giaTri));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(giaTri);
}

/** "2026-12-07T12:37:41.307" -> "07/12/2026 12:37:41". */
export function ngayGio(giaTri: unknown): string {
  if (giaTri == null || giaTri === '') return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/.exec(String(giaTri));
  return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}:${m[6] ?? '00'}` : ngay(giaTri);
}

/** Ngày hôm nay dạng yyyy-MM-dd cho ô nhập type="date". */
export function homNayISO(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Điểm: 7.5 -> "7,50". */
export function diem(giaTri: unknown): string {
  if (giaTri == null || giaTri === '') return '';
  const n = Number(giaTri);
  return Number.isFinite(n) ? n.toFixed(2).replace('.', ',') : String(giaTri);
}

/** Số/phần trăm: 60 -> "60", 37.5 -> "37,5". */
export function so(giaTri: unknown): string {
  if (giaTri == null || giaTri === '') return '';
  const n = Number(giaTri);
  if (!Number.isFinite(n)) return String(giaTri);
  return (Math.round(n * 100) / 100).toString().replace('.', ',');
}

export function phanTram(giaTri: unknown): string {
  const s = so(giaTri);
  return s === '' ? '' : `${s}%`;
}

/**
 * Đọc số người dùng nhập (chấp nhận dấu phẩy thập phân). Trả undefined nếu bỏ trống.
 * Nhập chữ hoặc ký tự không phải số thì ném lỗi tiếng Việt (để useThucHien hiện thông báo),
 * không được trả NaN vì JSON.stringify(NaN) thành null và API sẽ hiểu là "bỏ trống".
 */
export function docSo(chuoi: string, tenTruong: string): number | undefined {
  const t = chuoi.trim();
  if (t === '') return undefined;
  const n = /^[+-]?\d+([.,]\d+)?$/.test(t) ? Number(t.replace(',', '.')) : NaN;
  if (!Number.isFinite(n)) throw new Error(`${tenTruong} phải là số (ví dụ 7,5); giá trị đã nhập "${t}" không hợp lệ.`);
  return n;
}

export const TEN_KET_LUAN: Record<string, string> = {
  ChoThamDinh: 'Chờ thẩm định',
  Dat: 'Đạt',
  KhongDat: 'Không đạt'
};

export const TEN_NHOM: Record<string, string> = {
  N1: 'N1 — Quản lý hành chính',
  N2: 'N2 — Quản lý vòng đời đề tài',
  N3: 'N3 — Quản trị hệ thống'
};

/**
 * Tên tiếng Việt của mã chức năng ghi trong NHATKY.MaChucNang — khớp DuLieu/MaChucNang.cs ở backend.
 * Thứ tự khai báo cũng là thứ tự hiện trong ô chọn lọc nhật ký. Mã 02.00.01, 03.00.13, 04.00.0x là mã tạm.
 */
export const TEN_CHUC_NANG: Record<string, string> = {
  // 01 — Quản lý hành chính (N1)
  '01.01.01': 'Lập phiếu đề xuất',
  '01.01.04': 'Lập phiếu đăng ký',
  '01.02.01': 'Lập phiếu tiến độ',
  '01.03.01': 'Lập phiếu nghiệm thu',
  // 02 — Quản lý vòng đời đề tài (N2)
  '02.01.02': 'Thẩm định phiếu đề xuất',
  '02.01.05': 'Thẩm định phiếu đăng ký',
  '02.01.06': 'Cập nhật đăng ký (sinh kế hoạch tiến độ)',
  '02.02.02': 'Thẩm định phiếu tiến độ',
  '02.03.02': 'Thẩm định phiếu nghiệm thu',
  '02.00.01': 'Sửa hồ sơ đề tài',
  // 03 — Chức năng hệ thống
  '03.00.01': 'Đăng nhập, đăng xuất',
  '03.00.02': 'Kiểm tra quyền truy cập',
  '03.00.03': 'Cấu hình nhật ký',
  '03.00.04': 'Quản lý tài khoản',
  '03.00.05': 'Cấp quyền (đổi nhóm)',
  '03.00.06': 'Theo dõi, thu hồi phiên',
  '03.00.07': 'Khóa, mở khóa tài khoản',
  '03.00.08': 'Danh mục khoa, viện, trung tâm',
  '03.00.09': 'Danh mục đơn vị',
  '03.00.10': 'Sao lưu và kiểm tra sao lưu',
  '03.00.11': 'Tra cứu đề tài',
  '03.00.12': 'Truy xuất báo cáo',
  '03.00.13': 'Quản lý năm học',
  // 04 — Hỗ trợ ra quyết định
  '04.00.01': 'Xem cảnh báo tiến độ',
  '04.00.02': 'Mở kiểm tra tại chỗ',
  '04.00.03': 'Kết luận kiểm tra tại chỗ'
};

/** Tên chức năng theo mã; mã chưa có trong bảng thì trả lại chính mã. */
export const tenChucNang = (ma: unknown): string => TEN_CHUC_NANG[String(ma ?? '')] ?? String(ma ?? '');
