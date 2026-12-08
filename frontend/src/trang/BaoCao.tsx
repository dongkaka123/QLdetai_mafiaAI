import { useState, type ReactNode } from 'react';
import { api, taiTep, thamSo, type Dong, type TrangDuLieu } from '../api';
import { diem, ngay, phanTram, so } from '../dinhDang';
import {
  Bang, ChonNamHoc, HopLoi, NhanKetLuan, NhanMuc, PhanTrang, Tab, The, ThongTinLuoi, usePhanTrang, useTai, useThucHien,
  type Cot
} from '../thanhPhan';

type Mau = 'mb05' | 'mb06' | 'mb07';

/** Cột số: tiêu đề + tên trường; dòng "Cộng" chỉ cộng để trình bày các số API đã tính. */
type CotSo = [string, string];

const COT_SO: Record<Mau, CotSo[]> = {
  mb05: [
    ['Đề tài đề xuất', 'SoDeTaiDeXuat'], ['Đề xuất đạt', 'SoDeXuatDat'], ['Đề tài có đăng ký', 'SoDeTaiDangKy'],
    ['Đủ điều kiện', 'SoDuDieuKien'], ['Không đủ điều kiện', 'SoKhongDuDieuKien'], ['Chờ thẩm định', 'SoChoThamDinh']
  ],
  mb06: [
    ['Đề tài có kế hoạch', 'SoDeTaiCoKeHoach'], ['Đã nộp', 'SoDaNop'], ['Dưới 30%', 'SoDuoi30'], ['Từ 30% trở lên', 'SoTu30TroLen'],
    ['Đạt', 'SoDat'], ['Không đạt', 'SoKhongDat'], ['Chờ thẩm định', 'SoChoThamDinh'],
    ['Đỏ', 'SoDo'], ['Vàng', 'SoVang'], ['Xanh', 'SoXanh'], ['Chưa đến hạn', 'SoChuaDenHan']
  ],
  mb07: [
    ['Đề tài thực hiện', 'SoDeTaiThucHien'], ['Có phiếu nghiệm thu', 'SoCoPhieuNghiemThu'], ['Đã nghiệm thu', 'SoDaNghiemThu'],
    ['Chờ thẩm định', 'SoChoThamDinh'], ['Chưa nghiệm thu', 'SoChuaNghiemThu'],
    ['Xuất sắc', 'SoXuatSac'], ['Giỏi', 'SoGioi'], ['Khá', 'SoKha'], ['Đạt', 'SoDat'], ['Không đạt', 'SoKhongDat']
  ]
};

const COT_DON_VI: CotSo[] = [
  ['Đề tài đăng ký', 'SoDeTaiDangKy'], ['Đủ điều kiện', 'SoDuDieuKien'], ['Không đủ điều kiện', 'SoKhongDuDieuKien'], ['Chờ thẩm định', 'SoChoThamDinh']
];

