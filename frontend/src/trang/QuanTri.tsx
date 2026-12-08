import { useState } from 'react';
import { api, layTatCaTrang, thamSo, type Dong, type TrangDuLieu } from '../api';
import { diem, docSo, ngay, ngayGio, so, TEN_CHUC_NANG } from '../dinhDang';
import { useQuyen } from '../phien';
import {
  Bang, HopLoi, HopThoai, OChucNang, PhanTrang, Tab, The, Truong, usePhanTrang, useTai, useThucHien, useXacNhan, xoaBoNhoDanhMuc
} from '../thanhPhan';

type MaTab = 'taikhoan' | 'nhom' | 'phien' | 'danhmuc' | 'namhoc' | 'nhatky' | 'cauhinh';

export default function QuanTri() {
  const [tab, setTab] = useState<MaTab>('taikhoan');
  return (
    <div className="trang">
      <h1>Quản trị hệ thống</h1>
      <Tab gt={tab} onDoi={setTab} ds={[
        { khoa: 'taikhoan', ten: 'Tài khoản' }, { khoa: 'nhom', ten: 'Nhóm quyền' }, { khoa: 'phien', ten: 'Phiên đăng nhập' },
        { khoa: 'danhmuc', ten: 'Danh mục Khoa / Đơn vị' }, { khoa: 'namhoc', ten: 'Năm học' },
        { khoa: 'nhatky', ten: 'Nhật ký' }, { khoa: 'cauhinh', ten: 'Cấu hình & Sao lưu' }
      ]} />
      {tab === 'taikhoan' && <TabTaiKhoan />}
      {tab === 'nhom' && <TabNhom />}
      {tab === 'phien' && <TabPhien />}
      {tab === 'danhmuc' && <TabDanhMuc />}
      {tab === 'namhoc' && <TabNamHoc />}
      {tab === 'nhatky' && <TabNhatKy />}
      {tab === 'cauhinh' && <TabCauHinh />}
    </div>
  );
}

// =====================================================================
// Tài khoản
// =====================================================================
function useDanhMucQuanTri() {
  const nhom = useTai(() => api.get<Dong[]>('/api/quantri/nhom'), []);
  return { nhom: nhom.duLieu ?? [] };
}

function TabTaiKhoan() {
  const q = useQuyen();
  const [tuKhoaNhap, setTuKhoaNhap] = useState('');
  const [tuKhoa, setTuKhoa] = useState('');
  const [idNhom, setIdNhom] = useState('');
  const [biKhoa, setBiKhoa] = useState('');
  // Đổi từ khóa, nhóm hoặc trạng thái khóa thì về trang 1
  const pt = usePhanTrang([tuKhoa, idNhom, biKhoa].join('|'));
  const ds = useTai(() => api.get<TrangDuLieu>(`/api/quantri/taikhoan${thamSo({ tuKhoa, idNhom, biKhoa, trang: pt.trang, kichThuoc: pt.kichThuoc })}`),
    [tuKhoa, idNhom, biKhoa, pt.trang, pt.kichThuoc]);
  const dm = useDanhMucQuanTri();
  const xacNhan = useXacNhan();
  const thucHien = useThucHien();
  const [hop, setHop] = useState<{ loai: 'tao' | 'sua' | 'nhom' | 'matkhau'; tk?: Dong } | null>(null);
  const xong = () => { setHop(null); void ds.taiLai(); };

  const khoa = async (tk: Dong) => {
    const dongY = await xacNhan('Khóa tài khoản',
      <div>
        <p>Khóa tài khoản <b>{tk.TenDangNhap}</b> ({tk.HoTen})?</p>
        {tk.SoPhienConHieuLuc > 0 && <p className="canh-bao-chu">Tài khoản đang có {tk.SoPhienConHieuLuc} phiên còn hiệu lực — các phiên này sẽ bị thu hồi, yêu cầu kế tiếp bị từ chối.</p>}
      </div>, { nutDongY: 'Khóa tài khoản', nguyHiem: true });
    if (dongY && await thucHien(() => api.post(`/api/quantri/taikhoan/${tk.ID_NguoiDung}/khoa`),
      (kq) => `Đã khóa tài khoản ${tk.TenDangNhap}; thu hồi ${(kq as Dong).SoPhienBiThuHoi ?? 0} phiên.`)) void ds.taiLai();
  };
  const moKhoa = async (tk: Dong) => {
    const dongY = await xacNhan('Mở khóa tài khoản', <p>Mở khóa tài khoản <b>{tk.TenDangNhap}</b> và đặt lại số lần nhập sai?</p>, { nutDongY: 'Mở khóa' });
    if (dongY && await thucHien(() => api.post(`/api/quantri/taikhoan/${tk.ID_NguoiDung}/mokhoa`))) void ds.taiLai();
  };

  return (
    <The tieuDe="Tài khoản người dùng" phai={<>
      <button className="nut phu" onClick={() => void ds.taiLai()}>Tải lại</button>
      <button className="nut chinh" onClick={() => setHop({ loai: 'tao' })}>+ Tạo tài khoản</button>
    </>}>
      <form className="hang-loc" onSubmit={(e) => { e.preventDefault(); setTuKhoa(tuKhoaNhap.trim()); pt.datTrang(1); }}>
        <label className="truong ngang"><span>Từ khóa</span>
          <input value={tuKhoaNhap} placeholder="Mã, tên đăng nhập, họ tên…" onChange={(e) => setTuKhoaNhap(e.target.value)} />
        </label>
        <label className="truong ngang"><span>Nhóm</span>
          <select value={idNhom} onChange={(e) => setIdNhom(e.target.value)}>
            <option value="">Tất cả</option>
            {dm.nhom.map((n) => <option key={n.ID_Nhom} value={n.ID_Nhom}>{n.ID_Nhom} — {n.TenNhom}</option>)}
          </select>
        </label>
        <label className="truong ngang"><span>Tình trạng</span>
          <select value={biKhoa} onChange={(e) => setBiKhoa(e.target.value)}>
            <option value="">Tất cả</option>
            <option value="false">Hoạt động</option>
            <option value="true">Bị khóa</option>
          </select>
        </label>
        <button className="nut chinh" type="submit">Tìm</button>
      </form>
      <HopLoi loi={ds.loi} />
      <Bang rong="Không có tài khoản phù hợp." dong={ds.loi ? [] : ds.duLieu?.danhSach} khoa={(d) => d.ID_NguoiDung}
        cot={[
          { tieuDe: 'Mã', o: (d) => d.ID_NguoiDung },
          { tieuDe: 'Tên đăng nhập', o: (d) => <b>{d.TenDangNhap}</b> },
          { tieuDe: 'Họ tên', o: (d) => d.HoTen },
          { tieuDe: 'Chức vụ', o: (d) => d.ChucVu },
          { tieuDe: 'Nhóm', o: (d) => d.ID_Nhom && <span title={d.TenNhom}>{d.ID_Nhom}</span> },
          { tieuDe: 'Phiên còn hiệu lực', o: (d) => d.SoPhienConHieuLuc, canPhai: true },
          { tieuDe: 'Sai mật khẩu', o: (d) => d.LanSaiDangNhap, canPhai: true },
          { tieuDe: 'Tình trạng', o: (d) => (d.BiKhoa ? <span className="nhan do">Bị khóa</span> : <span className="nhan xanh">Hoạt động</span>) },
          {
            tieuDe: 'Thao tác', o: (d) => {
              const laToi = d.ID_NguoiDung === q.nd.ID_NguoiDung;
              return (
                <div className="nhom-nut">
                  <button className="nut nho phu" onClick={() => setHop({ loai: 'sua', tk: d })}>Sửa</button>
                  {!laToi && <button className="nut nho phu" onClick={() => setHop({ loai: 'nhom', tk: d })}>Đổi nhóm</button>}
                  <button className="nut nho phu" onClick={() => setHop({ loai: 'matkhau', tk: d })}>Đặt lại mật khẩu</button>
                  {!laToi && (d.BiKhoa
                    ? <button className="nut nho xanh" onClick={() => void moKhoa(d)}>Mở khóa</button>
                    : <button className="nut nho nguy-hiem" onClick={() => void khoa(d)}>Khóa</button>)}
                  {laToi && <span className="ghi-chu-nho">(tài khoản đang đăng nhập)</span>}
                </div>
              );
            }
          }
        ]} />
      <PhanTrang duLieu={ds.loi ? null : ds.duLieu} pt={pt} />
      {hop?.loai === 'tao' && <HopTaoTaiKhoan dm={dm} onDong={() => setHop(null)} onXong={xong} />}
      {hop?.loai === 'sua' && hop.tk && <HopSuaTaiKhoan tk={hop.tk} onDong={() => setHop(null)} onXong={xong} />}
      {hop?.loai === 'nhom' && hop.tk && <HopDoiNhom tk={hop.tk} dm={dm} onDong={() => setHop(null)} onXong={xong} />}
      {hop?.loai === 'matkhau' && hop.tk && <HopDatLaiMatKhau tk={hop.tk} onDong={() => setHop(null)} onXong={xong} />}
    </The>
  );
}

