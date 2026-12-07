import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { api, thamSo, type Dong, type TrangDuLieu } from '../api';
import { docSo, ngay, so, TEN_KET_LUAN } from '../dinhDang';
import { useQuyen } from '../phien';
import {
  Bang, ChonNamHoc, HopLoi, NhanKetLuan, PhanTrang, The, ThongTinLuoi, Truong, usePhanTrang, useTai, useThucHien, useXacNhan,
  type Cot
} from '../thanhPhan';

/** Một trường được sửa trên mỗi dòng của phiếu (N1 sửa phiếu còn nguyên chờ thẩm định). */
export interface TruongSua {
  khoa: string;                        // tên cột gửi lên API (vd. TenDeTai, DiemTBNH)
  nhan: string;
  kieu?: 'chu' | 'vanBan' | 'so';      // so: đọc bằng docSo (chấp nhận dấu phẩy)
  batBuoc?: boolean;
  toiDa?: number;
  goiY?: string;
  rong?: boolean;
}

export interface CauHinhPhieu {
  loai: 'dexuat' | 'dangky' | 'tiendo' | 'nghiemthu';
  tieuDeTrang: string;
  tenPhieu: string;          // "phiếu đề xuất"
  cotMa: string;             // ID_PhieuDX ...
  cotDanhSachThem: Cot[];    // cột riêng của loại phiếu (khoa / đơn vị / đợt)
  cotChiTiet: Cot[];         // cột của dòng đề tài (không gồm kết luận, nhận xét)
  thongTinDau: (p: Dong) => [string, ReactNode][];
  locDot?: boolean;
  /** Lý do khóa lựa chọn "Đạt" cho một dòng (vd. nghiệm thu xếp loại Không đạt). */
  khoaDat?: (d: Dong) => string | null;
  /** Nút thao tác thêm trên chi tiết phiếu (vd. Cập nhật đăng ký). */
  hanhDongChiTiet?: (ct: { Phieu: Dong; ChiTiet: Dong[] }, taiLai: () => void) => ReactNode;
  /** Trường được sửa trên từng dòng (chỉ truyền cho N1). Có thì hiện nút "Sửa phiếu" khi mọi dòng còn chờ thẩm định. */
  truongSua?: TruongSua[];
  /** Form lập phiếu (chỉ truyền khi người dùng được lập). */
  formLap?: (onXong: (maPhieu: string) => void, onHuy: () => void) => ReactNode;
  nutLap?: string;
  gioiThieu?: ReactNode;
}

