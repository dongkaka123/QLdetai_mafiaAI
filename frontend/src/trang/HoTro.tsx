import { useState } from 'react';
import { api, thamSo, type Dong, type TrangDuLieu } from '../api';
import { docSo, homNayISO, ngay, phanTram, so } from '../dinhDang';
import { useQuyen } from '../phien';
import {
  Bang, ChonNamHoc, HopLoi, HopThoai, NhanMuc, PhanTrang, The, Truong, usePhanTrang, useTai, useThucHien, useXacNhan
} from '../thanhPhan';
import { HoSoDeTai } from './TraCuu';

const CAC_MUC = ['Đỏ', 'Vàng', 'Xanh', 'Chưa đến hạn'] as const;
const KIEN_NGHI = ['Tiếp tục', 'Điều chỉnh', 'Dừng'] as const;

export default function HoTro() {
  const q = useQuyen();
  const [idNamHoc, setIdNamHoc] = useState('');
  const [dot, setDot] = useState('');
  const [muc, setMuc] = useState<string[]>(['Đỏ', 'Vàng']);
  const [moKiemTra, setMoKiemTra] = useState<Dong | null>(null);
  const [ghiKetLuan, setGhiKetLuan] = useState<Dong | null>(null);
  const [xemHoSo, setXemHoSo] = useState<string | null>(null);
  const [chuaKetLuan, setChuaKetLuan] = useState('');

  // Đổi bộ lọc thì về trang 1
  const ptCb = usePhanTrang(`${idNamHoc}|${dot}|${muc.join(',')}`);
  const ptKt = usePhanTrang(chuaKetLuan);
  const cb = useTai(() => api.get<TrangDuLieu>(`/api/hotro/canhbao${thamSo({ idNamHoc, dot, mucCanhBao: muc, trang: ptCb.trang, kichThuoc: ptCb.kichThuoc })}`),
    [idNamHoc, dot, muc.join('|'), ptCb.trang, ptCb.kichThuoc]);
  const kt = useTai(() => api.get<TrangDuLieu>(`/api/hotro/kiemtra${thamSo({ chuaKetLuan, trang: ptKt.trang, kichThuoc: ptKt.kichThuoc })}`),
    [chuaKetLuan, ptKt.trang, ptKt.kichThuoc]);
  const taiLaiTatCa = () => { void cb.taiLai(); void kt.taiLai(); };

  const doiMuc = (m: string, chon: boolean) => setMuc((x) => (chon ? [...x, m] : x.filter((y) => y !== m)));
  // Số theo mức do API tính trên toàn tập lọc (tongHop), không đếm riêng trang đang xem
  const demMuc = (truong: 'SoDo' | 'SoVang') => Number(cb.duLieu?.tongHop?.[truong] ?? 0);

  return (
    <div className="trang">
      <h1>Hỗ trợ quyết định — cảnh báo lệch tiến độ</h1>
      <p className="mo-ta">
        Mức cảnh báo do hệ thống tính từ kế hoạch và phiếu tiến độ mới nhất của từng đợt.
        {q.laN2 ? ' BP2 mở phiếu kiểm tra tại chỗ từ dòng cảnh báo và ghi kết luận, kiến nghị.' : ' Số liệu toàn Học viện; BP1 xem cảnh báo và phiếu kiểm tra tại chỗ, không mở hoặc kết luận kiểm tra.'}
      </p>

      <The tieuDe="Danh sách cảnh báo" phai={<>
        <ChonNamHoc gt={idNamHoc} onDoi={setIdNamHoc} coTatCa />
        <label className="truong ngang"><span>Đợt</span>
          <select value={dot} onChange={(e) => setDot(e.target.value)}>
            <option value="">Tất cả</option><option value="1">Đợt 1</option><option value="2">Đợt 2</option>
          </select>
        </label>
        <button className="nut phu" onClick={taiLaiTatCa}>Tải lại</button>
      </>}>
        <div className="hang-loc">
          <span>Mức cảnh báo:</span>
          {CAC_MUC.map((m) => (
            <label key={m} className="o-chon">
              <input type="checkbox" checked={muc.includes(m)} onChange={(e) => doiMuc(m, e.target.checked)} /> <NhanMuc gt={m} />
            </label>
          ))}
          {cb.duLieu && <span className="thong-tin-phu">Đỏ: <b>{demMuc('SoDo')}</b> · Vàng: <b>{demMuc('SoVang')}</b></span>}
        </div>
        <HopLoi loi={muc.length === 0 ? 'Chọn ít nhất một mức cảnh báo.' : cb.loi} />
        <Bang dong={muc.length === 0 || cb.loi ? [] : cb.duLieu?.danhSach} khoa={(d) => `${d.ID_DeTai}-${d.Dot}`} rong="Không có đề tài nào ở mức đã chọn."
          cot={[
            { tieuDe: 'Mức', o: (d) => <NhanMuc gt={d.MucCanhBao} /> },
            { tieuDe: 'Mã đề tài', o: (d) => <a className="lien-ket" onClick={() => setXemHoSo(d.ID_DeTai)}>{d.ID_DeTai}</a> },
            { tieuDe: 'Tên đề tài', o: (d) => <div className="o-dai">{d.TenDeTai}</div> },
            { tieuDe: 'Khoa', o: (d) => d.TenKVT },
            { tieuDe: 'Đợt', o: (d) => d.Dot, canPhai: true },
            { tieuDe: 'Hạn nộp', o: (d) => ngay(d.HanNop) },
            { tieuDe: 'Ngày nộp', o: (d) => ngay(d.NgayNop) },
            { tieuDe: 'Kế hoạch', o: (d) => phanTram(d.PhanTramKeHoach), canPhai: true },
            { tieuDe: 'Thực tế', o: (d) => phanTram(d.PhanTramThucTe), canPhai: true },
            { tieuDe: 'Độ lệch (điểm %)', o: (d) => <b>{so(d.DoLech)}</b>, canPhai: true },
            { tieuDe: 'Lý do', o: (d) => d.LyDo },
            ...(q.laN2 ? [{
              tieuDe: 'Kiểm tra tại chỗ',
              o: (d: Dong) => d.ID_KiemTraDangMo
                ? <span className="nhan cho" title="Đề tài đang có phiếu kiểm tra chưa kết luận">Đang mở {d.ID_KiemTraDangMo}</span>
                : <button className="nut nho chinh" onClick={() => setMoKiemTra(d)}>Mở kiểm tra</button>
            }] : [])
          ]} />
        <PhanTrang duLieu={muc.length === 0 || cb.loi ? null : cb.duLieu} pt={ptCb} />
      </The>

      <The tieuDe="Phiếu kiểm tra tại chỗ" phai={
        <label className="truong ngang"><span>Tình trạng</span>
          <select value={chuaKetLuan} onChange={(e) => setChuaKetLuan(e.target.value)}>
            <option value="">Tất cả</option><option value="true">Chưa kết luận</option><option value="false">Đã kết luận</option>
          </select>
        </label>}>
        <HopLoi loi={kt.loi} />
        <Bang dong={kt.loi ? [] : kt.duLieu?.danhSach} khoa={(d) => d.ID_KiemTra} rong="Chưa có phiếu kiểm tra tại chỗ."
          cot={[
            { tieuDe: 'Mã phiếu', o: (d) => <b>{d.ID_KiemTra}</b> },
            { tieuDe: 'Đề tài', o: (d) => <div className="o-dai">{d.ID_DeTai}<small>{d.TenDeTai}</small></div> },
            { tieuDe: 'Đợt', o: (d) => d.Dot, canPhai: true },
            { tieuDe: 'Ngày kiểm tra', o: (d) => ngay(d.NgayKiemTra) },
            { tieuDe: 'Người mở phiếu', o: (d) => d.NguoiMoPhieu },
            { tieuDe: 'Kế hoạch', o: (d) => phanTram(d.PhanTramKeHoach), canPhai: true },
            { tieuDe: 'Tự báo', o: (d) => phanTram(d.PhanTramTuBao), canPhai: true },
            { tieuDe: 'Kiểm tra', o: (d) => phanTram(d.PhanTramKiemTra), canPhai: true },
            { tieuDe: 'Tự báo − kiểm tra', o: (d) => so(d.ChenhLechTuBao), canPhai: true },
            { tieuDe: 'Kết luận', o: (d) => <div className="o-dai">{d.KetLuan}</div> },
            { tieuDe: 'Kiến nghị', o: (d) => d.KienNghi },
            {
              tieuDe: 'Tình trạng', o: (d) => d.KetLuan == null
                ? (q.laN2 ? <button className="nut nho chinh" onClick={() => setGhiKetLuan(d)}>Ghi kết luận</button> : <span className="nhan cho">Chưa kết luận</span>)
                : <span className="nhan xanh">Đã kết luận</span>
            }
          ]} />
        <PhanTrang duLieu={kt.loi ? null : kt.duLieu} pt={ptKt} />
      </The>

      {moKiemTra && <HopMoKiemTra dong={moKiemTra} onDong={() => setMoKiemTra(null)} onXong={() => { setMoKiemTra(null); taiLaiTatCa(); }} />}
      {ghiKetLuan && <HopGhiKetLuan phieu={ghiKetLuan} onDong={() => setGhiKetLuan(null)} onXong={() => { setGhiKetLuan(null); taiLaiTatCa(); }} />}
      {xemHoSo && <HoSoDeTai id={xemHoSo} onDong={() => setXemHoSo(null)} onThayDoi={() => { void cb.taiLai(); void kt.taiLai(); }} />}
    </div>
  );
}