function ChanHop({ onDong, onLuu, nut = 'Lưu' }: { onDong: () => void; onLuu: () => void; nut?: string }) {
  return <><button className="nut phu" onClick={onDong}>Hủy</button><button className="nut chinh" onClick={onLuu}>{nut}</button></>;
}

function HopTaoTaiKhoan({ dm, onDong, onXong }: { dm: ReturnType<typeof useDanhMucQuanTri>; onDong: () => void; onXong: () => void }) {
  const [f, setF] = useState({ TenDangNhap: '', MatKhau: '', HoTen: '', SDT: '', ChucVu: '', ID_Nhom: 'N1' });
  const thucHien = useThucHien();
  const dat = (gt: Partial<typeof f>) => setF((x) => ({ ...x, ...gt }));
  const luu = async () => {
    if (await thucHien(() => api.post('/api/quantri/taikhoan', f), (kq) => `Đã tạo tài khoản ${(kq as Dong).ID_NguoiDung ?? ''}.`)) onXong();
  };
  return (
    <HopThoai tieuDe="Tạo tài khoản" onDong={onDong} chan={<ChanHop onDong={onDong} onLuu={() => void luu()} nut="Tạo tài khoản" />}>
      <div className="luoi-form">
        <Truong nhan="Tên đăng nhập" batBuoc><input value={f.TenDangNhap} maxLength={50} onChange={(e) => dat({ TenDangNhap: e.target.value })} /></Truong>
        <Truong nhan="Mật khẩu ban đầu" batBuoc goiY="Tối thiểu 6 ký tự."><input type="password" value={f.MatKhau} onChange={(e) => dat({ MatKhau: e.target.value })} /></Truong>
        <Truong nhan="Họ tên" batBuoc><input value={f.HoTen} maxLength={100} onChange={(e) => dat({ HoTen: e.target.value })} /></Truong>
        <Truong nhan="Số điện thoại"><input value={f.SDT} maxLength={15} onChange={(e) => dat({ SDT: e.target.value })} /></Truong>
        <Truong nhan="Chức vụ"><input value={f.ChucVu} maxLength={100} onChange={(e) => dat({ ChucVu: e.target.value })} /></Truong>
        <Truong nhan="Nhóm quyền" batBuoc>
          <select value={f.ID_Nhom} onChange={(e) => dat({ ID_Nhom: e.target.value })}>
            {dm.nhom.map((n) => <option key={n.ID_Nhom} value={n.ID_Nhom}>{n.ID_Nhom} — {n.TenNhom}</option>)}
          </select>
        </Truong>
      </div>
    </HopThoai>
  );
}

