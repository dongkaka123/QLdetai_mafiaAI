import { useState } from 'react';
import { api, thamSo, type Dong } from '../api';
import { diem, docSo, ngay } from '../dinhDang';
import { useQuyen } from '../phien';
import { Bang, ChonDonVi, ChonNamHoc, HopLoi, useNamHoc, useTai, useThucHien, useXacNhan } from '../thanhPhan';
import PhieuChung from './PhieuChung';

export default function DangKy() {
  const q = useQuyen();
  const xacNhan = useXacNhan();
  const thucHien = useThucHien();

  return (
    <PhieuChung ch={{
      loai: 'dangky',
      tieuDeTrang: q.laN2 ? 'Thẩm định và cập nhật phiếu đăng ký' : 'Phiếu đăng ký đề tài (MB02)',
      tenPhieu: 'phiếu đăng ký',
      cotMa: 'ID_PhieuDK',
      gioiThieu: q.laN1
        ? 'BP1 lập phiếu đăng ký học viên thực hiện các đề tài đã được duyệt theo hồ sơ Tiểu đoàn gửi lên.'
        : 'Thẩm định từng đề tài; sau khi có đề tài Đạt, bấm "Cập nhật đăng ký" để hệ thống sinh kế hoạch tiến độ hai đợt.',
      cotDanhSachThem: [
        { tieuDe: 'Tiểu đoàn', o: (d) => d.TenDonVi },
        { tieuDe: 'Đạt chờ cập nhật', o: (d) => (d.SoDatChuaCapNhat > 0 ? <span className="nhan cho">{d.SoDatChuaCapNhat}</span> : 0), canPhai: true }
      ],
      cotChiTiet: [
        { tieuDe: 'Mã đề tài', o: (d) => <b>{d.ID_DeTai}</b> },
        { tieuDe: 'Tên đề tài', o: (d) => <div className="o-dai">{d.TenDeTai}</div> },
        { tieuDe: 'Cán bộ hướng dẫn', o: (d) => d.CanBoHD },
        { tieuDe: 'Học viên (người đầu là chủ trì)', o: (d) => <div className="o-dai">{d.HocVien}</div> },
        { tieuDe: 'Điểm TBNH chủ trì', o: (d) => diem(d.DiemTBNH), canPhai: true },
        { tieuDe: 'Kế hoạch tiến độ', o: (d) => (d.DaCapNhatKeHoach ? <span className="nhan lam">Đã sinh</span> : d.KetLuanThamDinh === 'Dat' ? <span className="nhan cho">Chưa cập nhật</span> : '') }
      ],
      thongTinDau: (p) => [
        ['Mã phiếu', p.ID_PhieuDK], ['Ngày lập', ngay(p.NgayLap)], ['Tiểu đoàn', p.TenDonVi], ['Người lập', p.TenNguoiDung]
      ],
      hanhDongChiTiet: q.laN2
        ? (ct, taiLai) => {
            const can = ct.ChiTiet.filter((d) => d.KetLuanThamDinh === 'Dat' && !d.DaCapNhatKeHoach);
            if (can.length === 0) return null;
            return (
              <button className="nut xanh" onClick={async () => {
                const dongY = await xacNhan('Cập nhật đăng ký',
                  <div>
                    <p>Sinh kế hoạch tiến độ (đợt 1, đợt 2 theo tham số năm học) cho <b>{can.length}</b> đề tài Đạt:</p>
                    <ul className="ds-xac-nhan">{can.map((d) => <li key={d.ID_DeTai}>{d.ID_DeTai} — {d.TenDeTai}</li>)}</ul>
                    <p>Sau bước này đề tài chuyển sang trạng thái "Đang thực hiện".</p>
                  </div>, { nutDongY: 'Cập nhật đăng ký' });
                if (!dongY) return;
                if (await thucHien(() => api.post(`/api/dangky/${encodeURIComponent(ct.Phieu.ID_PhieuDK)}/capnhat`),
                  (kq) => `Đã sinh ${(kq as Dong).SoDongKeHoach} dòng kế hoạch tiến độ.`)) taiLai();
              }}>Cập nhật đăng ký ({can.length} đề tài)</button>
            );
          }
        : undefined,
      truongSua: q.laN1 ? [
        { khoa: 'HocVien', nhan: 'Học viên (người đầu là chủ trì)', batBuoc: true, toiDa: 1000, rong: true,
          goiY: 'Cách nhau bằng dấu phẩy, mỗi người dạng Mã học viên - Họ tên.' },
        { khoa: 'DiemTBNH', nhan: 'Điểm TBNH chủ trì', kieu: 'so', batBuoc: true }
      ] : undefined,
      nutLap: 'Lập phiếu đăng ký',
      formLap: q.laN1 ? (xong, huy) => <FormLapDangKy onXong={xong} onHuy={huy} /> : undefined
    }} />
  );
}

interface DongNhap { chon: boolean; HocVien: string; DiemTBNH: string }

