import { useState, type FormEvent } from 'react';
import { api, datToken } from '../api';
import type { NguoiDung } from '../phien';

export default function DangNhap(props: { thongBao: string | null; onDangNhap: (nd: NguoiDung) => void }) {
  const [ten, setTen] = useState('');
  const [matKhau, setMatKhau] = useState('');
  const [loi, setLoi] = useState<string | null>(null);
  const [dangGui, setDangGui] = useState(false);

  const gui = async (e: FormEvent) => {
    e.preventDefault();
    setDangGui(true);
    setLoi(null);
    try {
      const r = await api.post('/api/xacthuc/dangnhap', { TenDangNhap: ten, MatKhau: matKhau });
      datToken(r.Token);
      props.onDangNhap(r.NguoiDung);
    } catch (err) {
      setLoi(err instanceof Error ? err.message : String(err));
    } finally {
      setDangGui(false);
    }
  };

  return (
    <div className="trang-dang-nhap">
      <form className="hop-dang-nhap" onSubmit={(e) => void gui(e)}>
        <h1>Quản lý đề tài NCKH</h1>
        <p className="phu-de">Đề tài nghiên cứu khoa học của học viên, sinh viên</p>
        {props.thongBao && !loi && <div className="hop-canh-bao">{props.thongBao}</div>}
        <label className="truong">
          <span>Tên đăng nhập</span>
          <input value={ten} onChange={(e) => setTen(e.target.value)} autoFocus autoComplete="username" />
        </label>
        <label className="truong">
          <span>Mật khẩu</span>
          <input type="password" value={matKhau} onChange={(e) => setMatKhau(e.target.value)} autoComplete="current-password" />
        </label>
        {loi && <div className="hop-loi">{loi}</div>}
        <button className="nut chinh day-du" disabled={dangGui || !ten || !matKhau}>
          {dangGui ? 'Đang đăng nhập…' : 'Đăng nhập'}
        </button>
        <p className="ghi-chu-nho">Tài khoản bị khóa sau 5 lần nhập sai mật khẩu liên tiếp.</p>
      </form>
    </div>
  );
}