function HopSuaTaiKhoan({ tk, onDong, onXong }: { tk: Dong; onDong: () => void; onXong: () => void }) {
  const [f, setF] = useState({ HoTen: tk.HoTen ?? '', SDT: tk.SDT ?? '', ChucVu: tk.ChucVu ?? '' });
  const thucHien = useThucHien();
  const dat = (gt: Partial<typeof f>) => setF((x) => ({ ...x, ...gt }));
  const luu = async () => {
    if (await thucHien(() => api.put(`/api/quantri/taikhoan/${tk.ID_NguoiDung}`, f))) onXong();
  };
  return (
    <HopThoai tieuDe={`Sửa tài khoản ${tk.TenDangNhap}`} onDong={onDong} chan={<ChanHop onDong={onDong} onLuu={() => void luu()} />}>
      <div className="luoi-form">
        <Truong nhan="Họ tên" batBuoc><input value={f.HoTen} maxLength={100} onChange={(e) => dat({ HoTen: e.target.value })} /></Truong>
        <Truong nhan="Số điện thoại"><input value={f.SDT} maxLength={15} onChange={(e) => dat({ SDT: e.target.value })} /></Truong>
        <Truong nhan="Chức vụ"><input value={f.ChucVu} maxLength={100} onChange={(e) => dat({ ChucVu: e.target.value })} /></Truong>
      </div>
    </HopThoai>
  );
}

function HopDoiNhom({ tk, dm, onDong, onXong }: { tk: Dong; dm: ReturnType<typeof useDanhMucQuanTri>; onDong: () => void; onXong: () => void }) {
  const [f, setF] = useState({ ID_Nhom: tk.ID_Nhom ?? 'N1' });
  const xacNhan = useXacNhan();
  const thucHien = useThucHien();
  const luu = async () => {
    const dongY = await xacNhan('Đổi nhóm quyền',
      <p>Chuyển tài khoản <b>{tk.TenDangNhap}</b> từ nhóm <b>{tk.ID_Nhom}</b> sang nhóm <b>{f.ID_Nhom}</b>? Quyền mới áp dụng ngay từ yêu cầu kế tiếp của tài khoản này.</p>,
      { nutDongY: 'Đổi nhóm' });
    if (!dongY) return;
    if (await thucHien(() => api.put(`/api/quantri/taikhoan/${tk.ID_NguoiDung}/nhom`, { ID_Nhom: f.ID_Nhom }))) onXong();
  };
  return (
    <HopThoai tieuDe={`Đổi nhóm quyền — ${tk.TenDangNhap}`} onDong={onDong} chan={<ChanHop onDong={onDong} onLuu={() => void luu()} nut="Đổi nhóm" />}>
      <div className="luoi-form">
        <Truong nhan="Nhóm quyền" batBuoc>
          <select value={f.ID_Nhom} onChange={(e) => setF({ ID_Nhom: e.target.value })}>
            {dm.nhom.map((n) => <option key={n.ID_Nhom} value={n.ID_Nhom}>{n.ID_Nhom} — {n.TenNhom}</option>)}
          </select>
        </Truong>
      </div>
    </HopThoai>
  );
}

function HopDatLaiMatKhau({ tk, onDong, onXong }: { tk: Dong; onDong: () => void; onXong: () => void }) {
  const [mk, setMk] = useState('');
  const xacNhan = useXacNhan();
  const thucHien = useThucHien();
  const luu = async () => {
    const dongY = await xacNhan('Đặt lại mật khẩu', <p>Đặt lại mật khẩu cho <b>{tk.TenDangNhap}</b>?</p>, { nutDongY: 'Đặt lại' });
    if (dongY && await thucHien(() => api.post(`/api/quantri/taikhoan/${tk.ID_NguoiDung}/datlaimatkhau`, { MatKhauMoi: mk }))) onXong();
  };
  return (
    <HopThoai tieuDe={`Đặt lại mật khẩu — ${tk.TenDangNhap}`} rong="nho" onDong={onDong} chan={<ChanHop onDong={onDong} onLuu={() => void luu()} nut="Đặt lại" />}>
      <div className="form-doc">
        <Truong nhan="Mật khẩu mới" batBuoc goiY="Tối thiểu 6 ký tự."><input type="password" value={mk} autoFocus onChange={(e) => setMk(e.target.value)} /></Truong>
      </div>
    </HopThoai>
  );
}

// =====================================================================
// Nhóm quyền
// =====================================================================
function TabNhom() {
  const ds = useTai(() => api.get<Dong[]>('/api/quantri/nhom'), []);
  return (
    <The tieuDe="Nhóm quyền">
      <p className="mo-ta">Ba nhóm quyền cố định theo ma trận quyền. Cấp hoặc đổi nhóm cho từng người ở tab Tài khoản.</p>
      <HopLoi loi={ds.loi} />
      <Bang dong={ds.loi ? [] : ds.duLieu} khoa={(d) => d.ID_Nhom}
        cot={[
          { tieuDe: 'Mã nhóm', o: (d) => <b>{d.ID_Nhom}</b> },
          { tieuDe: 'Tên nhóm', o: (d) => d.TenNhom },
          { tieuDe: 'Mô tả', o: (d) => <div className="o-dai">{d.MoTa}</div> },
          { tieuDe: 'Số tài khoản', o: (d) => d.SoTaiKhoan, canPhai: true }
        ]} />
    </The>
  );
}

