import { useState } from 'react';
import { api, thamSo, type Dong, type TrangDuLieu } from '../api';
import { diem, ngay, phanTram, so } from '../dinhDang';
import { useQuyen } from '../phien';
import {
  Bang, ChonNamHoc, HopLoi, HopThoai, NhanKetLuan, NhanMuc, NhanTrangThai, PhanTrang, The, ThongTinLuoi, Truong, usePhanTrang, useTai,
  useThucHien, useXacNhan
} from '../thanhPhan';

// Các giá trị trạng thái do view vw_TrangThaiDeTai sinh ra (lọc chính xác ở API)
const DS_TRANG_THAI = [
  'Chưa có phiếu đề xuất', 'Chờ thẩm định đề xuất', 'Đã duyệt (trong danh mục)', 'Đề xuất không đạt',
  'Chờ thẩm định đăng ký', 'Đăng ký không đạt', 'Đăng ký đạt - chờ cập nhật', 'Đang thực hiện',
  'Chờ thẩm định tiến độ đợt 1', 'Đang thực hiện - tiến độ đợt 1 đạt', 'Đang thực hiện - tiến độ đợt 1 không đạt',
  'Chờ thẩm định tiến độ đợt 2', 'Đang thực hiện - tiến độ đợt 2 đạt', 'Đang thực hiện - tiến độ đợt 2 không đạt',
  'Chờ thẩm định nghiệm thu', 'Đã nghiệm thu', 'Nghiệm thu không đạt'
];