function FormLapDangKy({ onXong, onHuy }: { onXong: (ma: string) => void; onHuy: () => void }) {
  const dsNamHoc = useNamHoc();
  const [idNamHoc, setIdNamHoc] = useState('');
  const [idDonVi, setIdDonVi] = useState('');
  const [tenDonVi, setTenDonVi] = useState('');
  const [nhap, setNhap] = useState<Record<string, DongNhap>>({});
  const [dangGui, setDangGui] = useState(false);
  const xacNhan = useXacNhan();
  const thucHien = useThucHien();
  const nam = dsNamHoc.find((n) => n.ID_NamHoc === idNamHoc);
  const ds = useTai(() => (idNamHoc ? api.get<Dong[]>(`/api/dangky/detai-co-the-dang-ky${thamSo({ idNamHoc })}`) : Promise.resolve([])), [idNamHoc]);

  const sua = (ma: string, gt: Partial<DongNhap>) =>
    setNhap((x) => ({ ...x, [ma]: { ...(x[ma] ?? { chon: false, HocVien: '', DiemTBNH: '' }), ...gt } }));
  const daChon = Object.entries(nhap).filter(([, v]) => v.chon);

  const gui = async () => {
    const dongY = await xacNhan('Gửi phiếu đăng ký',
      <p>Gửi phiếu đăng ký <b>{daChon.length}</b> đề tài của <b>{tenDonVi}</b>, năm học <b>{idNamHoc}</b>?</p>, { nutDongY: 'Gửi phiếu' });
    if (!dongY) return;
    setDangGui(true);
    let ma = '';
    const ok = await thucHien(async () => {
      const kq = await api.post('/api/dangky', {
        ID_DonVi: idDonVi,
        DeTai: daChon.map(([id, v]) => ({ ID_DeTai: id, HocVien: v.HocVien, DiemTBNH: docSo(v.DiemTBNH, `Điểm TBNH của đề tài ${id}`) ?? null }))
      });
      ma = kq.ID_PhieuDK;
      return kq;
    }, (kq) => `Đã lập ${(kq as Dong).ID_PhieuDK}.`);
    setDangGui(false);
    if (ok) onXong(ma);
  };

  return (
    <div className="form-doc">
      <div className="hang-loc">
        <ChonDonVi gt={idDonVi} onDoi={(v, ten) => { setIdDonVi(v); setTenDonVi(ten); }} />
        <ChonNamHoc gt={idNamHoc} onDoi={(v) => { setIdNamHoc(v); setNhap({}); }} />
        {nam && <span className="thong-tin-phu">
          Hạn đăng ký: <b>{ngay(nam.HanDangKy)}</b> · Tối đa <b>{nam.SoThanhVienToiDa}</b> học viên/đề tài ·
          Điểm TBNH chủ trì tối thiểu <b>{diem(nam.DiemToiThieu)}</b>
        </span>}
      </div>
      <p className="ghi-chu-nho">Danh sách học viên ghi cách nhau bằng dấu phẩy, mỗi người dạng <b>Mã học viên - Họ tên</b>; người đầu tiên là chủ trì.</p>
      <HopLoi loi={ds.loi} />
      <Bang dong={ds.duLieu} khoa={(d) => d.ID_DeTai} rong="Không có đề tài đã duyệt nào đang chờ đăng ký."
        cot={[
          { tieuDe: 'Chọn', rong: '50px', o: (d) => <input type="checkbox" checked={!!nhap[d.ID_DeTai]?.chon} onChange={(e) => sua(d.ID_DeTai, { chon: e.target.checked })} /> },
          { tieuDe: 'Mã đề tài', o: (d) => <b>{d.ID_DeTai}</b> },
          { tieuDe: 'Tên đề tài', o: (d) => <div className="o-dai">{d.TenDeTai}</div> },
          { tieuDe: 'Khoa đề xuất', o: (d) => d.TenKVT },
          { tieuDe: 'Cán bộ hướng dẫn', o: (d) => d.CanBoHD },
          { tieuDe: 'Học viên', rong: '30%', o: (d) => <input className="o-rong" disabled={!nhap[d.ID_DeTai]?.chon} placeholder="HV260201 - Họ tên, HV260202 - Họ tên"
              value={nhap[d.ID_DeTai]?.HocVien ?? ''} maxLength={1000} onChange={(e) => sua(d.ID_DeTai, { HocVien: e.target.value })} /> },
          { tieuDe: 'Điểm TBNH chủ trì', o: (d) => <input className="o-so" disabled={!nhap[d.ID_DeTai]?.chon} placeholder="7,50"
              value={nhap[d.ID_DeTai]?.DiemTBNH ?? ''} onChange={(e) => sua(d.ID_DeTai, { DiemTBNH: e.target.value })} /> }
        ]} />
      <div className="hang-nut">
        <span className="gian" />
        <button className="nut phu" onClick={onHuy}>Hủy</button>
        <button className="nut chinh" disabled={dangGui || daChon.length === 0 || !idDonVi} onClick={() => void gui()}>Gửi phiếu đăng ký ({daChon.length})</button>
      </div>
    </div>
  );
}


/* =====================================================================
 * MẪU THAM KHẢO CHỈNH NHANH GIAO DIỆN (DangKy.tsx)
 * ---------------------------------------------------------------------
 * 1) Thêm / bớt cột bảng chi tiết (trong cotChiTiet) hoặc danh sách (cotDanhSachThem):
 *    { tieuDe: 'Nhận xét', o: (d) => d.NhanXetThamDinh },
 *
 * 2) Thêm nhãn tổng số đề tài có thể đăng ký trên FormLapDangKy:
 *    <span className="thong-tin-phu">Có <b>{ds.duLieu?.length ?? 0}</b> đề tài chờ đăng ký</span>
 *
 * 3) Validate nhanh điểm / học viên ở FE (đầu hàm gui(), API vẫn kiểm tra chính ở DangKyController.cs):
 *    if (daChon.some(([, v]) => !v.HocVien.trim())) { ... }
 * ===================================================================== */
