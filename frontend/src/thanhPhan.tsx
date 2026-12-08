import {
  createContext, useCallback, useContext, useEffect, useRef, useState,
  type ReactNode
} from 'react';
import { api, LoiApi, type Dong } from './api';
import { TEN_KET_LUAN, tenChucNang } from './dinhDang';

// =====================================================================
// Bảng dữ liệu — tiêu đề cột luôn là tiếng Việt, không hiện tên cột CSDL
// =====================================================================
export interface Cot<T = Dong> {
  tieuDe: string;
  o: (d: T, i: number) => ReactNode;
  canPhai?: boolean;
  rong?: string;
}

export function Bang<T = Dong>(props: {
  cot: Cot<T>[];
  dong: T[] | undefined;
  khoa: (d: T, i: number) => string;
  dangChon?: string | null;
  onChon?: (d: T) => void;
  rong?: string;
  chan?: ReactNode;
}) {
  const { cot, dong, khoa, dangChon, onChon, rong = 'Không có dữ liệu.', chan } = props;
  return (
    <div className="khung-bang">
      <table className="bang">
        <thead>
          <tr>
            {cot.map((c) => (
              <th key={c.tieuDe} style={{ width: c.rong }} className={c.canPhai ? 'phai' : undefined}>{c.tieuDe}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(dong ?? []).length === 0 && (
            <tr><td colSpan={cot.length} className="rong">{dong ? rong : 'Đang tải…'}</td></tr>
          )}
          {(dong ?? []).map((d, i) => {
            const k = khoa(d, i);
            return (
              <tr key={k} className={`${onChon ? 'chon-duoc' : ''} ${dangChon === k ? 'dang-chon' : ''}`}
                  onClick={onChon ? () => onChon(d) : undefined}>
                {cot.map((c) => (
                  <td key={c.tieuDe} className={c.canPhai ? 'phai' : undefined}>{c.o(d, i)}</td>
                ))}
              </tr>
            );
          })}
        </tbody>
        {chan && <tfoot>{chan}</tfoot>}
      </table>
    </div>
  );
}

// =====================================================================
// Phân trang — API trả { danhSach, tongSo, trang, kichThuoc, tongTrang }
// =====================================================================
export const CO_TRANG = [10, 20, 50];

/**
 * Trang và cỡ trang đang xem. khoaLoc: chuỗi đại diện ô tìm kiếm/bộ lọc đang áp dụng —
 * khi đổi thì tự về trang 1 (tính ngay trong lần vẽ, không gọi API hai lần).
 */
export function usePhanTrang(khoaLoc = '') {
  const [tt, setTt] = useState({ khoaLoc, trang: 1, kichThuoc: CO_TRANG[0] });
  const trang = tt.khoaLoc === khoaLoc ? tt.trang : 1;
  const kichThuoc = tt.kichThuoc;
  return {
    trang,
    kichThuoc,
    datTrang: (t: number) => setTt({ khoaLoc, trang: Math.max(1, t), kichThuoc }),
    datKichThuoc: (k: number) => setTt({ khoaLoc, trang: 1, kichThuoc: k })
  };
}

export type TrangThaiPhanTrang = ReturnType<typeof usePhanTrang>;

/** Thanh phân trang: "Trang X / Y — Tổng Z dòng", nút Trước/Sau, chọn cỡ trang 10/20/50. */
export function PhanTrang({ duLieu, pt }: { duLieu: { tongSo: number; tongTrang: number } | undefined | null; pt: TrangThaiPhanTrang }) {
  const tongTrang = Math.max(1, duLieu?.tongTrang ?? 1);
  // Trang hiện tại vượt số trang (vd. vừa thu hồi dòng cuối của trang cuối) thì lùi về trang cuối.
  useEffect(() => {
    if (duLieu && duLieu.tongTrang > 0 && pt.trang > duLieu.tongTrang) pt.datTrang(duLieu.tongTrang);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [duLieu, pt.trang]);
  if (!duLieu) return null;
  return (
    <div className="phan-trang">
      <button className="nut nho phu" disabled={pt.trang <= 1} onClick={() => pt.datTrang(pt.trang - 1)}>‹ Trước</button>
      <span>Trang {pt.trang} / {tongTrang} — Tổng {duLieu.tongSo} dòng</span>
      <button className="nut nho phu" disabled={pt.trang >= tongTrang} onClick={() => pt.datTrang(pt.trang + 1)}>Sau ›</button>
      <label className="truong ngang"><span>Số dòng/trang</span>
        <select value={pt.kichThuoc} onChange={(e) => pt.datKichThuoc(Number(e.target.value))}>
          {CO_TRANG.map((k) => <option key={k} value={k}>{k}</option>)}
        </select>
      </label>
    </div>
  );
}

// =====================================================================
// Hộp thoại
// =====================================================================
export function HopThoai(props: {
  tieuDe: string;
  onDong: () => void;
  children: ReactNode;
  chan?: ReactNode;
  rong?: 'nho' | 'vua' | 'lon';
}) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') props.onDong(); };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [props]);
  return (
    <div className="nen-hop-thoai" onMouseDown={(e) => { if (e.target === e.currentTarget) props.onDong(); }}>
      <div className={`hop-thoai ${props.rong ?? 'vua'}`} role="dialog" aria-modal="true">
        <div className="hop-thoai-dau">
          <h3>{props.tieuDe}</h3>
          <button className="nut-dong" onClick={props.onDong} aria-label="Đóng">×</button>
        </div>
        <div className="hop-thoai-than">{props.children}</div>
        {props.chan && <div className="hop-thoai-chan">{props.chan}</div>}
      </div>
    </div>
  );
}

// =====================================================================
// Xác nhận trước thao tác quan trọng
// =====================================================================
interface YeuCauXacNhan {
  tieuDe: string;
  noiDung: ReactNode;
  nutDongY: string;
  nguyHiem?: boolean;
  traLoi: (dongY: boolean) => void;
}

type HamXacNhan = (tieuDe: string, noiDung: ReactNode, tuyChon?: { nutDongY?: string; nguyHiem?: boolean }) => Promise<boolean>;
const NguCanhXacNhan = createContext<HamXacNhan>(async () => false);
export const useXacNhan = () => useContext(NguCanhXacNhan);

export function XacNhanProvider({ children }: { children: ReactNode }) {
  const [yc, setYc] = useState<YeuCauXacNhan | null>(null);
  const xacNhan = useCallback<HamXacNhan>((tieuDe, noiDung, tuyChon) =>
    new Promise<boolean>((traLoi) =>
      setYc({ tieuDe, noiDung, nutDongY: tuyChon?.nutDongY ?? 'Đồng ý', nguyHiem: tuyChon?.nguyHiem, traLoi })), []);
  const dong = (dongY: boolean) => { yc?.traLoi(dongY); setYc(null); };
  return (
    <NguCanhXacNhan.Provider value={xacNhan}>
      {children}
      {yc && (
        <HopThoai tieuDe={yc.tieuDe} rong="nho" onDong={() => dong(false)}
          chan={<>
            <button className="nut phu" onClick={() => dong(false)}>Hủy</button>
            <button className={`nut ${yc.nguyHiem ? 'nguy-hiem' : 'chinh'}`} autoFocus onClick={() => dong(true)}>{yc.nutDongY}</button>
          </>}>
          {yc.noiDung}
        </HopThoai>
      )}
    </NguCanhXacNhan.Provider>
  );
}

// =====================================================================
// Thông báo nổi (thành công / lỗi)
// =====================================================================
type LoaiThongBao = 'thanh-cong' | 'loi' | 'tin';
interface MucThongBao { id: number; loai: LoaiThongBao; noiDung: string }
type HamBao = (loai: LoaiThongBao, noiDung: string) => void;
const NguCanhThongBao = createContext<HamBao>(() => undefined);
export const useThongBao = () => useContext(NguCanhThongBao);

export function ThongBaoProvider({ children }: { children: ReactNode }) {
  const [ds, setDs] = useState<MucThongBao[]>([]);
  const dem = useRef(0);
  const bao = useCallback<HamBao>((loai, noiDung) => {
    const id = ++dem.current;
    setDs((x) => [...x, { id, loai, noiDung }]);
    setTimeout(() => setDs((x) => x.filter((m) => m.id !== id)), loai === 'loi' ? 9000 : 5000);
  }, []);
  return (
    <NguCanhThongBao.Provider value={bao}>
      {children}
      <div className="vung-thong-bao">
        {ds.map((m) => (
          <div key={m.id} className={`thong-bao ${m.loai}`} onClick={() => setDs((x) => x.filter((y) => y.id !== m.id))}>
            {m.noiDung}
          </div>
        ))}
      </div>
    </NguCanhThongBao.Provider>
  );
}

/** Bọc một thao tác ghi: báo thành công/lỗi tiếng Việt. Trả true nếu thành công. */
export function useThucHien() {
  const bao = useThongBao();
  return useCallback(async (thaoTac: () => Promise<unknown>, thongBaoThanhCong?: string | ((kq: unknown) => string)) => {
    try {
      const kq = await thaoTac();
      if (thongBaoThanhCong) bao('thanh-cong', typeof thongBaoThanhCong === 'function' ? thongBaoThanhCong(kq) : thongBaoThanhCong);
      else if (kq && typeof kq === 'object' && 'thongBao' in (kq as Dong)) bao('thanh-cong', (kq as Dong).thongBao);
      return true;
    } catch (e) {
      if (!(e instanceof LoiApi && e.ma === 401)) bao('loi', e instanceof Error ? e.message : String(e));
      return false;
    }
  }, [bao]);
}

// =====================================================================
// Tải dữ liệu
// =====================================================================
export function useTai<T>(ham: () => Promise<T>, phuThuoc: unknown[], batDau = true) {
  const [duLieu, setDuLieu] = useState<T | undefined>(undefined);
  const [loi, setLoi] = useState<string | null>(null);
  const [dangTai, setDangTai] = useState(false);
  const lan = useRef(0);
  const taiLai = useCallback(async () => {
    const day = ++lan.current;
    setDangTai(true);
    setLoi(null);
    try {
      const kq = await ham();
      if (day === lan.current) setDuLieu(kq);
    } catch (e) {
      if (day === lan.current) {
        setDuLieu(undefined);
        setLoi(e instanceof Error ? e.message : String(e));
      }
    } finally {
      if (day === lan.current) setDangTai(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, phuThuoc);
  useEffect(() => { if (batDau) void taiLai(); }, [taiLai, batDau]);
  return { duLieu, loi, dangTai, taiLai, setDuLieu };
}

export function HopLoi({ loi }: { loi: string | null }) {
  return loi ? <div className="hop-loi">{loi}</div> : null;
}

// =====================================================================
// Nhãn trạng thái
// =====================================================================
export function NhanKetLuan({ gt }: { gt: string | null | undefined }) {
  if (!gt) return null;
  const lop = gt === 'Dat' ? 'xanh' : gt === 'KhongDat' ? 'do' : 'cho';
  return <span className={`nhan ${lop}`}>{TEN_KET_LUAN[gt] ?? gt}</span>;
}

export function NhanMuc({ gt }: { gt: string | null | undefined }) {
  if (!gt) return null;
  const lop = gt === 'Đỏ' ? 'do' : gt === 'Vàng' ? 'vang' : gt === 'Xanh' ? 'xanh' : 'xam';
  return <span className={`nhan ${lop}`}>{gt}</span>;
}

export function NhanTrangThai({ gt }: { gt: string | null | undefined }) {
  if (!gt) return null;
  const lop = /không đạt/i.test(gt) ? 'do'
    : /^Chờ|chờ cập nhật/.test(gt) ? 'cho'
    : /Đã nghiệm thu|Đã duyệt|đạt$/.test(gt) ? 'xanh'
    : /Đang thực hiện/.test(gt) ? 'lam' : 'xam';
  return <span className={`nhan ${lop}`}>{gt}</span>;
}

// =====================================================================
// Chức năng trong nhật ký: tên tiếng Việt, mã nhỏ bên dưới (tooltip cũng ghi mã)
// =====================================================================
export function OChucNang({ ma }: { ma: string | null | undefined }) {
  if (!ma) return null;
  const ten = tenChucNang(ma);
  if (ten === ma) return <span>{ma}</span>;
  return <div title={`Mã chức năng ${ma}`}>{ten}<small className="khoi">{ma}</small></div>;
}

// =====================================================================
// Năm học (danh mục dùng chung)
// =====================================================================
let boNhoNamHoc: Promise<Dong[]> | null = null;
export function layNamHoc(): Promise<Dong[]> {
  if (!boNhoNamHoc) boNhoNamHoc = api.get<Dong[]>('/api/danhmuc/namhoc').catch((e) => { boNhoNamHoc = null; throw e; });
  return boNhoNamHoc;
}
export function xoaBoNhoDanhMuc() { boNhoNamHoc = null; }

export function useNamHoc() {
  const { duLieu } = useTai(layNamHoc, []);
  return duLieu ?? [];
}

export function ChonNamHoc(props: { gt: string; onDoi: (v: string) => void; coTatCa?: boolean; nhan?: string }) {
  const ds = useNamHoc();
  const { gt, onDoi, coTatCa } = props;
  // Mặc định chọn năm học đang mở (DangMo = 1); không có thì chọn năm mới nhất
  useEffect(() => {
    if (!gt && !coTatCa && ds.length > 0) onDoi((ds.find((n) => n.DangMo) ?? ds[0]).ID_NamHoc);
  }, [ds, gt, coTatCa, onDoi]);
  return (
    <label className="truong ngang">
      <span>{props.nhan ?? 'Năm học'}</span>
      <select value={gt} onChange={(e) => onDoi(e.target.value)}>
        {coTatCa && <option value="">Tất cả</option>}
        {ds.map((n) => <option key={n.ID_NamHoc} value={n.ID_NamHoc}>{n.ID_NamHoc}{n.DangMo ? ' (đang mở)' : ''}</option>)}
      </select>
    </label>
  );
}

// =====================================================================
// Khoa/Viện, Tiểu đoàn gửi hồ sơ — N1 (BP1) chọn khi lập phiếu (API kiểm tra lại)
// =====================================================================
/** onDoi trả cả mã và tên để giao diện hiện tên trong hộp xác nhận. */
function ChonDanhMuc(props: { duongDan: string; cotMa: string; cotTen: string; nhan: string; goiY: string; gt: string; onDoi: (ma: string, ten: string) => void }) {
  const ds = useTai(() => api.get<Dong[]>(props.duongDan), [props.duongDan]);
  return (
    <label className="truong ngang">
      <span>{props.nhan}<b className="sao"> *</b></span>
      <select value={props.gt} onChange={(e) => {
        const ma = e.target.value;
        props.onDoi(ma, String((ds.duLieu ?? []).find((k) => k[props.cotMa] === ma)?.[props.cotTen] ?? ''));
      }}>
        <option value="">{props.goiY}</option>
        {(ds.duLieu ?? []).map((k) => <option key={k[props.cotMa]} value={k[props.cotMa]}>{k[props.cotTen]}</option>)}
      </select>
    </label>
  );
}

export function ChonKhoa(props: { gt: string; onDoi: (ma: string, ten: string) => void }) {
  return <ChonDanhMuc duongDan="/api/danhmuc/khoa" cotMa="ID_KVT" cotTen="TenKVT" nhan="Khoa/Viện gửi hồ sơ"
    goiY="— Chọn Khoa/Viện —" {...props} />;
}

export function ChonDonVi(props: { gt: string; onDoi: (ma: string, ten: string) => void }) {
  return <ChonDanhMuc duongDan="/api/danhmuc/donvi" cotMa="ID_DonVi" cotTen="TenDonVi" nhan="Tiểu đoàn gửi hồ sơ"
    goiY="— Chọn Tiểu đoàn —" {...props} />;
}

// =====================================================================
// Ô nhập, thẻ, tab
// =====================================================================
export function Truong(props: { nhan: string; batBuoc?: boolean; goiY?: string; children: ReactNode; rong?: boolean }) {
  return (
    <label className={`truong ${props.rong ? 'rong' : ''}`}>
      <span>{props.nhan}{props.batBuoc && <b className="sao"> *</b>}</span>
      {props.children}
      {props.goiY && <small className="goi-y">{props.goiY}</small>}
    </label>
  );
}

export function The(props: { tieuDe?: ReactNode; phai?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`the ${props.className ?? ''}`}>
      {(props.tieuDe || props.phai) && (
        <div className="the-dau">
          <h2>{props.tieuDe}</h2>
          <div className="the-phai">{props.phai}</div>
        </div>
      )}
      {props.children}
    </section>
  );
}

export function Tab<K extends string>(props: { ds: { khoa: K; ten: string }[]; gt: K; onDoi: (k: K) => void }) {
  return (
    <div className="tab">
      {props.ds.map((t) => (
        <button key={t.khoa} className={t.khoa === props.gt ? 'dang-chon' : ''} onClick={() => props.onDoi(t.khoa)}>{t.ten}</button>
      ))}
    </div>
  );
}

export function ThongTinLuoi({ muc }: { muc: [string, ReactNode][] }) {
  return (
    <dl className="luoi-thong-tin">
      {muc.map(([k, v]) => (
        <div key={k}><dt>{k}</dt><dd>{v === '' || v == null ? '—' : v}</dd></div>
      ))}
    </dl>
  );
}
