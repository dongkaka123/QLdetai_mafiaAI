import { useState } from 'react';
import { api, type Dong } from '../api';
import { ngay } from '../dinhDang';
import { useQuyen } from '../phien';
import { ChonKhoa, ChonNamHoc, Truong, useNamHoc, useThucHien, useXacNhan } from '../thanhPhan';
import PhieuChung from './PhieuChung';

export default function DeXuat() {
  const q = useQuyen();
  return (
    <PhieuChung ch={{
      loai: 'dexuat',
      tieuDeTrang: q.laN2 ? 'Thẩm định phiếu đề xuất đề tài' : 'Phiếu đề xuất đề tài (MB01)',
      tenPhieu: 'phiếu đề xuất',
      cotMa: 'ID_PhieuDX',
      gioiThieu: q.laN1
        ? 'BP1 lập phiếu đề xuất danh mục đề tài theo hồ sơ Khoa/Viện gửi lên; phiếu chuyển BP2 thẩm định.'
        : 'Chọn phiếu, ghi kết luận Đạt/Không đạt cho từng đề tài đang chờ thẩm định.',
      cotDanhSachThem: [{ tieuDe: 'Khoa, viện, trung tâm', o: (d) => d.TenKVT }],
      cotChiTiet: [
        { tieuDe: 'Mã đề tài', o: (d) => <b>{d.ID_DeTai}</b> },
        { tieuDe: 'Tên đề tài', o: (d) => <div className="o-dai">{d.TenDeTai}{d.MucTieu && <small>Mục tiêu: {d.MucTieu}</small>}</div> },
        { tieuDe: 'Cán bộ hướng dẫn', o: (d) => d.CanBoHD },
        { tieuDe: 'Bộ môn', o: (d) => d.BoMon },
        { tieuDe: 'Sản phẩm dự kiến', o: (d) => d.SanPhamDuKien }
      ],
      thongTinDau: (p) => [
        ['Mã phiếu', p.ID_PhieuDX], ['Ngày lập', ngay(p.NgayLap)],
        ['Khoa, viện, trung tâm', p.TenKVT], ['Người lập', p.TenNguoiDung]
      ],
      truongSua: q.laN1 ? [
        { khoa: 'TenDeTai', nhan: 'Tên đề tài', batBuoc: true, toiDa: 250, rong: true },
        { khoa: 'CanBoHD', nhan: 'Cán bộ hướng dẫn chính', batBuoc: true, toiDa: 1000 },
        { khoa: 'BoMon', nhan: 'Bộ môn', toiDa: 150 },
        { khoa: 'MucTieu', nhan: 'Mục tiêu', kieu: 'vanBan', toiDa: 2000, rong: true },
        { khoa: 'NoiDungNC', nhan: 'Nội dung nghiên cứu', kieu: 'vanBan', toiDa: 4000, rong: true },
        { khoa: 'SanPhamDuKien', nhan: 'Sản phẩm dự kiến', kieu: 'vanBan', toiDa: 2000 },
        { khoa: 'YeuCau', nhan: 'Yêu cầu', kieu: 'vanBan', toiDa: 2000 }
      ] : undefined,
      nutLap: 'Lập phiếu đề xuất',
      formLap: q.laN1 ? (xong, huy) => <FormLapDeXuat onXong={xong} onHuy={huy} /> : undefined
    }} />
  );
}

interface DongNhap {
  TenDeTai: string; CanBoHD: string; BoMon: string; MucTieu: string;
  NoiDungNC: string; SanPhamDuKien: string; YeuCau: string;
}
const dongTrong = (): DongNhap => ({ TenDeTai: '', CanBoHD: '', BoMon: '', MucTieu: '', NoiDungNC: '', SanPhamDuKien: '', YeuCau: '' });