function HopMoKiemTra({ dong, onDong, onXong }: { dong: Dong; onDong: () => void; onXong: () => void }) {
  const [ngayKT, setNgayKT] = useState(homNayISO());
  const xacNhan = useXacNhan();
  const thucHien = useThucHien();
  const gui = async () => {
    const dongY = await xacNhan('Mở phiếu kiểm tra tại chỗ',
      <p>Mở phiếu kiểm tra tại chỗ cho đề tài <b>{dong.ID_DeTai}</b>, đợt <b>{dong.Dot}</b>, ngày <b>{ngay(ngayKT)}</b>?</p>,
      { nutDongY: 'Mở phiếu' });
    if (!dongY) return;
    if (await thucHien(() => api.post('/api/hotro/kiemtra', { ID_DeTai: dong.ID_DeTai, Dot: dong.Dot, NgayKiemTra: ngayKT || null }),
      (kq) => `Đã mở phiếu ${(kq as Dong).ID_KiemTra ?? ''}.`)) onXong();
  };
  return (
    <HopThoai tieuDe="Mở phiếu kiểm tra tại chỗ" rong="nho" onDong={onDong}
      chan={<><button className="nut phu" onClick={onDong}>Hủy</button><button className="nut chinh" onClick={() => void gui()}>Mở phiếu</button></>}>
      <div className="form-doc">
        <p><b>{dong.ID_DeTai}</b> — {dong.TenDeTai}</p>
        <p>Đợt {dong.Dot}: kế hoạch {phanTram(dong.PhanTramKeHoach)}, tự báo {phanTram(dong.PhanTramThucTe) || 'chưa nộp'} · <NhanMuc gt={dong.MucCanhBao} /> {dong.LyDo}</p>
        <Truong nhan="Ngày kiểm tra" batBuoc goiY="Không được sau ngày hôm nay.">
          <input type="date" value={ngayKT} max={homNayISO()} onChange={(e) => setNgayKT(e.target.value)} />
        </Truong>
      </div>
    </HopThoai>
  );
}