// =====================================================================
// Phiên đăng nhập
// =====================================================================
function TabPhien() {
  const [conHieuLuc, setConHieuLuc] = useState('true');
  const pt = usePhanTrang(conHieuLuc); // đổi bộ lọc thì về trang 1
  const ds = useTai(() => api.get<TrangDuLieu>(`/api/quantri/phien${thamSo({ conHieuLuc, trang: pt.trang, kichThuoc: pt.kichThuoc })}`),
    [conHieuLuc, pt.trang, pt.kichThuoc]);
  const xacNhan = useXacNhan();
  const thucHien = useThucHien();
  const thuHoi = async (p: Dong) => {
    const dongY = await xacNhan('Thu hồi phiên', <p>Thu hồi phiên đăng nhập của <b>{p.TenDangNhap}</b> (bắt đầu {ngayGio(p.BatDau)})? Người dùng sẽ phải đăng nhập lại.</p>,
      { nutDongY: 'Thu hồi', nguyHiem: true });
    if (dongY && await thucHien(() => api.post(`/api/quantri/phien/${p.ID_Phien}/thuhoi`))) void ds.taiLai();
  };
  return (
    <The tieuDe="Phiên đăng nhập" phai={<>
      <label className="truong ngang"><span>Lọc</span>
        <select value={conHieuLuc} onChange={(e) => setConHieuLuc(e.target.value)}>
          <option value="true">Còn hiệu lực</option><option value="false">Đã hết hạn / thu hồi</option><option value="">Tất cả</option>
        </select>
      </label>
      <button className="nut phu" onClick={() => void ds.taiLai()}>Tải lại</button>
    </>}>
      <HopLoi loi={ds.loi} />
      <Bang dong={ds.loi ? [] : ds.duLieu?.danhSach} khoa={(d) => d.ID_Phien} rong="Không có phiên nào."
        cot={[
          { tieuDe: 'Tên đăng nhập', o: (d) => <b>{d.TenDangNhap}</b> },
          { tieuDe: 'Họ tên', o: (d) => d.HoTen },
          { tieuDe: 'Bắt đầu', o: (d) => ngayGio(d.BatDau) },
          { tieuDe: 'Hết hạn', o: (d) => ngayGio(d.HetHan) },
          { tieuDe: 'Tình trạng', o: (d) => <span className={`nhan ${d.TinhTrang === 'Còn hiệu lực' ? 'xanh' : 'xam'}`}>{d.TinhTrang}</span> },
          { tieuDe: 'Thao tác', o: (d) => (d.TinhTrang === 'Còn hiệu lực' ? <button className="nut nho nguy-hiem" onClick={() => void thuHoi(d)}>Thu hồi</button> : null) }
        ]} />
      <PhanTrang duLieu={ds.loi ? null : ds.duLieu} pt={pt} />
    </The>
  );
}

// =====================================================================
// Danh mục Khoa / Đơn vị
// =====================================================================
function TabDanhMuc() {
  return (
    <>
      <BangDanhMuc loai="khoa" tieuDe="Khoa, viện, trung tâm" cotMa="ID_KVT" cotTen="TenKVT" cotThuTruong="ThuTruongKVT" />
      <BangDanhMuc loai="donvi" tieuDe="Đơn vị quản lý học viên" cotMa="ID_DonVi" cotTen="TenDonVi" cotThuTruong="ThuTruongDV" />
    </>
  );
}

function BangDanhMuc({ loai, tieuDe, cotMa, cotTen, cotThuTruong }: { loai: 'khoa' | 'donvi'; tieuDe: string; cotMa: string; cotTen: string; cotThuTruong: string }) {
  const [tuKhoaNhap, setTuKhoaNhap] = useState('');
  const [tuKhoa, setTuKhoa] = useState('');
  const ds = useTai(() => api.get<Dong[]>(`/api/quantri/${loai}${thamSo({ tuKhoa })}`), [loai, tuKhoa]);
  const xacNhan = useXacNhan();
  const thucHien = useThucHien();
  const [sua, setSua] = useState<{ moi: boolean; gt: Dong } | null>(null);
  const xong = () => { setSua(null); xoaBoNhoDanhMuc(); void ds.taiLai(); };

  const luu = async () => {
    if (!sua) return;
    const than = { [cotMa]: sua.gt[cotMa], [cotTen]: sua.gt[cotTen], [cotThuTruong]: sua.gt[cotThuTruong] || null };
    if (await thucHien(() => (sua.moi ? api.post(`/api/quantri/${loai}`, than) : api.put(`/api/quantri/${loai}/${encodeURIComponent(sua.gt[cotMa])}`, than)))) xong();
  };
  const xoa = async (d: Dong) => {
    const dongY = await xacNhan(`Xóa ${tieuDe.toLowerCase()}`, <p>Xóa <b>{d[cotMa]} — {d[cotTen]}</b>? Không xóa được nếu đã có tài khoản hoặc phiếu tham chiếu.</p>,
      { nutDongY: 'Xóa', nguyHiem: true });
    if (dongY && await thucHien(() => api.xoa(`/api/quantri/${loai}/${encodeURIComponent(d[cotMa])}`))) void ds.taiLai();
  };

  return (
    <The tieuDe={tieuDe} phai={<button className="nut chinh" onClick={() => setSua({ moi: true, gt: {} })}>+ Thêm</button>}>
      <form className="hang-loc" onSubmit={(e) => { e.preventDefault(); setTuKhoa(tuKhoaNhap.trim()); }}>
        <label className="truong ngang"><span>Từ khóa</span>
          <input value={tuKhoaNhap} placeholder="Mã, tên, thủ trưởng…" onChange={(e) => setTuKhoaNhap(e.target.value)} />
        </label>
        <button className="nut chinh" type="submit">Tìm</button>
      </form>
      <HopLoi loi={ds.loi} />
      <Bang rong="Không có dòng phù hợp." dong={ds.loi ? [] : ds.duLieu} khoa={(d) => d[cotMa]}
        cot={[
          { tieuDe: 'Mã', o: (d) => <b>{d[cotMa]}</b> },
          { tieuDe: 'Tên', o: (d) => d[cotTen] },
          { tieuDe: 'Thủ trưởng', o: (d) => d[cotThuTruong] },
          {
            tieuDe: 'Thao tác', o: (d) => (
              <div className="nhom-nut">
                <button className="nut nho phu" onClick={() => setSua({ moi: false, gt: { ...d } })}>Sửa</button>
                <button className="nut nho nguy-hiem" onClick={() => void xoa(d)}>Xóa</button>
              </div>
            )
          }
        ]} />
      {sua && (
        <HopThoai tieuDe={`${sua.moi ? 'Thêm' : 'Sửa'} — ${tieuDe}`} rong="nho" onDong={() => setSua(null)}
          chan={<ChanHop onDong={() => setSua(null)} onLuu={() => void luu()} />}>
          <div className="form-doc">
            <Truong nhan="Mã" batBuoc><input value={sua.gt[cotMa] ?? ''} disabled={!sua.moi} maxLength={20}
              onChange={(e) => setSua({ ...sua, gt: { ...sua.gt, [cotMa]: e.target.value } })} /></Truong>
            <Truong nhan="Tên" batBuoc><input value={sua.gt[cotTen] ?? ''} maxLength={150}
              onChange={(e) => setSua({ ...sua, gt: { ...sua.gt, [cotTen]: e.target.value } })} /></Truong>
            <Truong nhan="Thủ trưởng"><input value={sua.gt[cotThuTruong] ?? ''} maxLength={100}
              onChange={(e) => setSua({ ...sua, gt: { ...sua.gt, [cotThuTruong]: e.target.value } })} /></Truong>
          </div>
        </HopThoai>
      )}
    </The>
  );
}

