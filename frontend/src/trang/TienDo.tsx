import { useState } from 'react';
import { api, thamSo, type Dong } from '../api';
import { docSo, ngay, phanTram } from '../dinhDang';
import { useQuyen } from '../phien';
import { Bang, ChonKhoa, HopLoi, useTai, useThucHien, useXacNhan } from '../thanhPhan';
import PhieuChung from './PhieuChung';

export default function TienDo() {
  const q = useQuyen();
  return (
    <PhieuChung ch={{
      loai: 'tiendo',
      tieuDeTrang: q.laN2 ? 'Thẩm định phiếu kết quả tiến độ' : 'Phiếu kết quả tiến độ (MB03)',
      tenPhieu: 'phiếu tiến độ',
      cotMa: 'ID_PhieuTD',
      locDot: true,
      gioiThieu: q.laN1
        ? 'BP1 lập phiếu kết quả tiến độ theo đợt cho các đề tài đang thực hiện, theo hồ sơ Khoa/Viện gửi lên.'
        : 'So sánh phần trăm thực tế với kế hoạch, ghi kết luận Đạt/Không đạt cho từng đề tài.',
      cotDanhSachThem: [
        { tieuDe: 'Đợt', o: (d) => `Đợt ${d.Dot}` },
        { tieuDe: 'Khoa, viện, trung tâm', o: (d) => d.TenKVT }
      ],
      cotChiTiet: [
        { tieuDe: 'Mã đề tài', o: (d) => <b>{d.ID_DeTai}</b> },
        { tieuDe: 'Tên đề tài', o: (d) => <div className="o-dai">{d.TenDeTai}</div> },
        { tieuDe: 'Cán bộ hướng dẫn', o: (d) => d.CanBoHD },
        { tieuDe: 'Hạn nộp', o: (d) => ngay(d.HanNop) },
        { tieuDe: 'Kế hoạch', o: (d) => phanTram(d.PhanTramKeHoach), canPhai: true },
        { tieuDe: 'Thực tế', o: (d) => <b>{phanTram(d.PhanTramThucTe)}</b>, canPhai: true },
        { tieuDe: 'Kết quả tiến độ', o: (d) => <div className="o-dai">{d.KetQuaTienDo}{d.GhiChu && <small>Ghi chú: {d.GhiChu}</small>}</div> }
      ],
      thongTinDau: (p) => [
        ['Mã phiếu', p.ID_PhieuTD], ['Đợt', `Đợt ${p.Dot}`], ['Ngày lập', ngay(p.NgayLap)],
        ['Khoa, viện, trung tâm', p.TenKVT], ['Người lập', p.TenNguoiDung]
      ],
      truongSua: q.laN1 ? [
        { khoa: 'PhanTramThucTe', nhan: 'Phần trăm thực tế (%)', kieu: 'so', batBuoc: true },
        { khoa: 'KetQuaTienDo', nhan: 'Kết quả tiến độ', kieu: 'vanBan', toiDa: 2000, rong: true },
        { khoa: 'GhiChu', nhan: 'Ghi chú', toiDa: 200 }
      ] : undefined,
      nutLap: 'Lập phiếu tiến độ',
      formLap: q.laN1 ? (xong, huy) => <FormLapTienDo onXong={xong} onHuy={huy} /> : undefined
    }} />
  );
}

interface DongNhap { chon: boolean; PhanTramThucTe: string; KetQuaTienDo: string; GhiChu: string }