function HopGhiKetLuan({ phieu, onDong, onXong }: { phieu: Dong; onDong: () => void; onXong: () => void }) {
  const [phanTramKT, setPhanTramKT] = useState('');
  const [ketLuan, setKetLuan] = useState('');
  const [kienNghi, setKienNghi] = useState('');
  const xacNhan = useXacNhan();
  const thucHien = useThucHien();
  const gui = async () => {
    // Kiểm tra ô phần trăm trước khi hỏi xác nhận: nhập chữ thì báo lỗi, không gửi đi.
    let soPhanTram: number | undefined;
    if (!(await thucHien(async () => { soPhanTram = docSo(phanTramKT, 'Phần trăm khối lượng kiểm tra'); }))) return;
    const dongY = await xacNhan('Ghi kết luận kiểm tra',
      <div>
        <p>Ghi kết luận cho phiếu <b>{phieu.ID_KiemTra}</b> (đề tài {phieu.ID_DeTai}, đợt {phieu.Dot}):</p>
        <ul className="ds-xac-nhan">
          <li>Phần trăm kiểm tra: <b>{soPhanTram === undefined ? 'để trống' : phanTram(soPhanTram)}</b></li>
          <li>Kiến nghị: <b>{kienNghi || '—'}</b></li>
        </ul>
        <p className="canh-bao-chu">Kết luận đã ghi sẽ không sửa được.</p>
      </div>, { nutDongY: 'Ghi kết luận' });
    if (!dongY) return;
    if (await thucHien(() => api.put(`/api/hotro/kiemtra/${encodeURIComponent(phieu.ID_KiemTra)}/ketluan`, {
      PhanTramKiemTra: soPhanTram ?? null, KetLuan: ketLuan, KienNghi: kienNghi
    }))) onXong();
  };
  return (
    <HopThoai tieuDe={`Kết luận kiểm tra ${phieu.ID_KiemTra}`} rong="vua" onDong={onDong}
      chan={<><button className="nut phu" onClick={onDong}>Hủy</button><button className="nut chinh" onClick={() => void gui()}>Ghi kết luận</button></>}>
      <div className="form-doc">
        <p><b>{phieu.ID_DeTai}</b> — {phieu.TenDeTai} · Đợt {phieu.Dot} · Kế hoạch {phanTram(phieu.PhanTramKeHoach)} · Tự báo {phanTram(phieu.PhanTramTuBao) || 'chưa nộp'}</p>
        <Truong nhan="Phần trăm khối lượng kiểm tra thực tế" goiY="0–100; để trống nếu không xác định.">
          <input className="o-so" value={phanTramKT} onChange={(e) => setPhanTramKT(e.target.value)} />
        </Truong>
        <Truong nhan="Kết luận" batBuoc>
          <textarea rows={3} maxLength={1000} value={ketLuan} onChange={(e) => setKetLuan(e.target.value)} />
        </Truong>
        <Truong nhan="Kiến nghị" batBuoc>
          <select value={kienNghi} onChange={(e) => setKienNghi(e.target.value)}>
            <option value="">— Chọn kiến nghị —</option>
            {KIEN_NGHI.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
        </Truong>
      </div>
    </HopThoai>
  );
}


/* =====================================================================
 * MẪU THAM KHẢO CHỈNH NHANH GIAO DIỆN (HoTro.tsx)
 * ---------------------------------------------------------------------
 * 1) Đổi mức cảnh báo mặc định khi mở trang:
 *    Sửa useState<string[]>(['Đỏ', 'Vàng']) -> ['Đỏ', 'Vàng', 'Xanh'] (hoặc cả 4 mức)
 *
 * 2) Thêm / bớt cột trong bảng cảnh báo hoặc bảng phiếu kiểm tra:
 *    { tieuDe: 'Cán bộ HD', o: (d) => d.CanBoHD },  (nhớ có cột trong SELECT ở HoTroController.cs)
 *
 * 3) Thêm nhãn tổng số bản ghi lọc được cạnh Đỏ / Vàng:
 *    <span className="thong-tin-phu">Tổng dòng lọc: <b>{cb.duLieu?.tongSo ?? 0}</b></span>
 *
 * 4) Thêm dòng Tổng ở chân bảng cảnh báo:
 *    chan={cb.duLieu && <tr><td colSpan={9}><b>Tổng cảnh báo</b></td><td className="phai"><b>{cb.duLieu.tongSo}</b></td></tr>}
 * ===================================================================== */
