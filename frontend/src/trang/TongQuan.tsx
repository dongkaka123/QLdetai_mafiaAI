import { useState } from 'react';
import { api, thamSo, type Dong, type TrangDuLieu } from '../api';
import { diem, ngay, ngayGio, phanTram, TEN_NHOM } from '../dinhDang';
import { useQuyen } from '../phien';
import { Bang, ChonNamHoc, HopLoi, NhanTrangThai, OChucNang, The, ThongTinLuoi, useNamHoc, useTai } from '../thanhPhan';

/** Các loại phiếu người dùng được xem (theo ma trận quyền; API vẫn kiểm tra lại). */
function loaiPhieuDuocXem(q: ReturnType<typeof useQuyen>) {
  const ds: { loai: string; ten: string }[] = [];
  if (q.laN1 || q.laN2) ds.push(
    { loai: 'dexuat', ten: 'Đề xuất' }, { loai: 'dangky', ten: 'Đăng ký' },
    { loai: 'tiendo', ten: 'Tiến độ' }, { loai: 'nghiemthu', ten: 'Nghiệm thu' });
  return ds;
}

export default function TongQuan() {
  const q = useQuyen();
  const dsNamHoc = useNamHoc();
  const [idNamHoc, setIdNamHoc] = useState('');
  const nam = dsNamHoc.find((n) => n.ID_NamHoc === idNamHoc);

  // Các API danh sách có phân trang: chỉ lấy 1 dòng, số tổng đọc từ tongSo và tongHop (API tính trên toàn tập lọc)
  const deTai = useTai(() => (idNamHoc ? api.get<TrangDuLieu>(`/api/detai${thamSo({ idNamHoc, kichThuoc: 1 })}`) : Promise.resolve(undefined)), [idNamHoc]);
  const dsLoai = loaiPhieuDuocXem(q);
  const phieu = useTai(async () => {
    if (!idNamHoc) return undefined;
    return Promise.all(dsLoai.map(async (l) => {
      const kq = await api.get<TrangDuLieu>(`/api/${l.loai}${thamSo({ idNamHoc, kichThuoc: 1 })}`);
      return { ...l, soPhieu: kq.tongSo, soCho: Number(kq.tongHop?.SoChoThamDinh ?? 0) };
    }));
  }, [idNamHoc, dsLoai.map((l) => l.loai).join()]);
  const canhBao = useTai(() => ((q.laN1 || q.laN2) && idNamHoc
    ? api.get<TrangDuLieu>(`/api/hotro/canhbao${thamSo({ idNamHoc, kichThuoc: 1 })}`) : Promise.resolve(undefined)), [idNamHoc, q.laN1, q.laN2]);

  const theoTrangThai: [string, number][] = (deTai.duLieu?.tongHop?.TheoTrangThai ?? [])
    .map((d: Dong): [string, number] => [d.TrangThai, Number(d.SoDeTai)]);
  const soDo = Number(canhBao.duLieu?.tongHop?.SoDo ?? 0);
  const soVang = Number(canhBao.duLieu?.tongHop?.SoVang ?? 0);

  return (
    <div className="trang">
      <h1>Tổng quan</h1>
      <div className="luoi-the">
        <The tieuDe="Người dùng">
          <ThongTinLuoi muc={[
            ['Họ tên', q.nd.HoTen], ['Tên đăng nhập', q.nd.TenDangNhap], ['Chức vụ', q.nd.ChucVu],
            ['Nhóm quyền', TEN_NHOM[q.nd.ID_Nhom] ?? q.nd.TenNhom]
          ]} />
        </The>
        <The tieuDe="Năm học" phai={<ChonNamHoc gt={idNamHoc} onDoi={setIdNamHoc} />}>
          {nam ? (
            <ThongTinLuoi muc={[
              ['Thời gian', `${ngay(nam.NgayBatDau)} – ${ngay(nam.NgayKetThuc)}`],
              ['Hạn đề xuất', ngay(nam.HanDeXuat)], ['Hạn đăng ký', ngay(nam.HanDangKy)],
              ['Tiến độ đợt 1', `${ngay(nam.HanTienDoDot1)} — kế hoạch ${phanTram(nam.KeHoachDot1)}`],
              ['Tiến độ đợt 2', `${ngay(nam.HanTienDoDot2)} — kế hoạch ${phanTram(nam.KeHoachDot2)}`],
              ['Hạn nghiệm thu', ngay(nam.HanNghiemThu)],
              ['Định mức', `${nam.SoDeTaiToiDaCBHD} đề tài/cán bộ hướng dẫn chính; tối đa ${nam.SoThanhVienToiDa} học viên/đề tài; điểm TBNH chủ trì ≥ ${diem(nam.DiemToiThieu)}`]
            ]} />
          ) : <p className="ghi-chu-nho">Đang tải…</p>}
        </The>
      </div>

      {(q.laN1 || q.laN2) && (
        <div className="o-so-lieu">
          <a className="so-lieu do" href="#/hotro"><b>{canhBao.duLieu ? soDo : '…'}</b><span>Cảnh báo Đỏ</span></a>
          <a className="so-lieu vang" href="#/hotro"><b>{canhBao.duLieu ? soVang : '…'}</b><span>Cảnh báo Vàng</span></a>
          {(phieu.duLieu ?? []).map((p) => (
            <a key={p.loai} className={`so-lieu ${p.soCho > 0 ? 'cho' : ''}`} href={`#/${p.loai}`}>
              <b>{p.soCho}</b><span>{p.ten}: đề tài chờ thẩm định ({p.soPhieu} phiếu)</span>
            </a>
          ))}
        </div>
      )}
      <HopLoi loi={canhBao.loi ?? phieu.loi} />

      <The tieuDe={`Đề tài theo trạng thái${idNamHoc ? ` — năm học ${idNamHoc}` : ''}`}
        phai={<a className="nut phu" href="#/tracuu">Tra cứu chi tiết</a>}>
        <HopLoi loi={deTai.loi} />
        <div style={{maxWidth: 480}}>
        <Bang dong={deTai.loi ? [] : (deTai.duLieu ? theoTrangThai : undefined)} khoa={([t]) => t} rong="Chưa có đề tài."
          cot={[
            { tieuDe: 'Trạng thái', o: ([t]) => <NhanTrangThai gt={t} /> },
            { tieuDe: 'Số đề tài', o: ([, n]) => <b>{n}</b>, canPhai: true }
          ]}
          chan={theoTrangThai.length > 0 && <tr><td><b>Cộng</b></td><td className="phai"><b>{deTai.duLieu?.tongSo}</b></td></tr>} />
        </div>
      </The>

      {q.laN3 && <TongQuanQuanTri />}
    </div>
  );
}