const COT_DANH_SACH: Record<Mau, Cot[]> = {
  mb05: [
    { tieuDe: 'Khoa', o: (d) => d.TenKVT },
    { tieuDe: 'Mã đề tài', o: (d) => <b>{d.ID_DeTai}</b> },
    { tieuDe: 'Tên đề tài', o: (d) => <div className="o-dai">{d.TenDeTai}</div> },
    { tieuDe: 'Cán bộ hướng dẫn', o: (d) => d.CanBoHD },
    { tieuDe: 'Đề xuất', o: (d) => <NhanKetLuan gt={d.KetLuanDeXuat} /> },
    { tieuDe: 'Đơn vị đăng ký', o: (d) => d.TenDonVi },
    { tieuDe: 'Học viên', o: (d) => <div className="o-dai">{d.HocVien}</div> },
    { tieuDe: 'Điểm TBNH', o: (d) => diem(d.DiemTBNH), canPhai: true },
    { tieuDe: 'Đăng ký', o: (d) => <NhanKetLuan gt={d.KetLuanDangKy} /> },
    { tieuDe: 'Nhận xét', o: (d) => d.NhanXetDangKy }
  ],
  mb06: [
    { tieuDe: 'Khoa', o: (d) => d.TenKVT },
    { tieuDe: 'Mã đề tài', o: (d) => <b>{d.ID_DeTai}</b> },
    { tieuDe: 'Tên đề tài', o: (d) => <div className="o-dai">{d.TenDeTai}</div> },
    { tieuDe: 'Học viên', o: (d) => <div className="o-dai">{d.HocVien}</div> },
    { tieuDe: 'Hạn nộp', o: (d) => ngay(d.HanNop) },
    { tieuDe: 'Kế hoạch', o: (d) => phanTram(d.PhanTramKeHoach), canPhai: true },
    { tieuDe: 'Phiếu', o: (d) => d.ID_PhieuTD },
    { tieuDe: 'Ngày nộp', o: (d) => ngay(d.NgayNop) },
    { tieuDe: 'Thực tế', o: (d) => phanTram(d.PhanTramThucTe), canPhai: true },
    { tieuDe: 'Độ lệch', o: (d) => so(d.DoLech), canPhai: true },
    { tieuDe: 'Mức', o: (d) => <NhanMuc gt={d.MucCanhBao} /> },
    { tieuDe: 'Thẩm định', o: (d) => <NhanKetLuan gt={d.KetLuanThamDinh} /> },
    { tieuDe: 'Lý do / ghi chú', o: (d) => <div className="o-dai">{d.LyDo}{d.GhiChu && <small>{d.GhiChu}</small>}</div> }
  ],
  mb07: [
    { tieuDe: 'Khoa', o: (d) => d.TenKVT },
    { tieuDe: 'Mã đề tài', o: (d) => <b>{d.ID_DeTai}</b> },
    { tieuDe: 'Tên đề tài', o: (d) => <div className="o-dai">{d.TenDeTai}</div> },
    { tieuDe: 'Học viên', o: (d) => <div className="o-dai">{d.HocVien}</div> },
    { tieuDe: 'Phiếu', o: (d) => d.ID_PhieuNT },
    { tieuDe: 'Ngày lập', o: (d) => ngay(d.NgayLap) },
    { tieuDe: 'Điểm TB', o: (d) => diem(d.DiemTrungBinh), canPhai: true },
    { tieuDe: 'Xếp loại', o: (d) => d.XepLoai },
    { tieuDe: 'Thẩm định', o: (d) => <NhanKetLuan gt={d.KetLuanThamDinh} /> },
    { tieuDe: 'Kết quả / nhận xét', o: (d) => <div className="o-dai">{d.KetQuaNghiemThu}{d.NhanXetThamDinh && <small>Nhận xét: {d.NhanXetThamDinh}</small>}</div> }
  ]
};

const TEN_MAU: Record<Mau, string> = {
  mb05: 'MB05 — Kết quả đăng ký',
  mb06: 'MB06 — Kết quả tiến độ',
  mb07: 'MB07 — Kết quả nghiệm thu'
};

function bangTongHop(ds: Dong[], cotTen: Cot, cotSo: CotSo[], khoa: string): ReactNode {
  const cong = (truong: string) => ds.reduce((t, d) => t + (Number(d[truong]) || 0), 0);
  return (
    <Bang dong={ds} khoa={(d, i) => String(d[khoa] ?? i)} rong="Không có dữ liệu."
      cot={[cotTen, ...cotSo.map(([t, f]): Cot => ({ tieuDe: t, o: (d) => d[f] ?? 0, canPhai: true }))]}
      chan={ds.length > 0 && (
        <tr><td><b>Cộng</b></td>{cotSo.map(([t, f]) => <td key={t} className="phai"><b>{cong(f)}</b></td>)}</tr>
      )} />
  );
}

