import { useState } from 'react';
import { api, thamSo, type Dong } from '../api';
import { diem, docSo, ngay } from '../dinhDang';
import { useQuyen } from '../phien';
import { Bang, ChonKhoa, HopLoi, useTai, useThucHien, useXacNhan } from '../thanhPhan';
import PhieuChung from './PhieuChung';

export default function NghiemThu() {
  const q = useQuyen();
  return (
    <PhieuChung ch={{
      loai: 'nghiemthu',
      tieuDeTrang: q.laN2 ? 'Thẩm định phiếu kết quả nghiệm thu' : 'Phiếu kết quả nghiệm thu (MB04)',
      tenPhieu: 'phiếu nghiệm thu',
      cotMa: 'ID_PhieuNT',
      gioiThieu: q.laN1
        ? 'BP1 lập phiếu kết quả nghiệm thu cho đề tài đã đạt đủ 2 đợt tiến độ, theo hồ sơ Khoa/Viện gửi lên.'
        : 'Xếp loại theo điểm trung bình thang 10: Xuất sắc ≥ 9; Giỏi ≥ 8; Khá ≥ 7; Đạt ≥ 5; Không đạt < 5.',
      cotDanhSachThem: [{ tieuDe: 'Khoa, viện, trung tâm', o: (d) => d.TenKVT }],
      cotChiTiet: [
        { tieuDe: 'Mã đề tài', o: (d) => <b>{d.ID_DeTai}</b> },
        { tieuDe: 'Tên đề tài', o: (d) => <div className="o-dai">{d.TenDeTai}</div> },
        { tieuDe: 'Cán bộ hướng dẫn', o: (d) => d.CanBoHD },
        { tieuDe: 'Điểm trung bình', o: (d) => <b>{diem(d.DiemTrungBinh)}</b>, canPhai: true },
        { tieuDe: 'Xếp loại', o: (d) => d.XepLoai && <span className={`nhan ${d.XepLoai === 'Không đạt' ? 'do' : 'lam'}`}>{d.XepLoai}</span> },
        { tieuDe: 'Kết quả nghiệm thu', o: (d) => <div className="o-dai">{d.KetQuaNghiemThu}{d.GhiChu && <small>Ghi chú: {d.GhiChu}</small>}</div> }
      ],
      thongTinDau: (p) => [
        ['Mã phiếu', p.ID_PhieuNT], ['Ngày lập', ngay(p.NgayLap)], ['Khoa, viện, trung tâm', p.TenKVT], ['Người lập', p.TenNguoiDung]
      ],
      // Xếp loại do API tính (R9); giao diện chỉ khóa lựa chọn, API vẫn kiểm tra lại
      khoaDat: (d) => (d.XepLoai === 'Không đạt' ? 'Điểm dưới 5,00 (xếp loại Không đạt) không được kết luận Đạt' : null),
      truongSua: q.laN1 ? [
        { khoa: 'DiemTrungBinh', nhan: 'Điểm trung bình', kieu: 'so', batBuoc: true },
        { khoa: 'KetQuaNghiemThu', nhan: 'Kết quả nghiệm thu', kieu: 'vanBan', toiDa: 2000, rong: true },
        { khoa: 'GhiChu', nhan: 'Ghi chú', toiDa: 200 }
      ] : undefined,
      nutLap: 'Lập phiếu nghiệm thu',
      formLap: q.laN1 ? (xong, huy) => <FormLapNghiemThu onXong={xong} onHuy={huy} /> : undefined
    }} />
  );
}

interface DongNhap { chon: boolean; DiemTrungBinh: string; KetQuaNghiemThu: string; GhiChu: string }