function FormLapTienDo({ onXong, onHuy }: { onXong: (ma: string) => void; onHuy: () => void }) {
  const [idKVT, setIdKVT] = useState('');
  const [tenKVT, setTenKVT] = useState('');
  const [dot, setDot] = useState(1);
  const [nhap, setNhap] = useState<Record<string, DongNhap>>({});
  const [dangGui, setDangGui] = useState(false);
  const xacNhan = useXacNhan();
  const thucHien = useThucHien();
  const ds = useTai(() => (idKVT ? api.get<Dong[]>(`/api/tiendo/detai-co-the-nop${thamSo({ idKVT, dot })}`) : Promise.resolve([])), [idKVT, dot]);

  const sua = (ma: string, gt: Partial<DongNhap>) =>
    setNhap((x) => ({ ...x, [ma]: { ...(x[ma] ?? { chon: false, PhanTramThucTe: '', KetQuaTienDo: '', GhiChu: '' }), ...gt } }));
  const daChon = Object.entries(nhap).filter(([, v]) => v.chon);

  const gui = async () => {
    const dongY = await xacNhan('Gửi phiếu tiến độ', <p>Gửi phiếu tiến độ <b>đợt {dot}</b> của <b>{tenKVT}</b> cho <b>{daChon.length}</b> đề tài?</p>, { nutDongY: 'Gửi phiếu' });
    if (!dongY) return;
    setDangGui(true);
    let ma = '';
    const ok = await thucHien(async () => {
      const kq = await api.post('/api/tiendo', {
        ID_KVT: idKVT,
        Dot: dot,
        DeTai: daChon.map(([id, v]) => ({ ID_DeTai: id, PhanTramThucTe: docSo(v.PhanTramThucTe, `Phần trăm thực tế của đề tài ${id}`) ?? null, KetQuaTienDo: v.KetQuaTienDo, GhiChu: v.GhiChu }))
      });
      ma = kq.ID_PhieuTD;
      return kq;
    }, (kq) => `Đã lập ${(kq as Dong).ID_PhieuTD}.`);
    setDangGui(false);
    if (ok) onXong(ma);
  };

  return (
    <div className="form-doc">
      <div className="hang-loc">
        <ChonKhoa gt={idKVT} onDoi={(v, ten) => { setIdKVT(v); setTenKVT(ten); setNhap({}); }} />
        <label className="truong ngang"><span>Đợt tiến độ</span>
          <select value={dot} onChange={(e) => { setDot(Number(e.target.value)); setNhap({}); }}>
            <option value={1}>Đợt 1</option><option value={2}>Đợt 2</option>
          </select>
        </label>
        <span className="thong-tin-phu">Chỉ hiện đề tài của Khoa/Viện đã chọn, đã có kế hoạch đợt này và chưa có phiếu đang chờ/đã đạt.</span>
      </div>
      <HopLoi loi={ds.loi} />
      <Bang dong={ds.duLieu} khoa={(d) => d.ID_DeTai} rong={idKVT ? 'Không có đề tài nào cần nộp tiến độ đợt này.' : 'Chọn Khoa/Viện gửi hồ sơ để hiện danh sách đề tài.'}
        cot={[
          { tieuDe: 'Chọn', rong: '50px', o: (d) => <input type="checkbox" checked={!!nhap[d.ID_DeTai]?.chon} onChange={(e) => sua(d.ID_DeTai, { chon: e.target.checked })} /> },
          { tieuDe: 'Mã đề tài', o: (d) => <b>{d.ID_DeTai}</b> },
          { tieuDe: 'Tên đề tài', o: (d) => <div className="o-dai">{d.TenDeTai}</div> },
          { tieuDe: 'Hạn nộp', o: (d) => ngay(d.HanNop) },
          { tieuDe: 'Kế hoạch', o: (d) => phanTram(d.PhanTramKeHoach), canPhai: true },
          { tieuDe: '% thực tế', o: (d) => <input className="o-so" disabled={!nhap[d.ID_DeTai]?.chon} placeholder="0–100"
              value={nhap[d.ID_DeTai]?.PhanTramThucTe ?? ''} onChange={(e) => sua(d.ID_DeTai, { PhanTramThucTe: e.target.value })} /> },
          { tieuDe: 'Kết quả tiến độ', o: (d) => <input className="o-rong" disabled={!nhap[d.ID_DeTai]?.chon} maxLength={2000}
              value={nhap[d.ID_DeTai]?.KetQuaTienDo ?? ''} onChange={(e) => sua(d.ID_DeTai, { KetQuaTienDo: e.target.value })} /> },
          { tieuDe: 'Ghi chú (đề nghị thay đổi)', o: (d) => <input className="o-rong" disabled={!nhap[d.ID_DeTai]?.chon} maxLength={200}
              value={nhap[d.ID_DeTai]?.GhiChu ?? ''} onChange={(e) => sua(d.ID_DeTai, { GhiChu: e.target.value })} /> }
        ]} />
      <div className="hang-nut">
        <span className="gian" />
        <button className="nut phu" onClick={onHuy}>Hủy</button>
        <button className="nut chinh" disabled={dangGui || daChon.length === 0 || !idKVT} onClick={() => void gui()}>Gửi phiếu tiến độ ({daChon.length})</button>
      </div>
    </div>
  );
}


/* =====================================================================
 * MẪU THAM KHẢO CHỈNH NHANH GIAO DIỆN (TienDo.tsx)
 * ---------------------------------------------------------------------
 * 1) Thêm / bớt cột trong cotChiTiet hoặc cotDanhSachThem:
 *    { tieuDe: 'Ghi chú', o: (d) => d.GhiChu },
 *
 * 2) Bắt buộc nhập "Kết quả tiến độ" trên form lập/sửa:
 *    - Thêm batBuoc: true vào truongSua cho khoa 'KetQuaTienDo'
 *    - Đồng bộ đổi TuyChon -> BatBuoc ở TienDoController.cs
 * ===================================================================== */