export default function BaoCao() {
  const [mau, setMau] = useState<Mau>('mb05');
  const [idNamHoc, setIdNamHoc] = useState('');
  const [dot, setDot] = useState('1');
  // Tham số của lần bấm "Lập báo cáo" gần nhất; lan tăng mỗi lần bấm để luôn tải lại và về trang 1
  const [apDung, setApDung] = useState<{ mau: Mau; idNamHoc: string; dot: string; lan: number } | null>(null);
  const thucHien = useThucHien();
  const pt = usePhanTrang(apDung ? `${apDung.mau}|${apDung.idNamHoc}|${apDung.dot}|${apDung.lan}` : '');

  // Bảng tổng hợp theo khoa/đơn vị API tính trên toàn tập; chỉ danh sách chi tiết theo trang
  const bao = useTai(async () => (apDung
    ? {
        mau: apDung.mau,
        duLieu: await api.get<TrangDuLieu>(`/api/baocao/${apDung.mau}${thamSo({
          idNamHoc: apDung.idNamHoc, dot: apDung.dot, trang: pt.trang, kichThuoc: pt.kichThuoc
        })}`)
      }
    : null), [apDung, pt.trang, pt.kichThuoc]);
  const bc = bao.loi ? null : bao.duLieu;
  const loi = bao.loi;

  const lap = () => setApDung((x) => ({ mau, idNamHoc, dot: mau === 'mb06' ? dot : '', lan: (x?.lan ?? 0) + 1 }));

  // CSV xuất toàn bộ kết quả lọc (không phân trang)
  const xuatCsv = () => void thucHien(() => taiTep(`/api/baocao/${mau}/csv${thamSo({ idNamHoc, dot: mau === 'mb06' ? dot : '' })}`,
    `${mau.toUpperCase()}.csv`), 'Đã xuất tệp CSV.');

  const tt = bc?.duLieu.ThongTin;
  return (
    <div className="trang">
      <h1>Báo cáo</h1>
      <p className="mo-ta">Báo cáo lập cho toàn Học viện. Tệp CSV dùng dấu phẩy, mã hóa UTF-8 (có BOM) để mở được bằng Excel.</p>
      <Tab ds={(['mb05', 'mb06', 'mb07'] as Mau[]).map((k) => ({ khoa: k, ten: TEN_MAU[k] }))} gt={mau}
        onDoi={(k) => { setMau(k); setApDung(null); }} />
      <The tieuDe={TEN_MAU[mau]} phai={<>
        <ChonNamHoc gt={idNamHoc} onDoi={setIdNamHoc} />
        {mau === 'mb06' && (
          <label className="truong ngang"><span>Đợt</span>
            <select value={dot} onChange={(e) => setDot(e.target.value)}>
              <option value="1">Đợt 1</option><option value="2">Đợt 2</option>
            </select>
          </label>
        )}
        <button className="nut chinh" disabled={bao.dangTai || !idNamHoc} onClick={lap}>Lập báo cáo</button>
        <button className="nut phu" disabled={!idNamHoc} onClick={xuatCsv}>Xuất CSV</button>
      </>}>
        <HopLoi loi={loi} />
        {!bc && !loi && <p className="ghi-chu-nho">Chọn năm học{mau === 'mb06' ? ', đợt' : ''} rồi bấm "Lập báo cáo".</p>}
        {bc && bc.mau === mau && tt && (
          <>
            <ThongTinLuoi muc={[
              ['Mẫu biểu', tt.MauBieu], ['Tên báo cáo', tt.TenBaoCao], ['Năm học', tt.ID_NamHoc],
              ...(tt.Dot != null ? [['Đợt', `Đợt ${tt.Dot}`] as [string, ReactNode]] : []),
              ['Phạm vi', tt.PhamVi], ['Ngày lập', ngay(tt.NgayLap)]
            ]} />
            <h3>Tổng hợp theo khoa, viện, trung tâm</h3>
            {bangTongHop(bc.duLieu.TheoKhoa ?? [], { tieuDe: 'Khoa, viện, trung tâm', o: (d) => d.TenKVT }, COT_SO[mau], 'ID_KVT')}
            {mau === 'mb05' && (
              <>
                <h3>Tổng hợp theo đơn vị đăng ký</h3>
                {bangTongHop(bc.duLieu.TheoDonVi ?? [], { tieuDe: 'Đơn vị', o: (d) => d.TenDonVi ?? '(chưa có đăng ký)' }, COT_DON_VI, 'ID_DonVi')}
              </>
            )}
            <h3>Danh sách chi tiết ({bc.duLieu.tongSo} dòng)</h3>
            <Bang dong={bc.duLieu.danhSach} khoa={(d, i) => String(d.ID_DeTai ?? i)} cot={COT_DANH_SACH[mau]} rong="Không có đề tài." />
            <PhanTrang duLieu={bc.duLieu} pt={pt} />
          </>
        )}
      </The>
    </div>
  );
}


/* =====================================================================
 * MẪU THAM KHẢO CHỈNH NHANH GIAO DIỆN (BaoCao.tsx)
 * ---------------------------------------------------------------------
 * 1) Thêm / bớt cột bảng chi tiết: chỉnh mảng COT_DANH_SACH.mb05 / mb06 / mb07
 *    { tieuDe: 'Bộ môn', o: (d) => d.BoMon },
 *
 * 2) Thêm / bớt cột số bảng tổng hợp theo Khoa (tự động cộng ở dòng Cộng):
 *    Chỉnh mảng COT_SO.mb05 / mb06 / mb07 dạng ['Tiêu đề cột', 'TenTruongApi']
 *
 * 3) Thêm nhãn tổng số đề tài ở đầu bảng chi tiết:
 *    <span className="thong-tin-phu">Tổng: <b>{ds.duLieu?.tongSo ?? 0}</b> dòng</span>
 * ===================================================================== */