function FormLapDeXuat({ onXong, onHuy }: { onXong: (ma: string) => void; onHuy: () => void }) {
  const dsNamHoc = useNamHoc();
  const [idNamHoc, setIdNamHoc] = useState('');
  const [idKVT, setIdKVT] = useState('');
  const [tenKVT, setTenKVT] = useState('');
  const [dong, setDong] = useState<DongNhap[]>([dongTrong()]);
  const [dangGui, setDangGui] = useState(false);
  const xacNhan = useXacNhan();
  const thucHien = useThucHien();
  const nam: Dong | undefined = dsNamHoc.find((n) => n.ID_NamHoc === idNamHoc);

  const sua = (i: number, k: keyof DongNhap, v: string) => setDong((x) => x.map((d, j) => (j === i ? { ...d, [k]: v } : d)));

  const gui = async () => {
    const dongY = await xacNhan('Gửi phiếu đề xuất',
      <p>Gửi phiếu đề xuất gồm <b>{dong.length}</b> đề tài của <b>{tenKVT}</b>, năm học <b>{idNamHoc}</b>?</p>,
      { nutDongY: 'Gửi phiếu' });
    if (!dongY) return;
    setDangGui(true);
    let ma = '';
    const ok = await thucHien(async () => {
      const kq = await api.post('/api/dexuat', { ID_KVT: idKVT, ID_NamHoc: idNamHoc, DeTai: dong });
      ma = kq.ID_PhieuDX;
      return kq;
    }, (kq) => `Đã lập ${(kq as Dong).ID_PhieuDX}: ${(kq as Dong).DeTai.join(', ')}.`);
    setDangGui(false);
    if (ok) onXong(ma);
  };

  return (
    <div className="form-doc">
      <div className="hang-loc">
        <ChonKhoa gt={idKVT} onDoi={(v, ten) => { setIdKVT(v); setTenKVT(ten); }} />
        <ChonNamHoc gt={idNamHoc} onDoi={setIdNamHoc} />
        {nam && <span className="thong-tin-phu">
          Hạn đề xuất: <b>{ngay(nam.HanDeXuat)}</b> · Định mức: <b>{nam.SoDeTaiToiDaCBHD}</b> đề tài/cán bộ hướng dẫn chính
        </span>}
      </div>
      {dong.map((d, i) => (
        <fieldset key={i} className="khoi-dong">
          <legend>Đề tài thứ {i + 1}</legend>
          <div className="luoi-form">
            <Truong nhan="Tên đề tài" batBuoc rong><input value={d.TenDeTai} maxLength={250} onChange={(e) => sua(i, 'TenDeTai', e.target.value)} /></Truong>
            <Truong nhan="Cán bộ hướng dẫn chính" batBuoc goiY="Ghi họ tên người hướng dẫn chính."><input value={d.CanBoHD} maxLength={1000} onChange={(e) => sua(i, 'CanBoHD', e.target.value)} /></Truong>
            <Truong nhan="Bộ môn"><input value={d.BoMon} maxLength={150} onChange={(e) => sua(i, 'BoMon', e.target.value)} /></Truong>
            <Truong nhan="Mục tiêu" rong><textarea rows={2} value={d.MucTieu} maxLength={2000} onChange={(e) => sua(i, 'MucTieu', e.target.value)} /></Truong>
            <Truong nhan="Nội dung nghiên cứu" rong><textarea rows={2} value={d.NoiDungNC} maxLength={4000} onChange={(e) => sua(i, 'NoiDungNC', e.target.value)} /></Truong>
            <Truong nhan="Sản phẩm dự kiến"><textarea rows={2} value={d.SanPhamDuKien} maxLength={2000} onChange={(e) => sua(i, 'SanPhamDuKien', e.target.value)} /></Truong>
            <Truong nhan="Yêu cầu"><textarea rows={2} value={d.YeuCau} maxLength={2000} onChange={(e) => sua(i, 'YeuCau', e.target.value)} /></Truong>
          </div>
          {dong.length > 1 && <button className="nut nho phu" onClick={() => setDong((x) => x.filter((_, j) => j !== i))}>Bỏ đề tài này</button>}
        </fieldset>
      ))}
      <div className="hang-nut">
        <button className="nut phu" onClick={() => setDong((x) => [...x, dongTrong()])}>+ Thêm đề tài</button>
        <span className="gian" />
        <button className="nut phu" onClick={onHuy}>Hủy</button>
        <button className="nut chinh" disabled={dangGui || !idNamHoc || !idKVT} onClick={() => void gui()}>Gửi phiếu đề xuất</button>
      </div>
    </div>
  );
}


/* =====================================================================
 * MẪU THAM KHẢO CHỈNH NHANH GIAO DIỆN (DeXuat.tsx)
 * ---------------------------------------------------------------------
 * 1) Thêm cột vào bảng chi tiết phiếu (trong cotChiTiet):
 *    { tieuDe: 'Yêu cầu', o: (d) => <div className="o-dai">{d.YeuCau}</div> },
 *    (Bớt cột: xóa 1 phần tử trong cotChiTiet hoặc cotDanhSachThem)
 *
 * 2) Bắt buộc nhập thêm 1 trường trên form lập phiếu (FormLapDeXuat):
 *    - Đổi <Truong nhan="Bộ môn"> thành <Truong nhan="Bộ môn" batBuoc>
 *    - Trong truongSua thêm batBuoc: true (và ở DeXuatController.cs đổi TuyChon -> BatBuoc)
 *
 * 3) Kiểm tra nhanh trên FE trước khi gửi (đầu hàm gui()):
 *    if (dong.some((d) => d.TenDeTai.trim().length < 10)) { ... }
 * ===================================================================== */