// =====================================================================
// Năm học (tham số điều hành) — đúng một năm DangMo = 1
// =====================================================================
const TRUONG_NGAY_NAM_HOC: [string, string][] = [
  ['NgayBatDau', 'Ngày bắt đầu'], ['NgayKetThuc', 'Ngày kết thúc'], ['HanDeXuat', 'Hạn đề xuất (R1)'], ['HanDangKy', 'Hạn đăng ký (R1)'],
  ['HanTienDoDot1', 'Hạn tiến độ đợt 1'], ['HanTienDoDot2', 'Hạn tiến độ đợt 2'], ['HanNghiemThu', 'Hạn nghiệm thu']
];
const TRUONG_SO_NAM_HOC: [string, string][] = [
  ['SoDeTaiToiDaCBHD', 'Định mức đề tài/cán bộ hướng dẫn (R2)'], ['SoThanhVienToiDa', 'Số thành viên tối đa (R3)'],
  ['DiemToiThieu', 'Điểm TBNH tối thiểu (R4)'], ['KeHoachDot1', 'Kế hoạch tiến độ đợt 1 (%)'], ['KeHoachDot2', 'Kế hoạch tiến độ đợt 2 (%)']
];
/** Ngày từ API ("2026-12-31T00:00:00") → giá trị ô date ("2026-12-31"). */
const ngayO = (v: unknown) => (typeof v === 'string' ? v.slice(0, 10) : '');

