import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, datXuLyHetPhien, layToken, LoiApi, xoaToken } from './api';
import { NguCanhPhien, taoQuyen, type NguoiDung, type Quyen } from './phien';
import { HopThoai, Truong, useThucHien, xoaBoNhoDanhMuc } from './thanhPhan';
import DangNhap from './trang/DangNhap';
import TongQuan from './trang/TongQuan';
import DeXuat from './trang/DeXuat';
import DangKy from './trang/DangKy';
import TienDo from './trang/TienDo';
import NghiemThu from './trang/NghiemThu';
import TraCuu from './trang/TraCuu';
import HoTro from './trang/HoTro';
import BaoCao from './trang/BaoCao';
import QuanTri from './trang/QuanTri';

type MaTrang = 'tongquan' | 'dexuat' | 'dangky' | 'tiendo' | 'nghiemthu' | 'tracuu' | 'hotro' | 'baocao' | 'quantri';

interface MucMenu { ma: MaTrang; ten: string }

/** Menu theo nhóm quyền của phiên: N1 lập phiếu, N2 thẩm định, N3 quản trị. */
function menuTheoQuyen(q: Quyen): MucMenu[] {
  const ds: MucMenu[] = [{ ma: 'tongquan', ten: 'Tổng quan' }];
  if (q.laN1) ds.push(
    { ma: 'dexuat', ten: 'Đề xuất đề tài' },
    { ma: 'dangky', ten: 'Đăng ký đề tài' },
    { ma: 'tiendo', ten: 'Tiến độ' },
    { ma: 'nghiemthu', ten: 'Nghiệm thu' });
  if (q.laN2) ds.push(
    { ma: 'dexuat', ten: 'Thẩm định đề xuất' },
    { ma: 'dangky', ten: 'Thẩm định đăng ký' },
    { ma: 'tiendo', ten: 'Thẩm định tiến độ' },
    { ma: 'nghiemthu', ten: 'Thẩm định nghiệm thu' });
  ds.push({ ma: 'tracuu', ten: 'Tra cứu đề tài' });
  if (q.laN1 || q.laN2) ds.push({ ma: 'hotro', ten: 'Hỗ trợ quyết định' }, { ma: 'baocao', ten: 'Báo cáo' });
  if (q.laN3) ds.push({ ma: 'quantri', ten: 'Quản trị hệ thống' });
  return ds;
}