function TongQuanQuanTri() {
  // Số tổng lấy từ tongSo/tongHop của API (toàn bộ tài khoản), không đếm riêng trang đầu
  const tk = useTai(() => api.get<TrangDuLieu>('/api/quantri/taikhoan?kichThuoc=1'), []);
  const nk = useTai(() => api.get<TrangDuLieu>('/api/quantri/nhatky?trang=1&kichThuoc=10'), []);
  const th = tk.duLieu?.tongHop;
  return (
    <>
      <div className="o-so-lieu">
        <a className="so-lieu" href="#/quantri"><b>{tk.duLieu ? tk.duLieu.tongSo : '…'}</b><span>Tài khoản</span></a>
        <a className="so-lieu do" href="#/quantri"><b>{tk.duLieu ? Number(th?.SoBiKhoa ?? 0) : '…'}</b><span>Tài khoản bị khóa</span></a>
        <a className="so-lieu xanh" href="#/quantri"><b>{tk.duLieu ? Number(th?.SoPhienConHieuLuc ?? 0) : '…'}</b><span>Phiên còn hiệu lực</span></a>
      </div>
      <The tieuDe="Nhật ký gần nhất">
        <HopLoi loi={tk.loi ?? nk.loi} />
        <Bang dong={nk.loi ? [] : nk.duLieu?.danhSach} khoa={(d) => String(d.ID_NhatKy)}
          cot={[
            { tieuDe: 'Thời gian', o: (d) => ngayGio(d.ThoiGian) },
            { tieuDe: 'Người dùng', o: (d) => d.TenDangNhap ?? d.ID_NguoiDung },
            { tieuDe: 'Chức năng', o: (d) => <OChucNang ma={d.MaChucNang} /> },
            { tieuDe: 'Hành động', o: (d) => d.HanhDong },
            { tieuDe: 'Kết quả', o: (d) => <span className={`nhan ${d.KetQua === 'Thành công' ? 'xanh' : 'do'}`}>{d.KetQua}</span> },
            { tieuDe: 'Nội dung', o: (d) => <div className="o-dai">{d.NoiDung}</div> }
          ]} />
      </The>
    </>
  );
}


/* =====================================================================
 * MẪU THAM KHẢO CHỈNH NHANH GIAO DIỆN (TongQuan.tsx)
 * ---------------------------------------------------------------------
 * 1) Thu gọn bảng 2 cột "Đề tài theo trạng thái":
 *    Bọc <Bang ... /> bằng <div style={{ maxWidth: 480 }}> ... </div>
 *
 * 2) Thêm cột Tỷ lệ % vào mảng cot={[ ... ]} của bảng trạng thái:
 *    { tieuDe: 'Tỷ lệ', o: ([, n]) => `${Math.round((n * 100) / Math.max(1, deTai.duLieu?.tongSo ?? 1))}%`, canPhai: true }
 *
 * 3) Thêm 1 ô số liệu vào <div className="o-so-lieu">:
 *    <a className="so-lieu xanh" href="#/tracuu"><b>{deTai.duLieu?.tongSo ?? 0}</b><span>Tổng đề tài</span></a>
 * ===================================================================== */
