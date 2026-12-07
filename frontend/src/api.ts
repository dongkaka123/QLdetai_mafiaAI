// Gọi API backend (qua proxy /api của Vite). Mọi quy tắc nghiệp vụ kiểm tra ở API;
// giao diện chỉ hiển thị thông báo tiếng Việt mà API trả về.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Dong = Record<string, any>;

/**
 * Kết quả API danh sách có phân trang: { danhSach, tongSo, trang, kichThuoc, tongTrang } và tongHop (nếu có).
 * tongSo, tongHop tính trên toàn tập đã lọc. Báo cáo có thêm ThongTin, TheoKhoa, TheoDonVi.
 */
export interface TrangDuLieu<T = Dong> extends Dong {
  danhSach: T[];
  tongSo: number;
  trang: number;
  kichThuoc: number;
  tongTrang: number;
  tongHop?: Dong;
}

/** Lấy hết các trang (kichThuoc tối đa 100) — chỉ dùng cho ô chọn cần đủ danh sách, không dùng cho bảng. */
export async function layTatCaTrang<T = Dong>(duongDan: string): Promise<T[]> {
  const noi = duongDan.includes('?') ? '&' : '?';
  const ds: T[] = [];
  for (let trang = 1; ; trang++) {
    const kq = await api.get<TrangDuLieu<T>>(`${duongDan}${noi}trang=${trang}&kichThuoc=100`);
    ds.push(...kq.danhSach);
    if (trang >= kq.tongTrang) return ds;
  }
}

const KHOA_TOKEN = 'nckh.token';

export class LoiApi extends Error {
  constructor(public ma: number, thongBao: string) {
    super(thongBao);
  }
}

let xuLyHetPhien: ((thongBao: string) => void) | null = null;

/** App đăng ký hàm này để tự đưa người dùng về trang đăng nhập khi API trả 401. */
export function datXuLyHetPhien(ham: (thongBao: string) => void) {
  xuLyHetPhien = ham;
}

export const layToken = () => sessionStorage.getItem(KHOA_TOKEN);
export const datToken = (t: string) => sessionStorage.setItem(KHOA_TOKEN, t);
export const xoaToken = () => sessionStorage.removeItem(KHOA_TOKEN);

async function docThongBao(r: Response): Promise<string> {
  const vanBan = await r.text();
  try {
    const j = JSON.parse(vanBan);
    if (j && typeof j.thongBao === 'string') return j.thongBao;
  } catch {
    /* không phải JSON */
  }
  if (r.status === 502 || r.status === 503 || r.status === 504)
    return 'Không kết nối được máy chủ API (cổng 5280). Kiểm tra backend đã chạy.';
  return `Lỗi ${r.status}${vanBan ? ': ' + vanBan.slice(0, 200) : ''}`;
}

function tieuDe(): Record<string, string> {
  const h: Record<string, string> = {};
  const t = layToken();
  if (t) h.Authorization = `Bearer ${t}`;
  return h;
}

async function guiYeuCau(phuongThuc: string, duongDan: string, than?: unknown): Promise<Response> {
  const h = tieuDe();
  if (than !== undefined) h['Content-Type'] = 'application/json; charset=utf-8';
  let r: Response;
  try {
    r = await fetch(duongDan, {
      method: phuongThuc,
      headers: h,
      body: than !== undefined ? JSON.stringify(than) : undefined
    });
  } catch {
    throw new LoiApi(0, 'Không kết nối được máy chủ API (cổng 5280). Kiểm tra backend đã chạy.');
  }
  if (r.status === 401 && duongDan !== '/api/xacthuc/dangnhap') {
    const tb = await docThongBao(r);
    xoaToken();
    xuLyHetPhien?.(tb);
    throw new LoiApi(401, tb);
  }
  if (!r.ok) throw new LoiApi(r.status, await docThongBao(r));
  return r;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function goi<T = any>(phuongThuc: string, duongDan: string, than?: unknown): Promise<T> {
  const r = await guiYeuCau(phuongThuc, duongDan, than);
  const loai = r.headers.get('content-type') ?? '';
  return (loai.includes('json') ? await r.json() : await r.text()) as T;
}

export const api = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  get: <T = any>(duongDan: string) => goi<T>('GET', duongDan),
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  post: <T = any>(duongDan: string, than: unknown = {}) => goi<T>('POST', duongDan, than),
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  put: <T = any>(duongDan: string, than: unknown = {}) => goi<T>('PUT', duongDan, than),
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  xoa: <T = any>(duongDan: string) => goi<T>('DELETE', duongDan)
};

/** Ghép tham số truy vấn, bỏ các giá trị rỗng. */
export function thamSo(ts: Record<string, unknown>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(ts)) {
    if (v == null || v === '') continue;
    if (Array.isArray(v)) v.forEach((x) => p.append(k, String(x)));
    else p.append(k, String(v));
  }
  const s = p.toString();
  return s ? `?${s}` : '';
}

/** Tải tệp (CSV) có kèm token, lưu bằng tên tệp server trả về. */
export async function taiTep(duongDan: string, tenMacDinh: string) {
  const r = await guiYeuCau('GET', duongDan);
  const cd = r.headers.get('content-disposition') ?? '';
  const m = /filename\*=UTF-8''([^;]+)/i.exec(cd) ?? /filename="?([^";]+)"?/i.exec(cd);
  const ten = m ? decodeURIComponent(m[1]) : tenMacDinh;
  const url = URL.createObjectURL(await r.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = ten;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