function trangTuHash(): MaTrang {
  return (window.location.hash.replace(/^#\/?/, '') || 'tongquan') as MaTrang;
}

export default function App() {
  const [nd, setNd] = useState<NguoiDung | null>(null);
  const [dangKiemTra, setDangKiemTra] = useState(!!layToken());
  const [thongBaoDangNhap, setThongBaoDangNhap] = useState<string | null>(null);
  const [trang, setTrang] = useState<MaTrang>(trangTuHash());
  const [moDoiMatKhau, setMoDoiMatKhau] = useState(false);
  const thucHien = useThucHien();

  // API trả 401 (hết phiên / bị thu hồi / tài khoản bị khóa) -> về trang đăng nhập kèm thông báo
  useEffect(() => {
    datXuLyHetPhien((tb) => {
      setNd(null);
      setThongBaoDangNhap(tb);
    });
  }, []);

  // Khôi phục phiên khi tải lại trang
  useEffect(() => {
    if (!layToken()) return;
    api.get('/api/xacthuc/toi')
      .then((r) => setNd(r.NguoiDung))
      .catch((e) => { if (!(e instanceof LoiApi && e.ma === 401)) setThongBaoDangNhap(e.message); })
      .finally(() => setDangKiemTra(false));
  }, []);

  useEffect(() => {
    const f = () => setTrang(trangTuHash());
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);

  const quyen = useMemo(() => (nd ? taoQuyen(nd) : null), [nd]);
  const menu = useMemo(() => (quyen ? menuTheoQuyen(quyen) : []), [quyen]);
  const trangHienTai: MaTrang = menu.some((m) => m.ma === trang) ? trang : 'tongquan';

  const dangXuat = useCallback(async () => {
    await thucHien(() => api.post('/api/xacthuc/dangxuat'));
    xoaToken();
    xoaBoNhoDanhMuc();
    setNd(null);
    setThongBaoDangNhap(null);
    window.location.hash = '';
  }, [thucHien]);

  if (dangKiemTra) return <div className="man-cho">Đang kiểm tra phiên đăng nhập…</div>;
  if (!nd || !quyen)
    return <DangNhap thongBao={thongBaoDangNhap} onDangNhap={(n) => { setNd(n); setThongBaoDangNhap(null); }} />;

  const chuyen = (ma: MaTrang) => { window.location.hash = `/${ma}`; };

  return (
    <NguCanhPhien.Provider value={quyen}>
      <div className="khung-ung-dung">
        <header className="thanh-tren">
          <div className="ten-he-thong">
            <strong>QUẢN LÝ ĐỀ TÀI NCKH</strong>
            <span>Học viên, sinh viên — Nhóm 13</span>
            <span> Nhóm 13</span>
          </div>
          <div className="nguoi-dung">
            <div className="thong-tin-nd">
              <strong>{nd.HoTen}</strong>
              <span>{nd.TenNhom}</span>
            </div>
            <button className="nut sang" onClick={() => setMoDoiMatKhau(true)}>Đổi mật khẩu</button>
            <button className="nut sang" onClick={() => void dangXuat()}>Đăng xuất</button>
          </div>
        </header>
        <div className="than-ung-dung">
          <nav className="menu-trai">
            {menu.map((m) => (
              <button key={m.ten} className={m.ma === trangHienTai ? 'dang-chon' : ''} onClick={() => chuyen(m.ma)}>{m.ten}</button>
            ))}
          </nav>
          <main className="noi-dung">
            {trangHienTai === 'tongquan' && <TongQuan />}
            {trangHienTai === 'dexuat' && <DeXuat />}
            {trangHienTai === 'dangky' && <DangKy />}
            {trangHienTai === 'tiendo' && <TienDo />}
            {trangHienTai === 'nghiemthu' && <NghiemThu />}
            {trangHienTai === 'tracuu' && <TraCuu />}
            {trangHienTai === 'hotro' && <HoTro />}
            {trangHienTai === 'baocao' && <BaoCao />}
            {trangHienTai === 'quantri' && <QuanTri />}
          </main>
        </div>
      </div>
      {moDoiMatKhau && <DoiMatKhau onDong={() => setMoDoiMatKhau(false)} />}
    </NguCanhPhien.Provider>
  );
}

function DoiMatKhau({ onDong }: { onDong: () => void }) {
  const [cu, setCu] = useState('');
  const [moi, setMoi] = useState('');
  const [nhapLai, setNhapLai] = useState('');
  const [loi, setLoi] = useState<string | null>(null);
  const thucHien = useThucHien();
  const gui = async () => {
    if (moi !== nhapLai) { setLoi('Mật khẩu nhập lại không khớp.'); return; }
    setLoi(null);
    if (await thucHien(() => api.post('/api/xacthuc/doimatkhau', { MatKhauCu: cu, MatKhauMoi: moi }))) onDong();
  };
  return (
    <HopThoai tieuDe="Đổi mật khẩu" rong="nho" onDong={onDong}
      chan={<><button className="nut phu" onClick={onDong}>Hủy</button><button className="nut chinh" onClick={() => void gui()}>Lưu mật khẩu</button></>}>
      <div className="form-doc">
        <Truong nhan="Mật khẩu hiện tại" batBuoc><input type="password" value={cu} onChange={(e) => setCu(e.target.value)} autoFocus /></Truong>
        <Truong nhan="Mật khẩu mới" batBuoc goiY="Tối thiểu 6 ký tự."><input type="password" value={moi} onChange={(e) => setMoi(e.target.value)} /></Truong>
        <Truong nhan="Nhập lại mật khẩu mới" batBuoc><input type="password" value={nhapLai} onChange={(e) => setNhapLai(e.target.value)} /></Truong>
        {loi && <div className="hop-loi">{loi}</div>}
      </div>
    </HopThoai>
  );
}