export default function TraCuu() {
  const [idNamHoc, setIdNamHoc] = useState('');
  const [tuKhoaNhap, setTuKhoaNhap] = useState('');
  const [tuKhoa, setTuKhoa] = useState('');
  const [trangThai, setTrangThai] = useState('');
  const [idKVT, setIdKVT] = useState('');
  const [dangXem, setDangXem] = useState<string | null>(null);

  const dsKhoa = useTai(() => api.get<Dong[]>('/api/danhmuc/khoa'), []);
  // Đổi năm học, từ khóa, trạng thái hoặc Khoa/Viện thì về trang 1
  const pt = usePhanTrang([idNamHoc, tuKhoa, trangThai, idKVT].join('|'));
  const ds = useTai(() => api.get<TrangDuLieu>(`/api/detai${thamSo({ idNamHoc, tuKhoa, trangThai, idKVT, trang: pt.trang, kichThuoc: pt.kichThuoc })}`),
    [idNamHoc, tuKhoa, trangThai, idKVT, pt.trang, pt.kichThuoc]);

  return (
    <div className="trang">
      <h1>Tra cứu đề tài</h1>
      <p className="mo-ta">
        Tra cứu đề tài toàn Học viện
      </p>
      <The tieuDe="Bộ lọc">
        <form className="hang-loc" onSubmit={(e) => { e.preventDefault(); setTuKhoa(tuKhoaNhap.trim()); pt.datTrang(1); }}>
          <ChonNamHoc gt={idNamHoc} onDoi={setIdNamHoc} coTatCa />
          <label className="truong ngang"><span>Từ khóa</span>
            <input value={tuKhoaNhap} placeholder="Mã, tên đề tài, cán bộ hướng dẫn…" onChange={(e) => setTuKhoaNhap(e.target.value)} />
          </label>
          <label className="truong ngang"><span>Trạng thái</span>
            <select value={trangThai} onChange={(e) => setTrangThai(e.target.value)}>
              <option value="">Tất cả</option>
              {DS_TRANG_THAI.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label className="truong ngang"><span>Khoa/Viện</span>
            <select value={idKVT} onChange={(e) => setIdKVT(e.target.value)}>
              <option value="">Tất cả</option>
              {(dsKhoa.duLieu ?? []).map((k) => <option key={k.ID_KVT} value={k.ID_KVT}>{k.TenKVT}</option>)}
            </select>
          </label>
          <button className="nut chinh" type="submit">Tìm</button>
        </form>
      </The>
      <The tieuDe={`Kết quả${ds.duLieu ? ` (${ds.duLieu.tongSo} đề tài)` : ''}`}>
        <HopLoi loi={ds.loi} />
        <Bang dong={ds.loi ? [] : ds.duLieu?.danhSach} khoa={(d) => d.ID_DeTai} dangChon={dangXem} onChon={(d) => setDangXem(d.ID_DeTai)}
          rong="Không tìm thấy đề tài phù hợp."
          cot={[
            { tieuDe: 'Mã đề tài', o: (d) => <b>{d.ID_DeTai}</b> },
            { tieuDe: 'Tên đề tài', o: (d) => <div className="o-dai">{d.TenDeTai}</div> },
            { tieuDe: 'Năm học', o: (d) => d.ID_NamHoc },
            { tieuDe: 'Khoa đề xuất', o: (d) => d.TenKVT },
            { tieuDe: 'Cán bộ hướng dẫn', o: (d) => d.CanBoHD },
            { tieuDe: 'Giai đoạn', o: (d) => (d.GiaiDoan ? `${d.GiaiDoan}${d.Dot ? ` đợt ${d.Dot}` : ''}` : '') },
            { tieuDe: 'Phiếu mới nhất', o: (d) => (d.ID_PhieuMoiNhat ? <>{d.ID_PhieuMoiNhat}<small className="khoi">{ngay(d.NgayLapPhieuMoiNhat)}</small></> : '') },
            { tieuDe: 'Trạng thái', o: (d) => <NhanTrangThai gt={d.TrangThai} /> }
          ]} />
        <PhanTrang duLieu={ds.loi ? null : ds.duLieu} pt={pt} />
      </The>
      {dangXem && <HoSoDeTai id={dangXem} onDong={() => setDangXem(null)} onThayDoi={() => void ds.taiLai()} />}
    </div>
  );
}

/** Các trường N2 được sửa trong hồ sơ đề tài (PUT /api/detai/{id}). */
const TRUONG_HO_SO: { khoa: string; nhan: string; toiDa: number; batBuoc?: boolean; vanBan?: boolean; rong?: boolean }[] = [
  { khoa: 'TenDeTai', nhan: 'Tên đề tài', toiDa: 250, batBuoc: true, rong: true },
  { khoa: 'CanBoHD', nhan: 'Cán bộ hướng dẫn chính', toiDa: 1000, batBuoc: true },
  { khoa: 'BoMon', nhan: 'Bộ môn', toiDa: 150 },
  { khoa: 'MucTieu', nhan: 'Mục tiêu', toiDa: 2000, vanBan: true, rong: true },
  { khoa: 'NoiDungNC', nhan: 'Nội dung nghiên cứu', toiDa: 4000, vanBan: true, rong: true },
  { khoa: 'SanPhamDuKien', nhan: 'Sản phẩm dự kiến', toiDa: 2000, vanBan: true },
  { khoa: 'YeuCau', nhan: 'Yêu cầu', toiDa: 2000, vanBan: true }
];

/** Hồ sơ xuyên suốt của một đề tài (dùng chung cho Tra cứu và Hỗ trợ quyết định). N2 có nút "Sửa hồ sơ". */
export function HoSoDeTai({ id, onDong, onThayDoi }: { id: string; onDong: () => void; onThayDoi?: () => void }) {
  const q = useQuyen();
  const xacNhan = useXacNhan();
  const thucHien = useThucHien();
  const hs = useTai(() => api.get<Dong>(`/api/detai/${encodeURIComponent(id)}`), [id]);
  const [nhap, setNhap] = useState<Record<string, string> | null>(null);
  const [dangGui, setDangGui] = useState(false);
  const d = hs.duLieu?.DeTai;
  const nt = hs.duLieu?.NghiemThu;
  // Đề tài đã có kết luận nghiệm thu (Đạt/Không đạt) thì không sửa hồ sơ (API kiểm tra lại)
  const daNghiemThu = ((nt?.ChiTiet ?? []) as Dong[]).some((x) => x.KetLuanThamDinh === 'Dat' || x.KetLuanThamDinh === 'KhongDat');
  const duocSua = q.laN2 && !!d && !daNghiemThu;

  const batDauSua = () => setNhap(Object.fromEntries(TRUONG_HO_SO.map((t) => [t.khoa, d?.[t.khoa] ?? ''])));
  const luu = async () => {
    if (!nhap) return;
    const dongY = await xacNhan('Lưu hồ sơ đề tài', <p>Lưu thay đổi hồ sơ đề tài <b>{id}</b>?</p>, { nutDongY: 'Lưu' });
    if (!dongY) return;
    setDangGui(true);
    const ok = await thucHien(() => api.put(`/api/detai/${encodeURIComponent(id)}`, nhap));
    setDangGui(false);
    if (ok) { setNhap(null); void hs.taiLai(); onThayDoi?.(); }
  };

  const chan = nhap
    ? <>
        <button className="nut phu" onClick={() => setNhap(null)}>Hủy</button>
        <button className="nut chinh" disabled={dangGui} onClick={() => void luu()}>Lưu hồ sơ</button>
      </>
    : <>
        {duocSua && <button className="nut phu" onClick={batDauSua}>Sửa hồ sơ</button>}
        <button className="nut phu" onClick={onDong}>Đóng</button>
      </>;

  return (
    <HopThoai tieuDe={`Hồ sơ đề tài ${id}`} rong="lon" onDong={onDong} chan={chan}>
      <HopLoi loi={hs.loi} />
      {!hs.duLieu && !hs.loi && <p>Đang tải…</p>}
      {d && hs.duLieu && nhap && (
        <div className="form-doc">
          <p className="ghi-chu-nho">Sửa hồ sơ đề tài {d.ID_DeTai} (năm học {d.ID_NamHoc}). API kiểm tra trùng tên và định mức R2 khi đổi cán bộ hướng dẫn.</p>
          <div className="luoi-form">
            {TRUONG_HO_SO.map((t) => (
              <Truong key={t.khoa} nhan={t.nhan} batBuoc={t.batBuoc} rong={t.rong}>
                {t.vanBan
                  ? <textarea rows={2} value={nhap[t.khoa]} maxLength={t.toiDa} onChange={(e) => setNhap({ ...nhap, [t.khoa]: e.target.value })} />
                  : <input value={nhap[t.khoa]} maxLength={t.toiDa} onChange={(e) => setNhap({ ...nhap, [t.khoa]: e.target.value })} />}
              </Truong>
            ))}
          </div>
        </div>
      )}
      {d && hs.duLieu && !nhap && (
        <div className="ho-so">
          <h3 className="tieu-de-ho-so">{d.TenDeTai}</h3>
          <ThongTinLuoi muc={[
            ['Mã đề tài', d.ID_DeTai], ['Năm học', d.ID_NamHoc], ['Khoa đề xuất', d.TenKVT],
            ['Cán bộ hướng dẫn', d.CanBoHD], ['Bộ môn', d.BoMon], ['Trạng thái', <NhanTrangThai gt={d.TrangThai} />],
            ['Mục tiêu', d.MucTieu], ['Nội dung nghiên cứu', d.NoiDungNC], ['Sản phẩm dự kiến', d.SanPhamDuKien], ['Yêu cầu', d.YeuCau]
          ]} />

          <h4>1. Đề xuất</h4>
          <Bang dong={hs.duLieu.DeXuat} khoa={(x) => x.ID_PhieuDX} rong="Chưa có phiếu đề xuất."
            cot={[
              { tieuDe: 'Mã phiếu', o: (x) => x.ID_PhieuDX }, { tieuDe: 'Ngày lập', o: (x) => ngay(x.NgayLap) },
              { tieuDe: 'Khoa', o: (x) => x.TenKVT }, { tieuDe: 'Người lập', o: (x) => x.TenNguoiDung },
              { tieuDe: 'Kết luận', o: (x) => <NhanKetLuan gt={x.KetLuanThamDinh} /> }, { tieuDe: 'Nhận xét', o: (x) => x.NhanXetThamDinh }
            ]} />

          <h4>2. Đăng ký</h4>
          <Bang dong={hs.duLieu.DangKy} khoa={(x) => x.ID_PhieuDK} rong="Chưa có phiếu đăng ký."
            cot={[
              { tieuDe: 'Mã phiếu', o: (x) => x.ID_PhieuDK }, { tieuDe: 'Ngày lập', o: (x) => ngay(x.NgayLap) },
              { tieuDe: 'Tiểu đoàn', o: (x) => x.TenDonVi }, { tieuDe: 'Học viên', o: (x) => <div className="o-dai">{x.HocVien}</div> },
              { tieuDe: 'Điểm TBNH', o: (x) => diem(x.DiemTBNH), canPhai: true },
              { tieuDe: 'Kết luận', o: (x) => <NhanKetLuan gt={x.KetLuanThamDinh} /> }, { tieuDe: 'Nhận xét', o: (x) => x.NhanXetThamDinh }
            ]} />

          <h4>3. Kế hoạch tiến độ</h4>
          <Bang dong={hs.duLieu.KeHoachTienDo} khoa={(x) => String(x.Dot)} rong="Chưa có kế hoạch tiến độ."
            cot={[
              { tieuDe: 'Đợt', o: (x) => `Đợt ${x.Dot}` }, { tieuDe: 'Hạn nộp', o: (x) => ngay(x.HanNop) },
              { tieuDe: 'Phần trăm kế hoạch', o: (x) => phanTram(x.PhanTramKeHoach), canPhai: true }
            ]} />

          <h4>4. Kết quả tiến độ</h4>
          <Bang dong={hs.duLieu.TienDo} khoa={(x) => x.ID_PhieuTD} rong="Chưa có phiếu tiến độ."
            cot={[
              { tieuDe: 'Mã phiếu', o: (x) => x.ID_PhieuTD }, { tieuDe: 'Đợt', o: (x) => `Đợt ${x.Dot}` },
              { tieuDe: 'Ngày lập', o: (x) => ngay(x.NgayLap) }, { tieuDe: 'Thực tế', o: (x) => phanTram(x.PhanTramThucTe), canPhai: true },
              { tieuDe: 'Kết quả', o: (x) => <div className="o-dai">{x.KetQuaTienDo}{x.GhiChu && <small>Ghi chú: {x.GhiChu}</small>}</div> },
              { tieuDe: 'Kết luận', o: (x) => <NhanKetLuan gt={x.KetLuanThamDinh} /> }, { tieuDe: 'Nhận xét', o: (x) => x.NhanXetThamDinh }
            ]} />

          <h4>5. Cảnh báo lệch tiến độ</h4>
          <Bang dong={hs.duLieu.CanhBao} khoa={(x) => String(x.Dot)} rong="Không có dữ liệu cảnh báo."
            cot={[
              { tieuDe: 'Đợt', o: (x) => `Đợt ${x.Dot}` }, { tieuDe: 'Hạn nộp', o: (x) => ngay(x.HanNop) },
              { tieuDe: 'Kế hoạch', o: (x) => phanTram(x.PhanTramKeHoach), canPhai: true },
              { tieuDe: 'Thực tế', o: (x) => phanTram(x.PhanTramThucTe), canPhai: true },
              { tieuDe: 'Độ lệch (điểm %)', o: (x) => so(x.DoLech), canPhai: true },
              { tieuDe: 'Mức', o: (x) => <NhanMuc gt={x.MucCanhBao} /> }, { tieuDe: 'Lý do', o: (x) => x.LyDo }
            ]} />

          <h4>6. Nghiệm thu</h4>
          {nt && nt.Phieu?.length > 0 && <p className="ghi-chu-nho">Phiếu: {nt.Phieu.map((p: Dong) => `${p.ID_PhieuNT} (${ngay(p.NgayLap)})`).join(', ')}</p>}
          <Bang dong={nt?.ChiTiet ?? []} khoa={(_, i) => String(i)} rong="Chưa có phiếu nghiệm thu."
            cot={[
              { tieuDe: 'Điểm trung bình', o: (x) => diem(x.DiemTrungBinh), canPhai: true },
              { tieuDe: 'Xếp loại', o: (x) => x.XepLoai },
              { tieuDe: 'Kết quả', o: (x) => <div className="o-dai">{x.KetQuaNghiemThu}{x.GhiChu && <small>Ghi chú: {x.GhiChu}</small>}</div> },
              { tieuDe: 'Kết luận', o: (x) => <NhanKetLuan gt={x.KetLuanThamDinh} /> }, { tieuDe: 'Nhận xét', o: (x) => x.NhanXetThamDinh }
            ]} />

          <h4>7. Kiểm tra tại chỗ</h4>
          <Bang dong={hs.duLieu.KiemTraTaiCho} khoa={(x) => x.ID_KiemTra} rong="Chưa có phiếu kiểm tra tại chỗ."
            cot={[
              { tieuDe: 'Mã phiếu', o: (x) => x.ID_KiemTra }, { tieuDe: 'Đợt', o: (x) => `Đợt ${x.Dot}` },
              { tieuDe: 'Ngày kiểm tra', o: (x) => ngay(x.NgayKiemTra) },
              { tieuDe: '% kiểm tra', o: (x) => phanTram(x.PhanTramKiemTra), canPhai: true },
              { tieuDe: 'Kết luận', o: (x) => x.KetLuan ?? <span className="nhan cho">Chưa kết luận</span> },
              { tieuDe: 'Kiến nghị', o: (x) => x.KienNghi }
            ]} />
        </div>
      )}
    </HopThoai>
  );
}


/* =====================================================================
 * MẪU THAM KHẢO CHỈNH NHANH GIAO DIỆN (TraCuu.tsx)
 * ---------------------------------------------------------------------
 * 1) Thêm / bớt cột trong <Bang cot={[ ... ]} />:
 *    { tieuDe: 'Bộ môn', o: (d) => d.BoMon },
 *
 * 2) Thêm dòng Tổng ở chân bảng (prop chan của <Bang>):
 *    chan={ds.duLieu && <tr><td colSpan={6}><b>Tổng số đề tài (toàn bộ kết quả lọc)</b></td><td className="phai"><b>{ds.duLieu.tongSo}</b></td></tr>}
 *
 * 3) Thêm nhãn tổng trên đầu thẻ hoặc thanh lọc:
 *    <span className="thong-tin-phu">Tổng: <b>{ds.duLieu?.tongSo ?? 0}</b> đề tài</span>
 *
 * 4) Thêm 1 bộ lọc mới (vd. boMon):
 *    - const [boMon, setBoMon] = useState('');
 *    - Thêm boMon vào chuỗi khóa của usePhanTrang(...) để đổi lọc tự về trang 1
 *    - Truyền boMon vào thamSo({ ..., boMon }) và thêm [FromQuery] string? boMon ở DeTaiController.cs
 *    - Thêm ô nhập vào <div className="hang-loc">:
 *      <label className="truong ngang"><span>Bộ môn</span><input value={boMon} onChange={(e) => setBoMon(e.target.value)} /></label>
 * ===================================================================== */