function TabNamHoc() {
  const ds = useTai(() => api.get<Dong[]>('/api/quantri/namhoc'), []);
  const xacNhan = useXacNhan();
  const thucHien = useThucHien();
  const [sua, setSua] = useState<{ moi: boolean; gt: Record<string, string>; DangMo: boolean } | null>(null);
  const xong = () => { setSua(null); xoaBoNhoDanhMuc(); void ds.taiLai(); };

  const moHop = (d?: Dong) => setSua(d
    ? {
        moi: false, DangMo: !!d.DangMo,
        gt: {
          ID_NamHoc: d.ID_NamHoc,
          ...Object.fromEntries(TRUONG_NGAY_NAM_HOC.map(([k]) => [k, ngayO(d[k])])),
          ...Object.fromEntries(TRUONG_SO_NAM_HOC.map(([k]) => [k, so(d[k])]))
        }
      }
    : { moi: true, DangMo: false, gt: {} });

  const thanGui = (gt: Record<string, string>, dangMo: boolean | null) => ({
    ID_NamHoc: gt.ID_NamHoc?.trim(),
    ...Object.fromEntries(TRUONG_NGAY_NAM_HOC.map(([k]) => [k, gt[k] || null])),
    ...Object.fromEntries(TRUONG_SO_NAM_HOC.map(([k, nhan]) => [k, docSo(gt[k] ?? '', nhan) ?? null])),
    DangMo: dangMo
  });

  const luu = async () => {
    if (!sua) return;
    // Khi sửa: chỉ gửi DangMo = true nếu chuyển năm này thành năm đang mở; bỏ trống = giữ nguyên
    const dangMo = sua.moi ? sua.DangMo : (sua.DangMo ? true : null);
    if (await thucHien(() => (sua.moi
      ? api.post('/api/quantri/namhoc', thanGui(sua.gt, dangMo))
      : api.put(`/api/quantri/namhoc/${encodeURIComponent(sua.gt.ID_NamHoc)}`, thanGui(sua.gt, dangMo))))) xong();
  };
  const moNam = async (d: Dong) => {
    const dongY = await xacNhan('Đặt năm học đang mở',
      <p>Đặt <b>{d.ID_NamHoc}</b> làm năm học đang mở? Năm học đang mở hiện tại sẽ chuyển về không mở.</p>, { nutDongY: 'Đặt làm năm đang mở' });
    if (!dongY) return;
    const gt = {
      ID_NamHoc: d.ID_NamHoc,
      ...Object.fromEntries(TRUONG_NGAY_NAM_HOC.map(([k]) => [k, ngayO(d[k])])),
      ...Object.fromEntries(TRUONG_SO_NAM_HOC.map(([k]) => [k, so(d[k])]))
    };
    if (await thucHien(() => api.put(`/api/quantri/namhoc/${encodeURIComponent(d.ID_NamHoc)}`, thanGui(gt, true)))) xong();
  };
  const xoa = async (d: Dong) => {
    const dongY = await xacNhan('Xóa năm học', <p>Xóa năm học <b>{d.ID_NamHoc}</b>? Chỉ xóa được năm chưa có đề tài và đang không mở.</p>,
      { nutDongY: 'Xóa', nguyHiem: true });
    if (dongY && await thucHien(() => api.xoa(`/api/quantri/namhoc/${encodeURIComponent(d.ID_NamHoc)}`))) xong();
  };

  return (
    <The tieuDe="Năm học và tham số điều hành" phai={<>
      <button className="nut phu" onClick={() => void ds.taiLai()}>Tải lại</button>
      <button className="nut chinh" onClick={() => moHop()}>+ Thêm năm học</button>
    </>}>
      <p className="ghi-chu-nho">Luôn có đúng một năm học đang mở. "Đang mở" chỉ là cờ hiển thị, không thay đổi quy tắc lập phiếu.</p>
      <HopLoi loi={ds.loi} />
      <Bang dong={ds.loi ? [] : ds.duLieu} khoa={(d) => d.ID_NamHoc} rong="Chưa có năm học."
        cot={[
          { tieuDe: 'Năm học', o: (d) => <b>{d.ID_NamHoc}</b> },
          { tieuDe: 'Thời gian', o: (d) => `${ngay(d.NgayBatDau)} – ${ngay(d.NgayKetThuc)}` },
          { tieuDe: 'Hạn đề xuất', o: (d) => ngay(d.HanDeXuat) },
          { tieuDe: 'Hạn đăng ký', o: (d) => ngay(d.HanDangKy) },
          { tieuDe: 'R2', o: (d) => d.SoDeTaiToiDaCBHD, canPhai: true },
          { tieuDe: 'R3', o: (d) => d.SoThanhVienToiDa, canPhai: true },
          { tieuDe: 'R4', o: (d) => diem(d.DiemToiThieu), canPhai: true },
          { tieuDe: 'Kế hoạch đợt 1/2', o: (d) => `${so(d.KeHoachDot1)}% / ${so(d.KeHoachDot2)}%` },
          { tieuDe: 'Hạn tiến độ 1/2', o: (d) => `${ngay(d.HanTienDoDot1)} / ${ngay(d.HanTienDoDot2)}` },
          { tieuDe: 'Hạn nghiệm thu', o: (d) => ngay(d.HanNghiemThu) },
          { tieuDe: 'Số đề tài', o: (d) => d.SoDeTai, canPhai: true },
          { tieuDe: 'Tình trạng', o: (d) => (d.DangMo ? <span className="nhan xanh">Đang mở</span> : <span className="nhan xam">Không mở</span>) },
          {
            tieuDe: 'Thao tác', o: (d) => (
              <div className="nhom-nut">
                <button className="nut nho phu" onClick={() => moHop(d)}>Sửa</button>
                {!d.DangMo && <button className="nut nho xanh" onClick={() => void moNam(d)}>Đặt làm năm đang mở</button>}
                {!d.DangMo && d.SoDeTai === 0 && <button className="nut nho nguy-hiem" onClick={() => void xoa(d)}>Xóa</button>}
              </div>
            )
          }
        ]} />
      {sua && (
        <HopThoai tieuDe={sua.moi ? 'Thêm năm học' : `Sửa năm học ${sua.gt.ID_NamHoc}`} rong="vua" onDong={() => setSua(null)}
          chan={<ChanHop onDong={() => setSua(null)} onLuu={() => void luu()} />}>
          <div className="form-doc">
            <div className="luoi-form">
              <Truong nhan="Mã năm học" batBuoc goiY="Dạng YYYY-YYYY, ví dụ 2027-2028.">
                <input value={sua.gt.ID_NamHoc ?? ''} disabled={!sua.moi} maxLength={9}
                  onChange={(e) => setSua({ ...sua, gt: { ...sua.gt, ID_NamHoc: e.target.value } })} />
              </Truong>
              {TRUONG_NGAY_NAM_HOC.map(([k, nhan]) => (
                <Truong key={k} nhan={nhan} batBuoc>
                  <input type="date" value={sua.gt[k] ?? ''} onChange={(e) => setSua({ ...sua, gt: { ...sua.gt, [k]: e.target.value } })} />
                </Truong>
              ))}
              {TRUONG_SO_NAM_HOC.map(([k, nhan]) => (
                <Truong key={k} nhan={nhan} batBuoc>
                  <input className="o-so" value={sua.gt[k] ?? ''} onChange={(e) => setSua({ ...sua, gt: { ...sua.gt, [k]: e.target.value } })} />
                </Truong>
              ))}
            </div>
            {sua.moi || !sua.DangMo
              ? <label className="truong ngang"><input type="checkbox" checked={sua.DangMo} onChange={(e) => setSua({ ...sua, DangMo: e.target.checked })} />
                  <span>Đặt làm năm học đang mở (năm đang mở hiện tại sẽ chuyển về không mở)</span></label>
              : <p className="ghi-chu-nho">Năm học này đang mở. Muốn đổi, hãy đặt năm học khác làm năm đang mở.</p>}
          </div>
        </HopThoai>
      )}
    </The>
  );
}