export default function PhieuChung({ ch }: { ch: CauHinhPhieu }) {
  const [idNamHoc, setIdNamHoc] = useState('');
  const [dot, setDot] = useState('');
  const [tuKhoaNhap, setTuKhoaNhap] = useState('');
  const [tuKhoa, setTuKhoa] = useState('');
  const [locDonVi, setLocDonVi] = useState('');
  const [trangThaiThamDinh, setTrangThaiThamDinh] = useState('');
  const [dangChon, setDangChon] = useState<string | null>(null);
  const [dangLap, setDangLap] = useState(false);

  // Phiếu đăng ký lọc theo Tiểu đoàn (ID_DonVi); ba loại còn lại lọc theo Khoa/Viện (ID_KVT)
  const theoDonVi = ch.loai === 'dangky';
  const dsDonVi = useTai(() => api.get<Dong[]>(theoDonVi ? '/api/danhmuc/donvi' : '/api/danhmuc/khoa'), [theoDonVi]);
  const thamSoLoc = {
    idNamHoc, dot, tuKhoa, trangThaiThamDinh,
    [theoDonVi ? 'idDonVi' : 'idKVT']: locDonVi
  };

  // Đổi năm học, đợt, từ khóa hoặc bộ lọc thì về trang 1
  const pt = usePhanTrang([ch.loai, idNamHoc, dot, tuKhoa, locDonVi, trangThaiThamDinh].join('|'));
  const ds = useTai(() => api.get<TrangDuLieu>(`/api/${ch.loai}${thamSo({ ...thamSoLoc, trang: pt.trang, kichThuoc: pt.kichThuoc })}`),
    [ch.loai, idNamHoc, dot, tuKhoa, locDonVi, trangThaiThamDinh, pt.trang, pt.kichThuoc]);

  const cot: Cot[] = [
    { tieuDe: 'Mã phiếu', o: (d) => <b>{d[ch.cotMa]}</b> },
    { tieuDe: 'Ngày lập', o: (d) => ngay(d.NgayLap) },
    ...ch.cotDanhSachThem,
    { tieuDe: 'Người lập', o: (d) => d.TenNguoiDung },
    { tieuDe: 'Năm học', o: (d) => d.ID_NamHoc },
    { tieuDe: 'Số đề tài', o: (d) => d.SoDeTai, canPhai: true },
    { tieuDe: 'Chờ thẩm định', o: (d) => (d.SoChoThamDinh > 0 ? <span className="nhan cho">{d.SoChoThamDinh}</span> : 0), canPhai: true },
    { tieuDe: 'Đạt', o: (d) => d.SoDat, canPhai: true },
    { tieuDe: 'Không đạt', o: (d) => d.SoKhongDat, canPhai: true }
  ];

  const xongLap = (ma: string) => {
    setDangLap(false);
    // Phiếu mới nằm đầu danh sách (mới nhất trước): về trang 1 nếu đang ở trang khác
    if (pt.trang !== 1) pt.datTrang(1); else void ds.taiLai();
    setDangChon(ma);
  };

  return (
    <div className="trang">
      <h1>{ch.tieuDeTrang}</h1>
      {ch.gioiThieu && <p className="mo-ta">{ch.gioiThieu}</p>}

      {dangLap && ch.formLap && (
        <The tieuDe={ch.nutLap} className="noi-bat">{ch.formLap(xongLap, () => setDangLap(false))}</The>
      )}

      <The tieuDe={`Danh sách ${ch.tenPhieu}`}
        phai={<>
          <button className="nut phu" onClick={() => void ds.taiLai()}>Tải lại</button>
          {ch.formLap && !dangLap && <button className="nut chinh" onClick={() => setDangLap(true)}>+ {ch.nutLap}</button>}
        </>}>
        <form className="hang-loc" onSubmit={(e) => { e.preventDefault(); setTuKhoa(tuKhoaNhap.trim()); pt.datTrang(1); }}>
          <ChonNamHoc gt={idNamHoc} onDoi={setIdNamHoc} coTatCa />
          {ch.locDot && (
            <label className="truong ngang"><span>Đợt</span>
              <select value={dot} onChange={(e) => setDot(e.target.value)}>
                <option value="">Tất cả</option><option value="1">Đợt 1</option><option value="2">Đợt 2</option>
              </select>
            </label>
          )}
          <label className="truong ngang"><span>{theoDonVi ? 'Tiểu đoàn' : 'Khoa/Viện'}</span>
            <select value={locDonVi} onChange={(e) => setLocDonVi(e.target.value)}>
              <option value="">Tất cả</option>
              {(dsDonVi.duLieu ?? []).map((k) => theoDonVi
                ? <option key={k.ID_DonVi} value={k.ID_DonVi}>{k.TenDonVi}</option>
                : <option key={k.ID_KVT} value={k.ID_KVT}>{k.TenKVT}</option>)}
            </select>
          </label>
          <label className="truong ngang"><span>Thẩm định</span>
            <select value={trangThaiThamDinh} onChange={(e) => setTrangThaiThamDinh(e.target.value)}>
              <option value="">Tất cả</option>
              <option value="ChoThamDinh">Còn chờ thẩm định</option>
              <option value="DaXong">Đã thẩm định xong</option>
            </select>
          </label>
          <label className="truong ngang"><span>Từ khóa</span>
            <input value={tuKhoaNhap} placeholder="Số phiếu, mã hoặc tên đề tài…" onChange={(e) => setTuKhoaNhap(e.target.value)} />
          </label>
          <button className="nut chinh" type="submit">Tìm</button>
        </form>
        <HopLoi loi={ds.loi} />
        <Bang cot={cot} dong={ds.loi ? [] : ds.duLieu?.danhSach} khoa={(d) => d[ch.cotMa]} dangChon={dangChon}
          onChon={(d) => setDangChon(d[ch.cotMa])} rong={`Chưa có ${ch.tenPhieu} nào.`} />
        <PhanTrang duLieu={ds.loi ? null : ds.duLieu} pt={pt} />
        <p className="ghi-chu-nho">Bấm vào một dòng để xem chi tiết phiếu.</p>
      </The>

      {dangChon && <ChiTietPhieu ch={ch} id={dangChon} onThayDoi={() => void ds.taiLai()} onDong={() => setDangChon(null)} />}
    </div>
  );
}

interface LuaChon { kl: '' | 'Dat' | 'KhongDat'; nx: string }