function FormLapNghiemThu({ onXong, onHuy }: { onXong: (ma: string) => void; onHuy: () => void }) {
  const [idKVT, setIdKVT] = useState('');
  const [tenKVT, setTenKVT] = useState('');
  const [nhap, setNhap] = useState<Record<string, DongNhap>>({});
  const [dangGui, setDangGui] = useState(false);
  const xacNhan = useXacNhan();
  const thucHien = useThucHien();
  const ds = useTai(() => (idKVT ? api.get<Dong[]>(`/api/nghiemthu/detai-co-the-nop${thamSo({ idKVT })}`) : Promise.resolve([])), [idKVT]);

  const sua = (ma: string, gt: Partial<DongNhap>) =>
    setNhap((x) => ({ ...x, [ma]: { ...(x[ma] ?? { chon: false, DiemTrungBinh: '', KetQuaNghiemThu: '', GhiChu: '' }), ...gt } }));
  const daChon = Object.entries(nhap).filter(([, v]) => v.chon);

  const gui = async () => {
    const dongY = await xacNhan('Gửi phiếu nghiệm thu', <p>Gửi phiếu nghiệm thu của <b>{tenKVT}</b> cho <b>{daChon.length}</b> đề tài?</p>, { nutDongY: 'Gửi phiếu' });
    if (!dongY) return;
    setDangGui(true);
    let ma = '';
    const ok = await thucHien(async () => {
      const kq = await api.post('/api/nghiemthu', {
        ID_KVT: idKVT,
        DeTai: daChon.map(([id, v]) => ({ ID_DeTai: id, DiemTrungBinh: docSo(v.DiemTrungBinh, `Điểm nghiệm thu của đề tài ${id}`) ?? null, KetQuaNghiemThu: v.KetQuaNghiemThu, GhiChu: v.GhiChu }))
      });
      ma = kq.ID_PhieuNT;
      return kq;
    }, (kq) => `Đã lập ${(kq as Dong).ID_PhieuNT}: ` +
      (kq as Dong).DeTai.map((x: Dong) => `${x.ID_DeTai} ${diem(x.DiemTrungBinh)} (${x.XepLoai})`).join(', '));
    setDangGui(false);
    if (ok) onXong(ma);
  };

  return (
    <div className="form-doc">
      <div className="hang-loc">
        <ChonKhoa gt={idKVT} onDoi={(v, ten) => { setIdKVT(v); setTenKVT(ten); setNhap({}); }} />
      </div>
      <p className="ghi-chu-nho">Chỉ hiện đề tài của Khoa/Viện đã chọn, đã có tiến độ đợt 1 và đợt 2 đều Đạt, chưa có phiếu nghiệm thu đang chờ/đã đạt. Điểm trung bình quy về thang 10.</p>
      <HopLoi loi={ds.loi} />
      <Bang dong={ds.duLieu} khoa={(d) => d.ID_DeTai} rong={idKVT ? 'Không có đề tài nào đủ điều kiện nghiệm thu.' : 'Chọn Khoa/Viện gửi hồ sơ để hiện danh sách đề tài.'}
        cot={[
          { tieuDe: 'Chọn', rong: '50px', o: (d) => <input type="checkbox" checked={!!nhap[d.ID_DeTai]?.chon} onChange={(e) => sua(d.ID_DeTai, { chon: e.target.checked })} /> },
          { tieuDe: 'Mã đề tài', o: (d) => <b>{d.ID_DeTai}</b> },
          { tieuDe: 'Tên đề tài', o: (d) => <div className="o-dai">{d.TenDeTai}</div> },
          { tieuDe: 'Năm học', o: (d) => d.ID_NamHoc },
          { tieuDe: 'Hạn nghiệm thu', o: (d) => ngay(d.HanNghiemThu) },
          { tieuDe: 'Điểm trung bình', o: (d) => <input className="o-so" disabled={!nhap[d.ID_DeTai]?.chon} placeholder="0–10"
              value={nhap[d.ID_DeTai]?.DiemTrungBinh ?? ''} onChange={(e) => sua(d.ID_DeTai, { DiemTrungBinh: e.target.value })} /> },
          { tieuDe: 'Kết quả nghiệm thu', o: (d) => <input className="o-rong" disabled={!nhap[d.ID_DeTai]?.chon} maxLength={2000}
              value={nhap[d.ID_DeTai]?.KetQuaNghiemThu ?? ''} onChange={(e) => sua(d.ID_DeTai, { KetQuaNghiemThu: e.target.value })} /> },
          { tieuDe: 'Ghi chú', o: (d) => <input className="o-rong" disabled={!nhap[d.ID_DeTai]?.chon} maxLength={200}
              value={nhap[d.ID_DeTai]?.GhiChu ?? ''} onChange={(e) => sua(d.ID_DeTai, { GhiChu: e.target.value })} /> }
        ]} />
      <div className="hang-nut">
        <span className="gian" />
        <button className="nut phu" onClick={onHuy}>Hủy</button>
        <button className="nut chinh" disabled={dangGui || daChon.length === 0 || !idKVT} onClick={() => void gui()}>Gửi phiếu nghiệm thu ({daChon.length})</button>
      </div>
    </div>
  );
}


/* =====================================================================
 * MẪU THAM KHẢO CHỈNH NHANH GIAO DIỆN (NghiemThu.tsx)
 * ---------------------------------------------------------------------
 * 1) Thêm / bớt cột trong cotChiTiet hoặc cotDanhSachThem:
 *    { tieuDe: 'Ghi chú', o: (d) => d.GhiChu },
 *
 * 2) Bắt buộc nhập "Kết quả nghiệm thu" trên form lập/sửa:
 *    - Thêm batBuoc: true vào truongSua cho khoa 'KetQuaNghiemThu'
 *    - Đồng bộ đổi TuyChon -> BatBuoc ở NghiemThuController.cs
 * ===================================================================== */