// =====================================================================
// Nhật ký
// =====================================================================
function TabNhatKy() {
  const [loc, setLoc] = useState({ tuNgay: '', denNgay: '', idNguoiDung: '', maChucNang: '', hanhDong: '', ketQua: '' });
  const [locApDung, setLocApDung] = useState(loc);
  const pt = usePhanTrang(JSON.stringify(locApDung)); // đổi bộ lọc thì về trang 1
  // Ô chọn người dùng cần đủ danh sách tài khoản: lấy hết các trang
  const tk = useTai(() => layTatCaTrang('/api/quantri/taikhoan'), []);
  const ds = useTai(() => api.get<TrangDuLieu>(`/api/quantri/nhatky${thamSo({ ...locApDung, trang: pt.trang, kichThuoc: pt.kichThuoc })}`),
    [locApDung, pt.trang, pt.kichThuoc]);
  const dat = (gt: Partial<typeof loc>) => setLoc((x) => ({ ...x, ...gt }));

  return (
    <The tieuDe="Nhật ký hệ thống" phai={<span className="ghi-chu-nho">Nhật ký chỉ ghi thêm, không sửa, không xóa.</span>}>
      <form className="hang-loc" onSubmit={(e) => { e.preventDefault(); pt.datTrang(1); setLocApDung(loc); }}>
        <label className="truong ngang"><span>Từ ngày</span><input type="date" value={loc.tuNgay} onChange={(e) => dat({ tuNgay: e.target.value })} /></label>
        <label className="truong ngang"><span>Đến ngày</span><input type="date" value={loc.denNgay} onChange={(e) => dat({ denNgay: e.target.value })} /></label>
        <label className="truong ngang"><span>Người dùng</span>
          <select value={loc.idNguoiDung} onChange={(e) => dat({ idNguoiDung: e.target.value })}>
            <option value="">Tất cả</option>
            {(tk.duLieu ?? []).map((t) => <option key={t.ID_NguoiDung} value={t.ID_NguoiDung}>{t.TenDangNhap}</option>)}
          </select>
        </label>
        <label className="truong ngang"><span>Chức năng</span>
          <select value={loc.maChucNang} onChange={(e) => dat({ maChucNang: e.target.value })}>
            <option value="">Tất cả</option>
            {Object.entries(TEN_CHUC_NANG).map(([ma, ten]) => <option key={ma} value={ma}>{ten} ({ma})</option>)}
          </select>
        </label>
        <label className="truong ngang"><span>Hành động</span>
          <select value={loc.hanhDong} onChange={(e) => dat({ hanhDong: e.target.value })}>
            <option value="">Tất cả</option>
            {['Thêm', 'Sửa', 'Xóa', 'Xem', 'Đăng nhập', 'Đăng xuất'].map((h) => <option key={h} value={h}>{h}</option>)}
          </select>
        </label>
        <label className="truong ngang"><span>Kết quả</span>
          <select value={loc.ketQua} onChange={(e) => dat({ ketQua: e.target.value })}>
            <option value="">Tất cả</option><option value="Thành công">Thành công</option><option value="Thất bại">Thất bại</option>
          </select>
        </label>
        <button className="nut chinh" type="submit">Lọc</button>
      </form>
      <HopLoi loi={ds.loi} />
      <Bang dong={ds.loi ? [] : ds.duLieu?.danhSach} khoa={(d) => String(d.ID_NhatKy)} rong="Không có dòng nhật ký phù hợp."
        cot={[
          { tieuDe: 'STT', o: (d) => d.ID_NhatKy, canPhai: true },
          { tieuDe: 'Thời gian', o: (d) => ngayGio(d.ThoiGian) },
          { tieuDe: 'Người dùng', o: (d) => d.TenDangNhap ?? d.ID_NguoiDung },
          { tieuDe: 'Chức năng', o: (d) => <OChucNang ma={d.MaChucNang} /> },
          { tieuDe: 'Đối tượng', o: (d) => d.DoiTuong },
          { tieuDe: 'Hành động', o: (d) => d.HanhDong },
          { tieuDe: 'Kết quả', o: (d) => <span className={`nhan ${d.KetQua === 'Thành công' ? 'xanh' : 'do'}`}>{d.KetQua}</span> },
          { tieuDe: 'Nội dung', o: (d) => <div className="o-dai">{d.NoiDung}</div> }
        ]} />
      <PhanTrang duLieu={ds.loi ? null : ds.duLieu} pt={pt} />
    </The>
  );
}

// =====================================================================
// Cấu hình nhật ký & sao lưu
// =====================================================================
const MO_TA_CAU_HINH: Record<string, string> = {
  MucGhi: 'Mức ghi nhật ký',
  SoNgayLuu: 'Số ngày lưu nhật ký (số nguyên dương)',
  GhiTruyXuat: 'Ghi cả thao tác xem (1 = có, 0 = không)'
};