function ChiTietPhieu({ ch, id, onThayDoi, onDong }: { ch: CauHinhPhieu; id: string; onThayDoi: () => void; onDong: () => void }) {
  const q = useQuyen();
  const xacNhan = useXacNhan();
  const thucHien = useThucHien();
  const ct = useTai(() => api.get<{ Phieu: Dong; ChiTiet: Dong[] }>(`/api/${ch.loai}/${encodeURIComponent(id)}`), [ch.loai, id]);
  const [luaChon, setLuaChon] = useState<Record<string, LuaChon>>({});
  const [dangGui, setDangGui] = useState(false);
  const [dangSua, setDangSua] = useState(false);

  useEffect(() => { setLuaChon({}); setDangSua(false); }, [id]);

  const dsCho = (ct.duLieu?.ChiTiet ?? []).filter((d) => d.KetLuanThamDinh === 'ChoThamDinh');
  const duocThamDinh = q.laN2 && dsCho.length > 0;
  const daChon = Object.entries(luaChon).filter(([, v]) => v.kl !== '');
  // N1 chỉ sửa được phiếu khi mọi dòng còn chờ thẩm định (API kiểm tra lại)
  const tatCaDong = ct.duLieu?.ChiTiet ?? [];
  const duocSua = q.laN1 && !!ch.truongSua && tatCaDong.length > 0 && tatCaDong.every((d) => d.KetLuanThamDinh === 'ChoThamDinh');

  const dat = useCallback((ma: string, gt: Partial<LuaChon>) =>
    setLuaChon((x) => ({ ...x, [ma]: { ...(x[ma] ?? { kl: '', nx: '' }), ...gt } })), []);

  const taiLai = () => { void ct.taiLai(); onThayDoi(); };

  const luuThamDinh = async () => {
    const dongY = await xacNhan('Xác nhận kết luận thẩm định', (
      <div>
        <p>Lưu kết luận thẩm định cho <b>{ch.tenPhieu} {id}</b>:</p>
        <ul className="ds-xac-nhan">
          {daChon.map(([ma, v]) => <li key={ma}>{ma}: <b>{TEN_KET_LUAN[v.kl]}</b>{v.nx ? ` — ${v.nx}` : ''}</li>)}
        </ul>
        <p className="canh-bao-chu">Kết luận đã lưu sẽ không sửa được.</p>
      </div>
    ), { nutDongY: 'Lưu kết luận' });
    if (!dongY) return;
    setDangGui(true);
    const ok = await thucHien(() => api.post(`/api/${ch.loai}/${encodeURIComponent(id)}/thamdinh`, {
      KetQua: daChon.map(([ma, v]) => ({ ID_DeTai: ma, KetLuanThamDinh: v.kl, NhanXetThamDinh: v.nx }))
    }));
    setDangGui(false);
    if (ok) { setLuaChon({}); taiLai(); }
  };

  const cot: Cot[] = [
    ...ch.cotChiTiet,
    {
      tieuDe: 'Kết luận thẩm định',
      o: (d) => {
        if (!(duocThamDinh && d.KetLuanThamDinh === 'ChoThamDinh')) return <NhanKetLuan gt={d.KetLuanThamDinh} />;
        const lyDoKhoa = ch.khoaDat?.(d) ?? null;
        return (
          <select value={luaChon[d.ID_DeTai]?.kl ?? ''} onChange={(e) => dat(d.ID_DeTai, { kl: e.target.value as LuaChon['kl'] })}
            title={lyDoKhoa ?? undefined}>
            <option value="">— Chưa kết luận —</option>
            <option value="Dat" disabled={!!lyDoKhoa}>Đạt{lyDoKhoa ? ' (không được chọn)' : ''}</option>
            <option value="KhongDat">Không đạt</option>
          </select>
        );
      }
    },
    {
      tieuDe: 'Nhận xét',
      o: (d) => (duocThamDinh && d.KetLuanThamDinh === 'ChoThamDinh'
        ? <input className="o-nhan-xet" maxLength={1000} placeholder="Nhận xét (không bắt buộc)" value={luaChon[d.ID_DeTai]?.nx ?? ''}
            onChange={(e) => dat(d.ID_DeTai, { nx: e.target.value })} />
        : d.NhanXetThamDinh)
    }
  ];

  return (
    <The tieuDe={`Chi tiết ${ch.tenPhieu} ${id}`} phai={<button className="nut phu" onClick={onDong}>Đóng</button>}>
      <HopLoi loi={ct.loi} />
      {ct.duLieu && (
        <>
          <ThongTinLuoi muc={ch.thongTinDau(ct.duLieu.Phieu)} />
          {dangSua && duocSua && ch.truongSua
            ? <FormSuaPhieu ch={ch} id={id} chiTiet={ct.duLieu.ChiTiet} truong={ch.truongSua}
                onXong={() => { setDangSua(false); taiLai(); }} onHuy={() => setDangSua(false)} />
            : <Bang cot={cot} dong={ct.duLieu.ChiTiet} khoa={(d) => d.ID_DeTai} />}
          {ch.khoaDat && duocThamDinh && (
            <p className="ghi-chu-nho">Đề tài xếp loại "Không đạt" (điểm dưới 5,00) không được kết luận Đạt (R9).</p>
          )}
          <div className="hang-nut">
            {duocThamDinh && (
              <button className="nut chinh" disabled={daChon.length === 0 || dangGui} onClick={() => void luuThamDinh()}>
                Lưu kết luận thẩm định ({daChon.length}/{dsCho.length})
              </button>
            )}
            {q.laN2 && dsCho.length === 0 && <span className="nhan xanh">Phiếu đã thẩm định xong</span>}
            {duocSua && !dangSua && <button className="nut phu" onClick={() => setDangSua(true)}>Sửa phiếu</button>}
            {ch.hanhDongChiTiet?.(ct.duLieu, taiLai)}
          </div>
        </>
      )}
    </The>
  );
}

/** Giá trị ban đầu của ô nhập: số hiển thị dấu phẩy thập phân (docSo đọc lại được). */
const giaTriDau = (t: TruongSua, v: unknown) => (v == null ? '' : t.kieu === 'so' ? so(v) : String(v));

/**
 * Form N1 sửa phiếu: chỉ sửa nội dung các dòng sẵn có, giữ nguyên số phiếu, Khoa/Đơn vị, đợt và danh sách đề tài.
 * Gửi đủ mọi dòng (PUT /api/{loai}/{id}); quy tắc nghiệp vụ do API kiểm tra lại như lúc lập.
 */
function FormSuaPhieu({ ch, id, chiTiet, truong, onXong, onHuy }: {
  ch: CauHinhPhieu; id: string; chiTiet: Dong[]; truong: TruongSua[]; onXong: () => void; onHuy: () => void;
}) {
  const xacNhan = useXacNhan();
  const thucHien = useThucHien();
  const [dangGui, setDangGui] = useState(false);
  const [nhap, setNhap] = useState<Record<string, Record<string, string>>>(() =>
    Object.fromEntries(chiTiet.map((d) => [d.ID_DeTai, Object.fromEntries(truong.map((t) => [t.khoa, giaTriDau(t, d[t.khoa])]))])));

  const sua = (ma: string, khoa: string, v: string) => setNhap((x) => ({ ...x, [ma]: { ...x[ma], [khoa]: v } }));

  const gui = async () => {
    const dongY = await xacNhan('Lưu sửa phiếu',
      <p>Lưu nội dung đã sửa của <b>{ch.tenPhieu} {id}</b> ({chiTiet.length} đề tài)?</p>, { nutDongY: 'Lưu' });
    if (!dongY) return;
    setDangGui(true);
    const ok = await thucHien(() => api.put(`/api/${ch.loai}/${encodeURIComponent(id)}`, {
      DeTai: chiTiet.map((d) => ({
        ID_DeTai: d.ID_DeTai,
        ...Object.fromEntries(truong.map((t) => {
          const v = nhap[d.ID_DeTai]?.[t.khoa] ?? '';
          return [t.khoa, t.kieu === 'so' ? docSo(v, `${t.nhan} của đề tài ${d.ID_DeTai}`) ?? null : v];
        }))
      }))
    }), `Đã cập nhật ${ch.tenPhieu} ${id}.`);
    setDangGui(false);
    if (ok) onXong();
  };

  return (
    <div className="form-doc">
      <p className="ghi-chu-nho">Chỉ sửa nội dung từng dòng; số phiếu, đơn vị gửi hồ sơ{ch.locDot ? ', đợt' : ''} và danh sách đề tài giữ nguyên.</p>
      {chiTiet.map((d) => (
        <fieldset key={d.ID_DeTai} className="khoi-dong">
          <legend>{d.ID_DeTai} — {d.TenDeTai}</legend>
          <div className="luoi-form">
            {truong.map((t) => {
              const v = nhap[d.ID_DeTai]?.[t.khoa] ?? '';
              return (
                <Truong key={t.khoa} nhan={t.nhan} batBuoc={t.batBuoc} goiY={t.goiY} rong={t.rong}>
                  {t.kieu === 'vanBan'
                    ? <textarea rows={2} value={v} maxLength={t.toiDa} onChange={(e) => sua(d.ID_DeTai, t.khoa, e.target.value)} />
                    : <input className={t.kieu === 'so' ? 'o-so' : undefined} value={v} maxLength={t.toiDa}
                        onChange={(e) => sua(d.ID_DeTai, t.khoa, e.target.value)} />}
                </Truong>
              );
            })}
          </div>
        </fieldset>
      ))}
      <div className="hang-nut">
        <span className="gian" />
        <button className="nut phu" onClick={onHuy}>Hủy</button>
        <button className="nut chinh" disabled={dangGui} onClick={() => void gui()}>Lưu sửa phiếu</button>
      </div>
    </div>
  );
}

/** Ô chọn năm học + thông tin hạn/tham số dùng trong form lập phiếu. */
export function useNamHocDangChon(idNamHoc: string, dsNamHoc: Dong[]) {
  return dsNamHoc.find((n) => n.ID_NamHoc === idNamHoc);
}