function TabCauHinh() {
  const ch = useTai(() => api.get<Dong[]>('/api/quantri/cauhinh-nhatky'), []);
  const ptSl = usePhanTrang();
  const sl = useTai(() => api.get<TrangDuLieu>(`/api/quantri/saoluu${thamSo({ trang: ptSl.trang, kichThuoc: ptSl.kichThuoc })}`),
    [ptSl.trang, ptSl.kichThuoc]);
  const [suaMa, setSuaMa] = useState<string | null>(null);
  const [giaTri, setGiaTri] = useState('');
  const [dangSaoLuu, setDangSaoLuu] = useState(false);
  const xacNhan = useXacNhan();
  const thucHien = useThucHien();

  const luuCauHinh = async () => {
    if (!suaMa) return;
    if (await thucHien(() => api.put(`/api/quantri/cauhinh-nhatky/${suaMa}`, { GiaTri: giaTri }))) { setSuaMa(null); void ch.taiLai(); }
  };
  const saoLuu = async () => {
    const dongY = await xacNhan('Sao lưu cơ sở dữ liệu', <p>Thực hiện sao lưu toàn bộ CSDL ngay bây giờ? Tệp .bak được lưu vào thư mục sao lưu của máy chủ API.</p>,
      { nutDongY: 'Sao lưu' });
    if (!dongY) return;
    setDangSaoLuu(true);
    // Bản mới nằm đầu danh sách (mới nhất trước): về trang 1 nếu đang ở trang khác
    if (await thucHien(() => api.post('/api/quantri/saoluu'), (kq) => `Đã sao lưu: ${(kq as Dong).ID_BanSao ?? ''}.`)) {
      if (ptSl.trang !== 1) ptSl.datTrang(1); else void sl.taiLai();
    }
    setDangSaoLuu(false);
  };
  const kiemTra = async (d: Dong) => {
    if (await thucHien(() => api.post(`/api/quantri/saoluu/${d.ID_BanSao}/kiemtra`), 'Đã kiểm tra bản sao lưu.')) void sl.taiLai();
  };

  return (
    <>
      <The tieuDe="Cấu hình nhật ký">
        <HopLoi loi={ch.loi} />
        <Bang dong={ch.loi ? [] : ch.duLieu} khoa={(d) => d.MaCauHinh}
          cot={[
            { tieuDe: 'Tham số', o: (d) => <><b>{d.MaCauHinh}</b><small className="khoi">{MO_TA_CAU_HINH[d.MaCauHinh] ?? ''}</small></> },
            {
              tieuDe: 'Giá trị', o: (d) => (suaMa === d.MaCauHinh
                ? <input className="o-ngan" value={giaTri} autoFocus onChange={(e) => setGiaTri(e.target.value)} />
                : <b>{d.GiaTri}</b>)
            },
            { tieuDe: 'Cập nhật lúc', o: (d) => ngayGio(d.NgayCapNhat) },
            { tieuDe: 'Người cập nhật', o: (d) => d.NguoiCapNhat },
            {
              tieuDe: 'Thao tác', o: (d) => (suaMa === d.MaCauHinh
                ? <div className="nhom-nut"><button className="nut nho chinh" onClick={() => void luuCauHinh()}>Lưu</button>
                    <button className="nut nho phu" onClick={() => setSuaMa(null)}>Hủy</button></div>
                : <button className="nut nho phu" onClick={() => { setSuaMa(d.MaCauHinh); setGiaTri(d.GiaTri); }}>Sửa</button>)
            }
          ]} />
      </The>
      <The tieuDe="Sao lưu cơ sở dữ liệu" phai={<>
        <button className="nut phu" onClick={() => void sl.taiLai()}>Tải lại</button>
        <button className="nut chinh" disabled={dangSaoLuu} onClick={() => void saoLuu()}>{dangSaoLuu ? 'Đang sao lưu…' : 'Sao lưu ngay'}</button>
      </>}>
        <HopLoi loi={sl.loi} />
        <Bang dong={sl.loi ? [] : sl.duLieu?.danhSach} khoa={(d) => d.ID_BanSao} rong="Chưa có bản sao lưu nào."
          cot={[
            { tieuDe: 'Mã bản sao', o: (d) => <b>{d.ID_BanSao}</b> },
            { tieuDe: 'Thời gian', o: (d) => ngayGio(d.ThoiGian) },
            { tieuDe: 'Người thực hiện', o: (d) => d.NguoiThucHien },
            { tieuDe: 'Tệp', o: (d) => <div className="o-dai duong-dan">{d.TepSaoLuu}</div> },
            { tieuDe: 'Kết quả kiểm tra', o: (d) => <span className={`nhan ${/^Hợp lệ/.test(d.KetQuaKiemTra) ? 'xanh' : /^Lỗi/.test(d.KetQuaKiemTra) ? 'do' : 'xam'}`}>{d.KetQuaKiemTra}</span> },
            { tieuDe: 'Ngày kiểm tra', o: (d) => (d.NgayKiemTra ? `${ngay(d.NgayKiemTra)} — ${d.NguoiKiemTra ?? ''}` : '') },
            { tieuDe: 'Thao tác', o: (d) => <button className="nut nho phu" onClick={() => void kiemTra(d)}>Kiểm tra bản sao</button> }
          ]} />
        <PhanTrang duLieu={sl.loi ? null : sl.duLieu} pt={ptSl} />
      </The>
    </>
  );
}


/* =====================================================================
 * MẪU THAM KHẢO CHỈNH NHANH GIAO DIỆN (QuanTri.tsx)
 * ---------------------------------------------------------------------
 * 1) Thêm / bớt cột ở bất kỳ tab nào (Tài khoản, Phiên, Khoa, Đơn vị, Năm học, Nhật ký):
 *    Chỉnh mảng cot={[ ... ]} trong <Bang /> của tab tương ứng.
 *
 * 2) Thêm nhãn tổng trên đầu thẻ hoặc thanh lọc:
 *    <span className="thong-tin-phu">Tổng: <b>{ds.duLieu?.tongSo ?? 0}</b> bản ghi</span>
 *
 * 3) Thêm dòng Tổng ở chân bảng:
 *    chan={ds.duLieu && <tr><td colSpan={4}><b>Tổng</b></td><td className="phai"><b>{ds.duLieu.tongSo}</b></td></tr>}
 *
 * 4) Thêm bộ lọc mới vào tab Nhật ký / Tài khoản:
 *    - Thêm trường vào state loc -> truyền trong thamSo({ ... }) -> thêm [FromQuery] tương ứng ở QuanTriController.cs
 * ===================================================================== */
