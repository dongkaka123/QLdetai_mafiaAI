#!/usr/bin/env node
// =====================================================================
// kiem-thu-api.mjs — Bộ kiểm thử tự động API (Nhóm 13)
// Node thuần (fetch, child_process có sẵn từ Node 18), không cài thêm gói.
//
// Cách chạy (đứng trong thư mục src):
//   node tools/kiem-thu-api.mjs                         # API mặc định http://localhost:5280
//   node tools/kiem-thu-api.mjs --api http://localhost:5281
//   node tools/kiem-thu-api.mjs --nap-lai-csdl          # nạp sạch 01 + 02 trước khi chạy
//   node tools/kiem-thu-api.mjs --markdown ket-qua.md   # ghi bảng kết quả dạng Markdown
//
// Điều kiện: API đang chạy; CSDL vừa nạp sạch (01_schema.sql + 02_seed.sql); ngày máy
// trong khoảng 07/12/2026 – 19/12/2026 (khớp các mốc hạn của dữ liệu giả lập).
// Bộ test GHI dữ liệu vào CSDL: chạy xong nên nạp sạch lại (start.ps1 -TaoLaiCSDL).
// Mã thoát: 0 = mọi ca Đạt; 1 = có ca Lỗi; 2 = không chạy được.
// =====================================================================
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const thuMucSrc = join(dirname(fileURLToPath(import.meta.url)), '..');
const thamSo = process.argv.slice(2);
const layThamSo = (ten) => { const i = thamSo.indexOf(ten); return i >= 0 ? thamSo[i + 1] : undefined; };
const API = (layThamSo('--api') ?? process.env.NCKH_API ?? 'http://localhost:5280').replace(/\/$/, '');
const TEP_MD = layThamSo('--markdown');
const MAY_CHU = '(localdb)\\MSSQLLocalDB';
const CSDL = 'QL_DeTai_NCKH_Nhom13';
const MK = '123456';
// Tên Khoa/Viện trong dữ liệu giả lập (02_seed.sql); phiếu ghi TenKVT đúng chuỗi này.
const TEN_KA = 'Viện Công nghệ thông tin và Truyền thông';
const TEN_KB = 'Khoa Vô tuyến điện tử';

// ---------------------------------------------------------------------
// Tiện ích
// ---------------------------------------------------------------------
const ketQua = [];
let nhomHienTai = '';
const TEN_NHOM = {
  A: 'Xác thực & phiên', B: 'Phân quyền N1 / N2 / N3', C: 'Toàn Học viện & chọn Khoa/Tiểu đoàn',
  D: 'Toàn vẹn nghiệp vụ & dữ liệu biên', E: 'Quản trị & nhật ký', F: 'Báo cáo & CSV', P: 'Phân trang', H: 'Luồng trọn vòng',
  S: 'Sửa phiếu, sửa đề tài, tìm kiếm & năm học'
};

function nhom(ma) {
  nhomHienTai = ma;
  console.log(`\n===== Nhóm ${ma}: ${TEN_NHOM[ma]} =====`);
}

function kt(ma, moTa, dat, thucTe = '') {
  const tt = typeof thucTe === 'string' ? thucTe : JSON.stringify(thucTe);
  ketQua.push({ nhom: nhomHienTai, ma, moTa, dat: !!dat, thucTe: (tt ?? '').slice(0, 300) });
  console.log(`${dat ? 'ĐẠT ' : 'LỖI '} ${ma.padEnd(4)} ${moTa}${dat ? '' : `\n          → thực tế: ${(tt ?? '').slice(0, 400)}`}`);
}

async function goi(pt, duongDan, than, token) {
  const h = {};
  if (token) h.Authorization = `Bearer ${token}`;
  if (than !== undefined) h['Content-Type'] = 'application/json; charset=utf-8';
  const r = await fetch(API + duongDan, { method: pt, headers: h, body: than !== undefined ? JSON.stringify(than) : undefined });
  const tho = Buffer.from(await r.arrayBuffer());
  let b = tho.toString('utf8');
  if ((r.headers.get('content-type') ?? '').includes('json')) { try { b = JSON.parse(b); } catch { /* giữ chuỗi */ } }
  return { s: r.status, b, h: r.headers, tho };
}
const GET = (u, t) => goi('GET', u, undefined, t);
const POST = (u, than, t) => goi('POST', u, than ?? {}, t);
const PUT = (u, than, t) => goi('PUT', u, than ?? {}, t);
const DEL = (u, t) => goi('DELETE', u, undefined, t);
const tb = (r) => String(typeof r.b === 'object' && r.b ? r.b.thongBao ?? JSON.stringify(r.b) : r.b);
const mo = (r) => `${r.s} ${tb(r)}`;
const qs = (o) => { const p = new URLSearchParams(); for (const [k, v] of Object.entries(o)) if (v != null && v !== '') p.append(k, v); return `?${p}`; };

/**
 * API danh sách có phân trang ({ danhSach, tongSo, trang, kichThuoc, tongTrang, tongHop? }): lấy hết các trang
 * (kichThuoc = 100) và trả { s, b: mảng dòng, tongSo, tongHop } để các ca kiểm thử nội dung đọc như một mảng.
 */
async function DS(u, t) {
  const noi = u.includes('?') ? '&' : '?';
  const ds = [];
  for (let trang = 1; ; trang++) {
    const r = await GET(`${u}${noi}trang=${trang}&kichThuoc=100`, t);
    if (r.s !== 200 || !Array.isArray(r.b?.danhSach)) return r;
    ds.push(...r.b.danhSach);
    if (trang >= r.b.tongTrang) return { ...r, b: ds, tongSo: r.b.tongSo, tongHop: r.b.tongHop };
  }
}
const soSql = (lenh) => Number(sql(lenh).ra.split(/\s+/)[0]);

async function dangNhap(ten, mk = MK) {
  const r = await POST('/api/xacthuc/dangnhap', { TenDangNhap: ten, MatKhau: mk });
  if (r.s !== 200) throw new Error(`Không đăng nhập được ${ten}: ${mo(r)}`);
  return r.b.Token;
}

function sql(lenh, coLoi = true) {
  const r = spawnSync('sqlcmd', ['-S', MAY_CHU, '-E', '-I', ...(coLoi ? ['-b'] : []), '-f', '65001', '-d', CSDL, '-h', '-1', '-W',
    '-Q', `SET NOCOUNT ON; ${lenh}`], { encoding: 'utf8' });
  return { ma: r.status, ra: `${r.stdout ?? ''}${r.stderr ?? ''}`.trim() };
}
const demNhatKy = () => Number(sql('SELECT COUNT(*) FROM dbo.NHATKY;').ra.split(/\s+/)[0]);

function napLaiCsdl() {
  for (const tep of ['01_schema.sql', '02_seed.sql']) {
    const r = spawnSync('sqlcmd', ['-S', MAY_CHU, '-E', '-I', '-b', '-f', '65001', '-i', join(thuMucSrc, 'database', tep)], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`Nạp ${tep} thất bại: ${r.stdout}${r.stderr}`);
  }
  console.log('Đã nạp sạch CSDL (01_schema.sql + 02_seed.sql).');
}

const ngayISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const tongCot = (ds, cot) => (ds ?? []).reduce((t, x) => t + (Number(x[cot]) || 0), 0);

/** Đưa một đề tài mới qua: đề xuất Đạt → đăng ký Đạt → cập nhật → (tuỳ chọn) tiến độ các đợt Đạt. N1 chọn Khoa/Tiểu đoàn trong thân yêu cầu. */
async function chuanBiDeTai({ tkN1, tkN2, idKVT, idDonVi, ten, canBo, hocVien, soDotDat }) {
  const dx = await POST('/api/dexuat', { ID_KVT: idKVT, ID_NamHoc: '2026-2027', DeTai: [{ TenDeTai: ten, CanBoHD: canBo }] }, tkN1);
  if (dx.s !== 200) throw new Error(`Chuẩn bị đề tài: đề xuất lỗi ${mo(dx)}`);
  const ma = dx.b.DeTai[0];
  await POST(`/api/dexuat/${dx.b.ID_PhieuDX}/thamdinh`, { KetQua: [{ ID_DeTai: ma, KetLuanThamDinh: 'Dat' }] }, tkN2);
  const dk = await POST('/api/dangky', { ID_DonVi: idDonVi, DeTai: [{ ID_DeTai: ma, HocVien: hocVien, DiemTBNH: 8 }] }, tkN1);
  if (dk.s !== 200) throw new Error(`Chuẩn bị đề tài: đăng ký lỗi ${mo(dk)}`);
  await POST(`/api/dangky/${dk.b.ID_PhieuDK}/thamdinh`, { KetQua: [{ ID_DeTai: ma, KetLuanThamDinh: 'Dat' }] }, tkN2);
  await POST(`/api/dangky/${dk.b.ID_PhieuDK}/capnhat`, {}, tkN2);
  for (let dot = 1; dot <= soDotDat; dot++) {
    const td = await POST('/api/tiendo', { ID_KVT: idKVT, Dot: dot, DeTai: [{ ID_DeTai: ma, PhanTramThucTe: dot === 1 ? 60 : 100 }] }, tkN1);
    if (td.s !== 200) throw new Error(`Chuẩn bị đề tài: tiến độ đợt ${dot} lỗi ${mo(td)}`);
    await POST(`/api/tiendo/${td.b.ID_PhieuTD}/thamdinh`, { KetQua: [{ ID_DeTai: ma, KetLuanThamDinh: 'Dat' }] }, tkN2);
  }
  return ma;
}

// ---------------------------------------------------------------------
// A. Xác thực & phiên
// ---------------------------------------------------------------------
async function nhomA() {
  nhom('A');
  let r = await POST('/api/xacthuc/dangnhap', { TenDangNhap: 'bp1.hanhchinh', MatKhau: MK });
  const het = r.s === 200 ? new Date(r.b.HetHan).getTime() - Date.now() : 0;
  kt('A01', 'Đăng nhập đúng → 200, có token, nhóm N1, không còn trường phạm vi, phiên hết hạn sau 8 giờ',
    r.s === 200 && r.b.Token && r.b.NguoiDung.ID_Nhom === 'N1' && !('PhamVi' in r.b.NguoiDung) && !('ID_KVT' in r.b.NguoiDung) &&
    Math.abs(het - 8 * 3600e3) < 5 * 60e3, mo(r));
  const tkA = r.b.Token;

  r = await POST('/api/xacthuc/dangnhap', { TenDangNhap: 'bp1.hanhchinh', MatKhau: 'sai-mat-khau' });
  const r2 = await POST('/api/xacthuc/dangnhap', { TenDangNhap: 'khong.ton.tai', MatKhau: 'abcdef' });
  kt('A02', 'Sai mật khẩu và sai tên đăng nhập → cùng 401, cùng thông báo (không lộ tài khoản tồn tại)',
    r.s === 401 && r2.s === 401 && tb(r) === tb(r2), `${mo(r)} | ${mo(r2)}`);
  r = await POST('/api/xacthuc/dangnhap', { TenDangNhap: '', MatKhau: '' });
  kt('A03', 'Bỏ trống tên đăng nhập/mật khẩu → 400', r.s === 400, mo(r));

  // bp1.hanhchinh vừa sai 1 lần; đăng nhập đúng phải đặt lại bộ đếm
  const tkQT = await dangNhap('quantri');
  await dangNhap('bp1.hanhchinh');
  r = await DS('/api/quantri/taikhoan', tkQT);
  kt('A04', 'Đăng nhập đúng sau khi sai → bộ đếm sai mật khẩu về 0',
    r.s === 200 && r.b.find((t) => t.TenDangNhap === 'bp1.hanhchinh').LanSaiDangNhap === 0, mo(r));

  // Khóa sau 5 lần sai (bp1.troly2 — tài khoản dành cho demo khóa)
  const ds = [];
  for (let i = 1; i <= 5; i++) ds.push(await POST('/api/xacthuc/dangnhap', { TenDangNhap: 'bp1.troly2', MatKhau: `sai${i}xx` }));
  kt('A05', 'Sai lần 1–4 → 401', ds.slice(0, 4).every((x) => x.s === 401), ds.map((x) => x.s).join(','));
  kt('A06', 'Sai lần thứ 5 → 403, báo tài khoản đã bị khóa', ds[4].s === 403 && /5 lần/.test(tb(ds[4])), mo(ds[4]));
  r = await POST('/api/xacthuc/dangnhap', { TenDangNhap: 'bp1.troly2', MatKhau: MK });
  kt('A07', 'Đã khóa: nhập đúng mật khẩu vẫn bị từ chối 403', r.s === 403, mo(r));
  r = await DS('/api/quantri/taikhoan', tkQT);
  const tk2 = r.b.find((t) => t.TenDangNhap === 'bp1.troly2');
  kt('A08', 'CSDL ghi BiKhoa = 1, LanSaiDangNhap = 5', tk2.BiKhoa === true && tk2.LanSaiDangNhap === 5, tk2);
  r = await POST(`/api/quantri/taikhoan/${tk2.ID_NguoiDung}/mokhoa`, {}, tkQT);
  const r3 = await POST('/api/xacthuc/dangnhap', { TenDangNhap: 'bp1.troly2', MatKhau: MK });
  kt('A09', 'Quản trị mở khóa → đăng nhập lại được', r.s === 200 && r3.s === 200, `${mo(r)} | ${r3.s}`);

  // Token
  r = await GET('/api/xacthuc/toi', tkA);
  kt('A10', 'GET /xacthuc/toi với token hợp lệ → 200 đúng người', r.s === 200 && r.b.NguoiDung.TenDangNhap === 'bp1.hanhchinh', mo(r));
  r = await GET('/api/dexuat');
  const rRac = await GET('/api/dexuat', 'abc.def.ghi');
  kt('A11', 'Không có token / token rác → 401 kèm thông báo tiếng Việt', r.s === 401 && rRac.s === 401 && /đăng nhập/.test(tb(r)), `${mo(r)} | ${rRac.s}`);

  // Đăng xuất chỉ cắt phiên hiện tại
  const p1 = await dangNhap('bp2.thamdinh');
  const p2 = await dangNhap('bp2.thamdinh');
  r = await POST('/api/xacthuc/dangxuat', {}, p1);
  const sau1 = await GET('/api/dexuat', p1);
  const sau2 = await GET('/api/dexuat', p2);
  kt('A12', 'Đăng xuất → token đó bị từ chối ngay (401)', r.s === 200 && sau1.s === 401, `${r.s} → ${sau1.s}`);
  kt('A13', 'Đăng xuất không ảnh hưởng phiên khác của cùng tài khoản', sau2.s === 200, String(sau2.s));

  // Khóa tài khoản cắt mọi token ngay
  const q1 = await dangNhap('bp1.troly2');
  const q2 = await dangNhap('bp1.troly2');
  r = await POST(`/api/quantri/taikhoan/${tk2.ID_NguoiDung}/khoa`, {}, tkQT);
  const k1 = await GET('/api/dangky', q1);
  const k2 = await GET('/api/dangky', q2);
  kt('A14', 'Khóa tài khoản đang có 2 phiên → cả 2 token bị 401 ngay', r.s === 200 && k1.s === 401 && k2.s === 401, `${mo(r)} | ${k1.s},${k2.s}`);
  await POST(`/api/quantri/taikhoan/${tk2.ID_NguoiDung}/mokhoa`, {}, tkQT);

  // Thu hồi một phiên
  const q3 = await dangNhap('bp1.troly2');
  r = await DS('/api/quantri/phien?conHieuLuc=true', tkQT);
  const phien = r.b.find((p) => p.TenDangNhap === 'bp1.troly2');
  r = await POST(`/api/quantri/phien/${phien.ID_Phien}/thuhoi`, {}, tkQT);
  const k3 = await GET('/api/dangky', q3);
  kt('A15', 'Quản trị thu hồi phiên → token của phiên đó bị 401', r.s === 200 && k3.s === 401, `${mo(r)} | ${k3.s}`);

  // Tự đổi mật khẩu (bp1.troly2)
  const tkB = await dangNhap('bp1.troly2');
  r = await POST('/api/xacthuc/doimatkhau', { MatKhauCu: 'khongdung', MatKhauMoi: 'MoiMoi1' }, tkB);
  kt('A16', 'Đổi mật khẩu: sai mật khẩu cũ → 400', r.s === 400, mo(r));
  r = await POST('/api/xacthuc/doimatkhau', { MatKhauCu: MK, MatKhauMoi: '12345' }, tkB);
  kt('A17', 'Đổi mật khẩu: mật khẩu mới < 6 ký tự → 400', r.s === 400, mo(r));
  r = await POST('/api/xacthuc/doimatkhau', { MatKhauCu: MK, MatKhauMoi: 'MoiMoi1' }, tkB);
  const cu = await POST('/api/xacthuc/dangnhap', { TenDangNhap: 'bp1.troly2', MatKhau: MK });
  const moi = await POST('/api/xacthuc/dangnhap', { TenDangNhap: 'bp1.troly2', MatKhau: 'MoiMoi1' });
  kt('A18', 'Đổi mật khẩu thành công → mật khẩu cũ 401, mật khẩu mới 200', r.s === 200 && cu.s === 401 && moi.s === 200, `${r.s}/${cu.s}/${moi.s}`);
  r = await POST('/api/xacthuc/doimatkhau', { MatKhauCu: 'MoiMoi1', MatKhauMoi: MK }, moi.b?.Token);
  kt('A19', 'Đổi lại mật khẩu mẫu 123456', r.s === 200, mo(r));
}

// ---------------------------------------------------------------------
// B. Phân quyền chức năng theo 3 nhóm N1 / N2 / N3, kiểm ngay ở API
// ---------------------------------------------------------------------
async function nhomB() {
  nhom('B');
  const t = { n1: await dangNhap('bp1.hanhchinh'), n1b: await dangNhap('bp1.troly2'), n2: await dangNhap('bp2.thamdinh'), n3: await dangNhap('quantri') };
  const thamDinh = { KetQua: [{ ID_DeTai: '26.KB.07', KetLuanThamDinh: 'Dat' }] };
  const nhieu = async (...ds) => { const r = []; for (const f of ds) r.push(await f()); return { s: r.every((x) => x.s === r[0].s) ? r[0].s : -1, b: r.map((x) => x.s).join(',') }; };
  // Thân yêu cầu hợp lệ (có Khoa/Tiểu đoàn) để chắc chắn 403 đến từ phân quyền, không phải từ kiểm tra dữ liệu
  const lapDX = (tk) => POST('/api/dexuat', { ID_KVT: 'KA', ID_NamHoc: '2026-2027', DeTai: [{ TenDeTai: 'Thử phân quyền', CanBoHD: 'Cán bộ thử' }] }, tk);
  const lapDK = (tk) => POST('/api/dangky', { ID_DonVi: 'TD1', DeTai: [{ ID_DeTai: '26.KA.06', HocVien: 'HV1 - Học viên thử', DiemTBNH: 8 }] }, tk);
  const lapTD = (tk) => POST('/api/tiendo', { ID_KVT: 'KA', Dot: 1, DeTai: [{ ID_DeTai: '26.KA.04', PhanTramThucTe: 50 }] }, tk);
  const lapNT = (tk) => POST('/api/nghiemthu', { ID_KVT: 'KA', DeTai: [{ ID_DeTai: '26.KA.01', DiemTrungBinh: 8 }] }, tk);
  const td = {
    dx: (tk) => POST('/api/dexuat/DX-2026-003/thamdinh', thamDinh, tk),
    dk: (tk) => POST('/api/dangky/DK-2026-002/thamdinh', { KetQua: [{ ID_DeTai: '26.KB.01', KetLuanThamDinh: 'Dat' }] }, tk),
    tdo: (tk) => POST('/api/tiendo/TD-2026-001/thamdinh', { KetQua: [{ ID_DeTai: '26.KA.02', KetLuanThamDinh: 'Dat' }] }, tk),
    nt: (tk) => POST('/api/nghiemthu/NT-2025-002/thamdinh', { KetQua: [{ ID_DeTai: '25.KB.01', KetLuanThamDinh: 'Dat' }] }, tk)
  };
  const baoCao = (tk) => nhieu(() => GET('/api/baocao/mb05?idNamHoc=2026-2027', tk), () => GET('/api/baocao/mb06?idNamHoc=2026-2027&dot=1', tk),
    () => GET('/api/baocao/mb07?idNamHoc=2025-2026', tk), () => GET('/api/baocao/mb05/csv?idNamHoc=2026-2027', tk));
  const ca = [
    ['B01', 'N1 (BP1) thẩm định phiếu đề xuất → 403', () => td.dx(t.n1), 403],
    ['B02', 'N1 thẩm định phiếu đăng ký → 403', () => td.dk(t.n1b), 403],
    ['B03', 'N1 cập nhật đăng ký → 403', () => POST('/api/dangky/DK-2026-001/capnhat', {}, t.n1), 403],
    ['B04', 'N1 thẩm định tiến độ → 403', () => td.tdo(t.n1), 403],
    ['B05', 'N1 thẩm định nghiệm thu → 403', () => td.nt(t.n1), 403],
    ['B06', 'N1 mở phiếu kiểm tra tại chỗ / ghi kết luận → 403', () => nhieu(
      () => POST('/api/hotro/kiemtra', { ID_DeTai: '26.KA.04', Dot: 1 }, t.n1),
      () => PUT('/api/hotro/kiemtra/KT-2026-001/ketluan', { KetLuan: 'x', KienNghi: 'Dừng' }, t.n1b)), 403],
    ['B07', 'N1 (cả 2 tài khoản BP1) gọi API quản trị (tài khoản, nhật ký) → 403', () => nhieu(() => GET('/api/quantri/taikhoan', t.n1), () => GET('/api/quantri/nhatky', t.n1b)), 403],
    ['B08', 'N2 (BP2) lập phiếu đề xuất → 403', () => lapDX(t.n2), 403],
    ['B09', 'N2 lập phiếu đăng ký → 403', () => lapDK(t.n2), 403],
    ['B10', 'N2 lập phiếu tiến độ → 403', () => lapTD(t.n2), 403],
    ['B11', 'N2 lập phiếu nghiệm thu → 403', () => lapNT(t.n2), 403],
    ['B12', 'N2 gọi API quản trị (tài khoản, danh mục) → 403', () => nhieu(() => GET('/api/quantri/taikhoan', t.n2), () => GET('/api/quantri/khoa', t.n2)), 403],
    ['B13', 'N3 (Quản trị) lập cả 4 loại phiếu → 403', () => nhieu(() => lapDX(t.n3), () => lapDK(t.n3), () => lapTD(t.n3), () => lapNT(t.n3)), 403],
    ['B14', 'N3 thẩm định cả 4 loại phiếu, cập nhật đăng ký → 403', () => nhieu(() => td.dx(t.n3), () => td.dk(t.n3), () => td.tdo(t.n3), () => td.nt(t.n3),
      () => POST('/api/dangky/DK-2026-001/capnhat', {}, t.n3)), 403],
    ['B15', 'N3 xem báo cáo MB05/MB06/MB07, xuất CSV → 403', () => baoCao(t.n3), 403],
    ['B16', 'N3 xem cảnh báo, danh sách / mở kiểm tra tại chỗ → 403', () => nhieu(() => GET('/api/hotro/canhbao', t.n3), () => GET('/api/hotro/kiemtra', t.n3),
      () => POST('/api/hotro/kiemtra', { ID_DeTai: '26.KA.04', Dot: 1 }, t.n3)), 403],
    ['B17', 'N3 gọi API quản trị, tra cứu đề tài → 200', () => nhieu(() => GET('/api/quantri/taikhoan', t.n3), () => GET('/api/quantri/nhatky', t.n3), () => GET('/api/detai', t.n3)), 200],
    ['B18', 'N2 xem báo cáo MB05/MB06/MB07, CSV → 200', () => baoCao(t.n2), 200],
    ['B19', 'N2 xem cảnh báo, danh sách kiểm tra tại chỗ, tra cứu, danh sách 4 loại phiếu → 200', () => nhieu(() => GET('/api/hotro/canhbao', t.n2),
      () => GET('/api/hotro/kiemtra', t.n2), () => GET('/api/detai', t.n2), () => GET('/api/dexuat', t.n2), () => GET('/api/dangky', t.n2),
      () => GET('/api/tiendo', t.n2), () => GET('/api/nghiemthu', t.n2)), 200],
    ['B20', 'N1 lập & xuất CSV báo cáo MB05/MB06/MB07 toàn Học viện → 200', () => baoCao(t.n1), 200],
    ['B21', 'N1 xem cảnh báo, danh sách kiểm tra tại chỗ, tra cứu, danh sách 4 loại phiếu → 200', () => nhieu(() => GET('/api/hotro/canhbao', t.n1b),
      () => GET('/api/hotro/kiemtra', t.n1), () => GET('/api/detai', t.n1), () => GET('/api/dexuat', t.n1), () => GET('/api/dangky', t.n1),
      () => GET('/api/tiendo', t.n1b), () => GET('/api/nghiemthu', t.n1b)), 200]
  ];
  for (const [ma, moTa, f, mong] of ca) { const r = await f(); kt(ma, moTa, r.s === mong, r.h ? mo(r) : `${r.s} (${r.b})`); }
}

// ---------------------------------------------------------------------
// C. Dữ liệu toàn Học viện & chọn Khoa/Viện, Tiểu đoàn khi lập phiếu
//    (tài khoản không gắn phạm vi; Khoa/Tiểu đoàn là nơi gửi hồ sơ, N1 chọn khi lập phiếu)
// ---------------------------------------------------------------------
async function nhomC() {
  nhom('C');
  const h1 = await dangNhap('bp1.hanhchinh'), h2 = await dangNhap('bp1.troly2'), ql = await dangNhap('bp2.thamdinh');
  const ma = (ds, cot) => (Array.isArray(ds) ? ds.map((x) => x[cot]).join(',') : JSON.stringify(ds));
  const coCa = (ds, cot, a, b) => Array.isArray(ds) && ds.some((x) => x[cot] === a) && ds.some((x) => x[cot] === b);
  const tatCa = '&mucCanhBao=Đỏ&mucCanhBao=Vàng&mucCanhBao=Xanh&mucCanhBao=Chưa đến hạn';

  let r = await DS('/api/dexuat', h1);
  kt('C01', 'N1: danh sách phiếu đề xuất có phiếu của cả Viện CNTT (KA) và Khoa VTĐT (KB)', r.s === 200 && coCa(r.b, 'ID_KVT', 'KA', 'KB'), ma(r.b, 'ID_PhieuDX'));
  r = await DS('/api/tiendo', h2);
  kt('C02', 'N1: danh sách phiếu tiến độ có phiếu của cả KA và KB', r.s === 200 && coCa(r.b, 'ID_KVT', 'KA', 'KB'), ma(r.b, 'ID_PhieuTD'));
  r = await DS('/api/nghiemthu', h1);
  kt('C03', 'N1: danh sách phiếu nghiệm thu có phiếu của cả KA và KB', r.s === 200 && coCa(r.b, 'ID_KVT', 'KA', 'KB'), ma(r.b, 'ID_PhieuNT'));
  r = await DS('/api/dangky', h1);
  kt('C04', 'N1: danh sách phiếu đăng ký có phiếu của cả Tiểu đoàn 1 và Tiểu đoàn 2', r.s === 200 && coCa(r.b, 'ID_DonVi', 'TD1', 'TD2'), ma(r.b, 'ID_PhieuDK'));
  const ct = [await GET('/api/dexuat/DX-2026-002', h1), await GET('/api/tiendo/TD-2026-001', h1), await GET('/api/nghiemthu/NT-2025-002', h1), await GET('/api/dangky/DK-2026-002', h1)];
  kt('C05', 'N1 mở chi tiết phiếu của mọi Khoa/Tiểu đoàn (DX-2026-002, TD-2026-001, NT-2025-002, DK-2026-002) → 200', ct.every((x) => x.s === 200), ct.map((x) => x.s).join(','));
  r = await DS('/api/detai?idNamHoc=2026-2027', h1);
  const rLoc = await DS('/api/detai?idNamHoc=2026-2027&idKVT=KB', h1);
  kt('C06', 'N1 tra cứu: thấy đề tài cả KA và KB; lọc idKVT=KB → chỉ đề tài KB',
    r.s === 200 && coCa(r.b, 'ID_KVT', 'KA', 'KB') && rLoc.s === 200 && rLoc.b.length > 0 && rLoc.b.every((d) => d.ID_KVT === 'KB'),
    `${r.b.length} dòng | lọc KB: ${ma(rLoc.b, 'ID_DeTai')}`);
  r = await GET('/api/detai/26.KA.03', h1);
  kt('C07', 'N1 xem hồ sơ đề tài 26.KA.03 (Tiểu đoàn 2 thực hiện) → thấy đăng ký, kế hoạch, tiến độ',
    r.s === 200 && r.b.DangKy.length > 0 && r.b.KeHoachTienDo.length === 2 && r.b.TienDo.length > 0, `${r.s} ${JSON.stringify(r.b).slice(0, 200)}`);

  // Bắt buộc chọn Khoa/Viện, Tiểu đoàn khi lập phiếu
  r = await POST('/api/dexuat', { ID_NamHoc: '2026-2027', DeTai: [{ TenDeTai: 'Đề tài thử thiếu khoa', CanBoHD: 'Cán bộ hướng dẫn A5' }] }, h1);
  kt('C08', 'Lập phiếu đề xuất không chọn Khoa/Viện → 400', r.s === 400 && /Khoa\/Viện/.test(tb(r)), mo(r));
  r = await POST('/api/dexuat', { ID_KVT: 'KX', ID_NamHoc: '2026-2027', DeTai: [{ TenDeTai: 'Đề tài thử khoa sai', CanBoHD: 'Cán bộ hướng dẫn A5' }] }, h1);
  kt('C09', 'Lập phiếu đề xuất với Khoa/Viện không tồn tại (KX) → 400', r.s === 400 && /không tồn tại/.test(tb(r)), mo(r));
  r = await POST('/api/dexuat', { ID_KVT: 'KB', ID_NamHoc: '2026-2027', DeTai: [{ TenDeTai: 'Đề tài thử chọn Khoa Vô tuyến điện tử', CanBoHD: 'Cán bộ hướng dẫn A5' }] }, h2);
  const pMoi = r.b?.ID_PhieuDX, deTaiMoi = r.b?.DeTai?.[0];
  const ctMoi = r.s === 200 ? await GET(`/api/dexuat/${pMoi}`, ql) : r;
  kt('C10', `BP1 chọn KB khi lập phiếu đề xuất → phiếu thuộc KB, TenKVT "${TEN_KB}", mã đề tài 26.KB.nn, người lập là bp1.troly2`,
    r.s === 200 && /^26\.KB\.\d{2}$/.test(deTaiMoi ?? '') && ctMoi.b.Phieu?.ID_KVT === 'KB' && ctMoi.b.Phieu?.TenKVT === TEN_KB && ctMoi.b.Phieu?.TenNguoiDung === 'Thượng úy Đỗ Thị Lan Anh',
    `${mo(r)} → ${JSON.stringify(ctMoi.b?.Phieu ?? ctMoi.b).slice(0, 200)}`);
  r = await POST('/api/dangky', { DeTai: [{ ID_DeTai: '26.KA.06', HocVien: 'HV260209 - Cao Tiến Lực', DiemTBNH: 8 }] }, h1);
  kt('C11', 'Lập phiếu đăng ký không chọn Tiểu đoàn → 400', r.s === 400 && /Tiểu đoàn/.test(tb(r)), mo(r));
  r = await POST('/api/dangky', { ID_DonVi: 'TD9', DeTai: [{ ID_DeTai: '26.KA.06', HocVien: 'HV260209 - Cao Tiến Lực', DiemTBNH: 8 }] }, h1);
  kt('C12', 'Lập phiếu đăng ký với Tiểu đoàn không tồn tại (TD9) → 400', r.s === 400 && /không tồn tại/.test(tb(r)), mo(r));
  r = await POST('/api/tiendo', { Dot: 1, DeTai: [{ ID_DeTai: '26.KB.04', PhanTramThucTe: 50 }] }, h1);
  kt('C13', 'Lập phiếu tiến độ không chọn Khoa/Viện → 400', r.s === 400 && /Khoa\/Viện/.test(tb(r)), mo(r));
  r = await POST('/api/tiendo', { ID_KVT: 'KA', Dot: 1, DeTai: [{ ID_DeTai: '26.KB.04', PhanTramThucTe: 50 }] }, h1);
  kt('C14', 'Lập phiếu tiến độ chọn KA cho đề tài 26.KB.04 → 400 "không thuộc Khoa/Viện đã chọn"', r.s === 400 && /26\.KB\.04 không thuộc Khoa\/Viện đã chọn/.test(tb(r)), mo(r));
  r = await POST('/api/nghiemthu', { ID_KVT: 'KA', DeTai: [{ ID_DeTai: '25.KB.01', DiemTrungBinh: 8 }] }, h1);
  kt('C15', 'Lập phiếu nghiệm thu chọn KA cho đề tài 25.KB.01 → 400 "không thuộc Khoa/Viện đã chọn"', r.s === 400 && /25\.KB\.01 không thuộc Khoa\/Viện đã chọn/.test(tb(r)), mo(r));
  r = await POST('/api/nghiemthu', { DeTai: [{ ID_DeTai: '25.KA.02', DiemTrungBinh: 8 }] }, h1);
  kt('C16', 'Lập phiếu nghiệm thu không chọn Khoa/Viện → 400', r.s === 400 && /Khoa\/Viện/.test(tb(r)), mo(r));

  // Danh sách đề tài có thể nộp lọc theo Khoa/Viện được chọn
  r = await GET('/api/tiendo/detai-co-the-nop?idKVT=KB&dot=1', h1);
  const rKA = await GET('/api/tiendo/detai-co-the-nop?idKVT=KA&dot=1', h1);
  kt('C17', 'Đề tài có thể nộp tiến độ đợt 1: chọn KB → chỉ đề tài KB (có 26.KB.04); chọn KA → chỉ đề tài KA (có 26.KA.04)',
    r.s === 200 && r.b.some((d) => d.ID_DeTai === '26.KB.04') && r.b.every((d) => d.ID_DeTai.includes('.KB.')) &&
    rKA.s === 200 && rKA.b.some((d) => d.ID_DeTai === '26.KA.04') && rKA.b.every((d) => d.ID_DeTai.includes('.KA.')), `KB: ${ma(r.b, 'ID_DeTai')} | KA: ${ma(rKA.b, 'ID_DeTai')}`);
  r = await GET('/api/tiendo/detai-co-the-nop?dot=1', h1);
  const rNT = await GET('/api/nghiemthu/detai-co-the-nop', h1);
  kt('C18', 'Đề tài có thể nộp tiến độ / nghiệm thu mà không chọn Khoa/Viện → 400', r.s === 400 && rNT.s === 400, `${mo(r)} | ${mo(rNT)}`);
  r = await GET('/api/nghiemthu/detai-co-the-nop?idKVT=KA', h1);
  const rNTB = await GET('/api/nghiemthu/detai-co-the-nop?idKVT=KB', h1);
  kt('C19', 'Đề tài đủ điều kiện nghiệm thu: chọn KA → có 25.KA.02, chỉ đề tài KA; chọn KB → không có đề tài KA',
    r.s === 200 && r.b.some((d) => d.ID_DeTai === '25.KA.02') && r.b.every((d) => d.ID_DeTai.includes('.KA.')) && rNTB.s === 200 && rNTB.b.every((d) => !d.ID_DeTai.includes('.KA.')),
    `KA: ${ma(r.b, 'ID_DeTai')} | KB: ${ma(rNTB.b, 'ID_DeTai')}`);

  // Cảnh báo, kiểm tra tại chỗ, báo cáo: toàn Học viện
  r = await DS(`/api/hotro/canhbao?idNamHoc=2026-2027${tatCa}`, h2);
  kt('C20', 'N1: cảnh báo năm 2026-2027 (mọi mức) có đề tài của cả KA và KB',
    r.s === 200 && r.b.some((d) => d.ID_DeTai.includes('.KA.')) && r.b.some((d) => d.ID_DeTai.includes('.KB.')), ma(r.b, 'ID_DeTai'));
  r = await DS('/api/hotro/kiemtra', h1);
  kt('C21', 'N1: xem được danh sách phiếu kiểm tra tại chỗ (có KT-2026-001)', r.s === 200 && r.b.some((k) => k.ID_KiemTra === 'KT-2026-001'), ma(r.b, 'ID_KiemTra'));
  r = await GET('/api/baocao/mb05?idNamHoc=2026-2027', h1);
  kt('C22', 'MB05 do N1 lập: phạm vi "Toàn Học viện", tổng hợp đủ 2 Khoa/Viện và 2 Tiểu đoàn',
    r.s === 200 && r.b.ThongTin.PhamVi === 'Toàn Học viện' && coCa(r.b.TheoKhoa, 'ID_KVT', 'KA', 'KB') && coCa(r.b.TheoDonVi, 'ID_DonVi', 'TD1', 'TD2'), JSON.stringify(r.b).slice(0, 250));
  r = await DS('/api/baocao/mb06?idNamHoc=2026-2027&dot=1', h1);
  kt('C23', 'MB06 đợt 1 do N1 lập: có đề tài của cả KA và KB', r.s === 200 && r.b.some((d) => d.ID_DeTai.startsWith('26.KA.')) && r.b.some((d) => d.ID_DeTai.startsWith('26.KB.')), ma(r.b, 'ID_DeTai'));
  r = await DS('/api/baocao/mb07?idNamHoc=2025-2026', h2);
  kt('C24', 'MB07 2025-2026 do N1 lập: có đề tài của cả KA và KB', r.s === 200 && r.b.some((d) => d.ID_DeTai.startsWith('25.KA.')) && r.b.some((d) => d.ID_DeTai.startsWith('25.KB.')), ma(r.b, 'ID_DeTai'));
  r = await GET('/api/baocao/mb05/csv?idNamHoc=2026-2027', h1);
  const nd = r.tho.toString('utf8');
  kt('C25', 'CSV MB05 do N1 xuất: ghi "Phạm vi: Toàn Học viện", có cả 2 Khoa/Viện và 2 Tiểu đoàn',
    r.s === 200 && nd.includes('Phạm vi: Toàn Học viện') && nd.includes(TEN_KA) && nd.includes(TEN_KB) && nd.includes('Tiểu đoàn 1') && nd.includes('Tiểu đoàn 2'), nd.slice(0, 160));

  // Phiếu đăng ký ghi Tiểu đoàn được chọn và người lập của phiên
  await POST(`/api/dexuat/${pMoi}/thamdinh`, { KetQua: [{ ID_DeTai: deTaiMoi, KetLuanThamDinh: 'Dat' }] }, ql);
  r = await POST('/api/dangky', { ID_DonVi: 'TD1', DeTai: [{ ID_DeTai: deTaiMoi, HocVien: 'HV260108 - Phùng Văn Kiên', DiemTBNH: 7.5 }] }, h2);
  const ctDK = r.s === 200 ? await GET(`/api/dangky/${r.b.ID_PhieuDK}`, h1) : r;
  kt('C26', `BP1 chọn Tiểu đoàn 1 khi lập phiếu đăng ký ${deTaiMoi} → phiếu ghi TD1, người lập là người của phiên`,
    r.s === 200 && ctDK.b.Phieu?.ID_DonVi === 'TD1' && ctDK.b.Phieu?.TenDonVi === 'Tiểu đoàn 1' && ctDK.b.Phieu?.TenNguoiDung === 'Thượng úy Đỗ Thị Lan Anh',
    `${mo(r)} → ${JSON.stringify(ctDK.b?.Phieu ?? ctDK.b).slice(0, 200)}`);
}

// ---------------------------------------------------------------------
// D. Toàn vẹn nghiệp vụ & dữ liệu biên
// ---------------------------------------------------------------------
async function nhomD() {
  nhom('D');
  // BP1: h1 = bp1.hanhchinh, h2 = bp1.troly2; Khoa/Tiểu đoàn gửi hồ sơ chọn trong thân yêu cầu
  const h1 = await dangNhap('bp1.hanhchinh'), h2 = await dangNhap('bp1.troly2'), ql = await dangNhap('bp2.thamdinh');
  const dx = (ds, nam = '2026-2027', kvt = 'KA') => POST('/api/dexuat', { ID_KVT: kvt, ID_NamHoc: nam, DeTai: ds }, h1);
  const dk = (ma, hocVien, diem, donVi = 'TD2', t = h1) => POST('/api/dangky', { ID_DonVi: donVi, DeTai: [{ ID_DeTai: ma, HocVien: hocVien, DiemTBNH: diem }] }, t);

  // Đề xuất
  let r = await dx([{ TenDeTai: 'Đề tài thử R2', CanBoHD: 'TS Nguyễn Văn Minh' }]);
  kt('D01', 'R2: TS Nguyễn Văn Minh đã đủ 3 đề tài, đề xuất thêm 1 → 400 R2', r.s === 400 && /^R2/.test(tb(r)), mo(r));
  r = await dx([1, 2, 3, 4].map((i) => ({ TenDeTai: `Đề tài thử R2 trong phiếu ${i}`, CanBoHD: 'Cán bộ hướng dẫn A9' })));
  kt('D02', 'R2: một phiếu có 4 đề tài cùng một cán bộ mới (0 + 4 > 3) → 400 R2', r.s === 400 && /^R2/.test(tb(r)), mo(r));
  r = await dx([{ TenDeTai: '   ', CanBoHD: 'Cán bộ hướng dẫn A7' }]);
  kt('D03', 'Tên đề tài trống (chỉ khoảng trắng) → 400', r.s === 400, mo(r));
  r = await dx([{ TenDeTai: 'Đề tài thử độ dài '.padEnd(251, 'x'), CanBoHD: 'Cán bộ hướng dẫn A7' }]);
  kt('D04', 'Tên đề tài 251 ký tự → 400 vượt quá 250', r.s === 400 && /250/.test(tb(r)), mo(r));
  r = await dx([{ TenDeTai: 'Đề tài thử độ dài '.padEnd(250, 'y'), CanBoHD: 'Cán bộ hướng dẫn A7' }]);
  kt('D05', 'Tên đề tài đúng 250 ký tự (biên trên) → 200', r.s === 200, mo(r));
  r = await dx([{ TenDeTai: 'Đề tài thử cán bộ trống', CanBoHD: '' }]);
  kt('D06', 'Cán bộ hướng dẫn trống → 400', r.s === 400, mo(r));
  r = await dx([{ TenDeTai: 'Đề tài trùng trong phiếu', CanBoHD: 'Cán bộ hướng dẫn A7' }, { TenDeTai: 'đề tài TRÙNG trong phiếu', CanBoHD: 'Cán bộ hướng dẫn A7' }]);
  kt('D07', 'Hai đề tài trùng tên trong một phiếu (khác hoa/thường) → 400', r.s === 400 && /lặp/.test(tb(r)), mo(r));
  r = await dx([{ TenDeTai: 'Xây dựng hệ thống quản lý trang thiết bị phòng thí nghiệm trên nền tảng web', CanBoHD: 'Cán bộ hướng dẫn A7' }]);
  kt('D08', 'Trùng tên đề tài đã đề xuất trong năm học (tên của 26.KA.01) → 409', r.s === 409, mo(r));
  r = await dx([{ TenDeTai: 'Đề tài thử quá hạn', CanBoHD: 'Cán bộ hướng dẫn A7' }], '2025-2026');
  kt('D09', 'R1: đề xuất vào năm học đã quá hạn đề xuất (2025-2026) → 400 R1', r.s === 400 && /^R1/.test(tb(r)), mo(r));
  r = await dx([{ TenDeTai: 'Đề tài thử năm sai', CanBoHD: 'Cán bộ hướng dẫn A7' }], '2099-2100');
  kt('D10', 'Năm học không tồn tại → 400', r.s === 400, mo(r));

  // Đăng ký
  r = await dk('26.KA.06', 'HV260209 - Cao Tiến Lực', 6.99);
  kt('D11', 'R4: điểm TBNH 6,99 (< 7,00) → 400 R4', r.s === 400 && /^R4/.test(tb(r)), mo(r));
  r = await dk('26.KA.06', 'HV260209 - Cao Tiến Lực', 10.01);
  kt('D12', 'Điểm TBNH 10,01 (> 10) → 400', r.s === 400, mo(r));
  r = await dk('26.KA.06', 'HV260209 - Cao Tiến Lực', -1);
  kt('D13', 'Điểm TBNH âm → 400', r.s === 400, mo(r));
  r = await dk('26.KA.06', 'HV260209 - Cao Tiến Lực', 7.555);
  kt('D14', 'Điểm TBNH có 3 chữ số thập phân → 400', r.s === 400, mo(r));
  r = await dk('26.KA.06', 'HV1 - A, HV2 - B, HV3 - C, HV4 - D', 8);
  kt('D15', 'R3: 4 học viên (> 3) → 400 R3', r.s === 400 && /^R3/.test(tb(r)), mo(r));
  r = await dk('26.KA.06', 'HV260209 Học viên thiếu gạch', 8);
  kt('D16', 'Học viên sai định dạng "MaHV - HoTen" → 400', r.s === 400, mo(r));
  r = await dk('26.KA.06', 'HV1 - A, hv1 - B', 8);
  kt('D17', 'Mã học viên lặp trong danh sách → 400', r.s === 400, mo(r));
  r = await dk('26.KA.01', 'HV260209 - Cao Tiến Lực', 8);
  kt('D18', 'Đăng ký trùng đề tài đã có đăng ký Đạt → 409', r.s === 409, mo(r));
  r = await dk('26.KB.07', 'HV260209 - Cao Tiến Lực', 8);
  kt('D19', 'R6: đăng ký đề tài có đề xuất chưa thẩm định → 400 R6', r.s === 400 && /^R6/.test(tb(r)), mo(r));
  r = await dk('26.KA.05', 'HV260209 - Cao Tiến Lực', 8);
  kt('D20', 'R6: đăng ký đề tài có đề xuất Không đạt → 400 R6', r.s === 400 && /^R6/.test(tb(r)), mo(r));
  r = await dk('25.KA.01', 'HV260209 - Cao Tiến Lực', 8);
  kt('D21', 'R1: đăng ký đề tài của năm học đã quá hạn đăng ký → 400 R1', r.s === 400 && /^R1/.test(tb(r)), mo(r));
  r = await POST('/api/dangky', { ID_DonVi: 'TD2', DeTai: [{ ID_DeTai: '26.KA.06', HocVien: 'HV1 - A', DiemTBNH: 8 }, { ID_DeTai: '26.KA.06', HocVien: 'HV2 - B', DiemTBNH: 8 }] }, h1);
  kt('D22', 'Một đề tài lặp 2 lần trong phiếu đăng ký → 400', r.s === 400 && /lặp/.test(tb(r)), mo(r));
  r = await dk('26.KA.06', 'HV260209 - Cao Tiến Lực', 7.00);
  kt('D23', 'Điểm TBNH đúng 7,00 (biên dưới) → 200', r.s === 200, mo(r));
  const r2 = await dk('26.KA.06', 'HV260108 - Phùng Văn Kiên', 8, 'TD1', h2);
  kt('D24', 'Đăng ký (cho Tiểu đoàn 1) đề tài đang có đăng ký chờ thẩm định của Tiểu đoàn 2 → 409', r2.s === 409, mo(r2));
  r = await POST('/api/dangky/DK-2025-001/capnhat', {}, ql);
  kt('D25', 'Cập nhật đăng ký khi không còn đề tài Đạt chưa có kế hoạch → 409', r.s === 409, mo(r));

  // Tiến độ
  const td = (dot, ma, pt, kvt = 'KB') => POST('/api/tiendo', { ID_KVT: kvt, Dot: dot, DeTai: [{ ID_DeTai: ma, PhanTramThucTe: pt }] }, h2);
  r = await td(1, '26.KB.04', 100.01);
  kt('D26', 'Phần trăm thực tế 100,01 (> 100) → 400', r.s === 400, mo(r));
  r = await td(1, '26.KB.04', -0.5);
  kt('D27', 'Phần trăm thực tế âm → 400', r.s === 400, mo(r));
  r = await td(3, '26.KB.04', 50);
  kt('D28', 'Đợt tiến độ = 3 → 400', r.s === 400, mo(r));
  r = await td(1, '26.KB.03', 50);
  kt('D29', 'Tiến độ cho đề tài chưa cập nhật đăng ký (chưa có kế hoạch) → 400', r.s === 400 && /kế hoạch/.test(tb(r)), mo(r));
  r = await td(1, '26.KA.01', 70, 'KA');
  kt('D30', 'Nộp lại tiến độ đợt 1 khi đợt 1 đã Đạt → 409', r.s === 409, mo(r));

  // Thẩm định: không ghi đè
  r = await POST('/api/dexuat/DX-2026-001/thamdinh', { KetQua: [{ ID_DeTai: '26.KA.01', KetLuanThamDinh: 'KhongDat' }] }, ql);
  kt('D31', 'Thẩm định lại dòng đã kết luận → 409, không ghi đè', r.s === 409 && /ghi đè/.test(tb(r)), mo(r));
  r = await GET('/api/dexuat/DX-2026-001', ql);
  kt('D32', 'Sau D31, kết luận của 26.KA.01 vẫn là Đạt', r.b.ChiTiet?.find((c) => c.ID_DeTai === '26.KA.01')?.KetLuanThamDinh === 'Dat', JSON.stringify(r.b).slice(0, 200));
  r = await POST('/api/dexuat/DX-2026-003/thamdinh', { KetQua: [{ ID_DeTai: '26.KB.07', KetLuanThamDinh: 'TamDuyet' }] }, ql);
  kt('D33', 'Kết luận thẩm định ngoài miền (chỉ Dat/KhongDat) → 400', r.s === 400, mo(r));
  r = await POST('/api/dexuat/DX-2026-003/thamdinh', { KetQua: [{ ID_DeTai: '26.KA.01', KetLuanThamDinh: 'Dat' }] }, ql);
  kt('D34', 'Thẩm định đề tài không thuộc phiếu → 400', r.s === 400, mo(r));
  r = await POST('/api/dexuat/DX-2026-999/thamdinh', { KetQua: [{ ID_DeTai: '26.KB.07', KetLuanThamDinh: 'Dat' }] }, ql);
  kt('D35', 'Thẩm định phiếu không tồn tại → 404', r.s === 404, mo(r));

  // Nghiệm thu: thiếu đợt và R9
  const ma = await chuanBiDeTai({ tkN1: h1, tkN2: ql, idKVT: 'KA', idDonVi: 'TD1', ten: 'Đề tài thử nghiệm thu R9', canBo: 'Cán bộ hướng dẫn A6', hocVien: 'HV260120 - Tạ Quang Dũng', soDotDat: 1 });
  const nt = (ds) => POST('/api/nghiemthu', { ID_KVT: 'KA', DeTai: ds }, h1);
  r = await nt([{ ID_DeTai: ma, DiemTrungBinh: 8 }]);
  kt('D36', `Nghiệm thu đề tài mới chỉ Đạt tiến độ đợt 1 (${ma}) → 400 thiếu đợt 2`, r.s === 400 && /thiếu đợt 2/.test(tb(r)), mo(r));
  r = await nt([{ ID_DeTai: '26.KA.04', DiemTrungBinh: 8 }]);
  kt('D37', 'Nghiệm thu đề tài chưa có tiến độ Đạt nào → 400 thiếu đợt 1, 2', r.s === 400 && /thiếu đợt 1, 2/.test(tb(r)), mo(r));
  const td2 = await td(2, ma, 100, 'KA');
  await POST(`/api/tiendo/${td2.b.ID_PhieuTD}/thamdinh`, { KetQua: [{ ID_DeTai: ma, KetLuanThamDinh: 'Dat' }] }, ql);
  r = await nt([{ ID_DeTai: ma, DiemTrungBinh: 10.5 }]);
  kt('D38', 'Điểm nghiệm thu 10,5 (> 10) → 400', r.s === 400, mo(r));
  r = await nt([{ ID_DeTai: ma }]);
  kt('D39', 'Thiếu điểm nghiệm thu → 400', r.s === 400, mo(r));
  r = await nt([{ ID_DeTai: ma, DiemTrungBinh: 4.99, KetQuaNghiemThu: 'Thử R9' }]);
  const pNT = r.b?.ID_PhieuNT;
  kt('D40', 'Nghiệm thu điểm 4,99 → 200, API xếp loại "Không đạt"', r.s === 200 && r.b.DeTai?.[0]?.XepLoai === 'Không đạt', mo(r));
  r = await POST(`/api/nghiemthu/${pNT}/thamdinh`, { KetQua: [{ ID_DeTai: ma, KetLuanThamDinh: 'Dat' }] }, ql);
  kt('D41', 'R9: thẩm định Đạt khi điểm < 5 → 400 R9', r.s === 400 && /^R9/.test(tb(r)), mo(r));
  r = await POST(`/api/nghiemthu/${pNT}/thamdinh`, { KetQua: [{ ID_DeTai: ma, KetLuanThamDinh: 'KhongDat', NhanXetThamDinh: 'Điểm dưới 5' }] }, ql);
  kt('D42', 'R9: kết luận Không đạt cho điểm < 5 → 200', r.s === 200, mo(r));
  r = await POST(`/api/nghiemthu/${pNT}/thamdinh`, { KetQua: [{ ID_DeTai: ma, KetLuanThamDinh: 'KhongDat' }] }, ql);
  kt('D43', 'Thẩm định lại phiếu nghiệm thu đã kết luận → 409', r.s === 409, mo(r));

  // Kiểm tra tại chỗ
  const mai = new Date(); mai.setDate(mai.getDate() + 1);
  r = await POST('/api/hotro/kiemtra', { ID_DeTai: '26.KA.04', Dot: 1, NgayKiemTra: ngayISO(mai) }, ql);
  kt('D44', 'Mở phiếu kiểm tra với ngày sau hôm nay → 400', r.s === 400, mo(r));
  r = await POST('/api/hotro/kiemtra', { ID_DeTai: '26.KB.03', Dot: 1 }, ql);
  kt('D45', 'Mở phiếu kiểm tra cho đề tài chưa có kế hoạch → 400', r.s === 400, mo(r));
  r = await POST('/api/hotro/kiemtra', { ID_DeTai: '26.KA.04', Dot: 1 }, ql);
  const kt1 = r.b?.ID_KiemTra;
  const rLai = await POST('/api/hotro/kiemtra', { ID_DeTai: '26.KA.04', Dot: 2 }, ql);
  kt('D46', 'Mở phiếu kiểm tra thứ 2 khi đề tài còn phiếu chưa kết luận → 409', r.s === 200 && rLai.s === 409, `${mo(r)} | ${mo(rLai)}`);
  r = await PUT(`/api/hotro/kiemtra/${kt1}/ketluan`, { PhanTramKiemTra: 30, KetLuan: 'Thử', KienNghi: 'Tạm dừng' }, ql);
  kt('D47', 'Kiến nghị ngoài miền (Tiếp tục/Điều chỉnh/Dừng) → 400', r.s === 400, mo(r));
  r = await PUT(`/api/hotro/kiemtra/${kt1}/ketluan`, { PhanTramKiemTra: 130, KetLuan: 'Thử', KienNghi: 'Dừng' }, ql);
  kt('D48', 'Phần trăm kiểm tra 130 → 400', r.s === 400, mo(r));
  r = await PUT(`/api/hotro/kiemtra/${kt1}/ketluan`, { PhanTramKiemTra: 30, KetLuan: 'Khối lượng thấp', KienNghi: 'Điều chỉnh' }, ql);
  const rLai2 = await PUT(`/api/hotro/kiemtra/${kt1}/ketluan`, { PhanTramKiemTra: 40, KetLuan: 'Ghi đè', KienNghi: 'Tiếp tục' }, ql);
  kt('D49', 'Ghi kết luận → 200; ghi lần 2 → 409 (không ghi đè)', r.s === 200 && rLai2.s === 409, `${mo(r)} | ${mo(rLai2)}`);
  r = await POST('/api/hotro/kiemtra', { ID_DeTai: '26.KA.04', Dot: 1 }, ql);
  kt('D50', 'Sau khi kết luận, mở phiếu kiểm tra mới cho đề tài → 200', r.s === 200, mo(r));
}

// ---------------------------------------------------------------------
// E. Quản trị & nhật ký
// ---------------------------------------------------------------------
async function nhomE() {
  nhom('E');
  const qt = await dangNhap('quantri');
  const tao = (o) => POST('/api/quantri/taikhoan', { MatKhau: MK, HoTen: 'Tài khoản kiểm thử', ID_Nhom: 'N1', ...o }, qt);
  let r = await tao({ TenDangNhap: 'bp1.hanhchinh' });
  kt('E01', 'Tạo tài khoản trùng tên đăng nhập → 409', r.s === 409, mo(r));
  r = await tao({ TenDangNhap: 'kiemthu.e02', MatKhau: '12345' });
  kt('E02', 'Mật khẩu < 6 ký tự → 400', r.s === 400, mo(r));
  r = await tao({ TenDangNhap: 'kiểm.thử' });
  kt('E03', 'Tên đăng nhập có dấu → 400', r.s === 400, mo(r));
  r = await tao({ TenDangNhap: 'kiemthu.e04', HoTen: '  ' });
  kt('E04', 'Họ tên trống → 400', r.s === 400, mo(r));
  r = await tao({ TenDangNhap: 'kiemthu.e05', ID_Nhom: 'N4' });
  kt('E05', 'Nhóm ngoài N1/N2/N3 → 400', r.s === 400, mo(r));
  r = await tao({ TenDangNhap: 'kiemthu.moi' });
  const idMoi = r.b?.ID_NguoiDung;
  const dn = await POST('/api/xacthuc/dangnhap', { TenDangNhap: 'kiemthu.moi', MatKhau: MK });
  kt('E06', 'Tạo tài khoản N1 hợp lệ (không gán Khoa/Đơn vị) → 200, đăng nhập được với nhóm N1',
    r.s === 200 && dn.s === 200 && dn.b.NguoiDung.ID_Nhom === 'N1', `${mo(r)} | ${mo(dn)}`);
  const bc = await GET('/api/baocao/mb05?idNamHoc=2026-2027', dn.b?.Token);
  const qtr = await GET('/api/quantri/taikhoan', dn.b?.Token);
  kt('E07', 'Tài khoản N1 mới: xem báo cáo toàn Học viện → 200, gọi API quản trị → 403', bc.s === 200 && bc.b.ThongTin?.PhamVi === 'Toàn Học viện' && qtr.s === 403, `${bc.s} | ${qtr.s}`);

  r = await DS('/api/quantri/taikhoan', qt);
  const idQT = r.b.find((t) => t.TenDangNhap === 'quantri').ID_NguoiDung;
  r = await POST(`/api/quantri/taikhoan/${idQT}/khoa`, {}, qt);
  kt('E08', 'Quản trị tự khóa chính mình → 400', r.s === 400, mo(r));
  r = await PUT(`/api/quantri/taikhoan/${idQT}/nhom`, { ID_Nhom: 'N2' }, qt);
  kt('E09', 'Quản trị tự đổi nhóm của chính mình → 400', r.s === 400, mo(r));
  r = await POST(`/api/quantri/taikhoan/${idMoi}/mokhoa`, {}, qt);
  kt('E10', 'Mở khóa tài khoản đang không bị khóa → 409', r.s === 409, mo(r));
  r = await POST(`/api/quantri/taikhoan/${idMoi}/datlaimatkhau`, { MatKhauMoi: 'abc' }, qt);
  kt('E11', 'Đặt lại mật khẩu < 6 ký tự → 400', r.s === 400, mo(r));
  r = await PUT(`/api/quantri/taikhoan/${idMoi}/nhom`, { ID_Nhom: 'N2' }, qt);
  const lapSauDoi = await POST('/api/dexuat', { ID_KVT: 'KA', ID_NamHoc: '2026-2027', DeTai: [{ TenDeTai: 'Thử sau đổi nhóm', CanBoHD: 'Cán bộ thử' }] }, dn.b?.Token);
  kt('E12', 'Đổi nhóm N1 → N2: token cấp trước khi đổi bị áp nhóm mới ngay (lập phiếu đề xuất → 403)', r.s === 200 && lapSauDoi.s === 403, `${mo(r)} | ${mo(lapSauDoi)}`);
  r = await PUT(`/api/quantri/taikhoan/${idMoi}/nhom`, { ID_Nhom: 'N3' }, qt);
  const qtrSau = await GET('/api/quantri/taikhoan', dn.b?.Token);
  kt('E13', 'Đổi nhóm N2 → N3: cùng token gọi API quản trị → 200 ngay', r.s === 200 && qtrSau.s === 200, `${mo(r)} | ${qtrSau.s}`);
  r = await PUT(`/api/quantri/taikhoan/${idMoi}`, { HoTen: 'Tài khoản kiểm thử đã sửa', ChucVu: 'Trợ lý kiểm thử' }, qt);
  const ds = await DS('/api/quantri/taikhoan', qt);
  const tkSua = Array.isArray(ds.b) ? ds.b.find((t) => t.ID_NguoiDung === idMoi) : null;
  kt('E14', 'Sửa họ tên, chức vụ → 200; danh sách tài khoản không còn cột phạm vi (ID_KVT, ID_DonVi, PhamVi)',
    r.s === 200 && tkSua?.HoTen === 'Tài khoản kiểm thử đã sửa' && !('ID_KVT' in tkSua) && !('ID_DonVi' in tkSua) && !('PhamVi' in tkSua), `${mo(r)} | ${JSON.stringify(tkSua)}`);

  r = await POST('/api/quantri/khoa', { ID_KVT: 'KA', TenKVT: 'Khoa trùng mã' }, qt);
  kt('E15', 'Thêm khoa trùng mã → 409', r.s === 409, mo(r));
  r = await DEL('/api/quantri/khoa/KA', qt);
  kt('E16', 'Xóa khoa đang được tham chiếu → 409', r.s === 409, mo(r));
  r = await POST('/api/quantri/donvi', { ID_DonVi: 'TD9', TenDonVi: 'Đơn vị kiểm thử' }, qt);
  const xoa = await DEL('/api/quantri/donvi/TD9', qt);
  kt('E17', 'Thêm rồi xóa đơn vị chưa được tham chiếu → 200', r.s === 200 && xoa.s === 200, `${mo(r)} | ${mo(xoa)}`);
  r = await PUT('/api/quantri/cauhinh-nhatky/SoNgayLuu', { GiaTri: '-5' }, qt);
  const r2 = await PUT('/api/quantri/cauhinh-nhatky/GhiTruyXuat', { GiaTri: '2' }, qt);
  kt('E18', 'Cấu hình nhật ký ngoài miền (SoNgayLuu âm, GhiTruyXuat = 2) → 400', r.s === 400 && r2.s === 400, `${mo(r)} | ${mo(r2)}`);

  // Nhật ký có ghi
  const nk = async (o) => (await GET(`/api/quantri/nhatky${qs({ ...o, kichThuoc: 50 })}`, qt)).b;
  let n = await nk({ maChucNang: '03.00.04', hanhDong: 'Thêm', ketQua: 'Thành công' });
  kt('E19', 'Nhật ký ghi tạo tài khoản thành công (03.00.04, Thêm, Thành công)', n.tongSo >= 1 && n.danhSach.some((d) => /kiemthu\.moi/.test(JSON.stringify(d))), JSON.stringify(n).slice(0, 250));
  n = await nk({ maChucNang: '03.00.04', ketQua: 'Thất bại' });
  kt('E20', 'Nhật ký ghi cả thao tác bị từ chối (tạo tài khoản lỗi → Thất bại)', n.tongSo >= 1, JSON.stringify(n).slice(0, 250));
  n = await nk({ maChucNang: '03.00.01', hanhDong: 'Đăng nhập', ketQua: 'Thất bại' });
  kt('E21', 'Nhật ký ghi đăng nhập thất bại (03.00.01)', n.tongSo >= 1, JSON.stringify(n).slice(0, 250));
  n = await nk({ maChucNang: '01.01.01', ketQua: 'Thất bại' });
  kt('E22', 'Nhật ký ghi lập phiếu đề xuất bị từ chối (R2…) là Thất bại', n.tongSo >= 1 && n.danhSach.some((d) => /R2/.test(JSON.stringify(d))), JSON.stringify(n).slice(0, 250));
  n = await nk({ maChucNang: '03.00.07' });
  kt('E23', 'Nhật ký ghi khóa/mở khóa tài khoản (03.00.07)', n.tongSo >= 1, JSON.stringify(n).slice(0, 250));

  const truoc = demNhatKy();
  const s1 = sql("UPDATE dbo.NHATKY SET KetQua = N'Đã sửa' WHERE ID_NhatKy = (SELECT MAX(ID_NhatKy) FROM dbo.NHATKY);", false);
  const s2 = sql('DELETE FROM dbo.NHATKY WHERE ID_NhatKy = (SELECT MAX(ID_NhatKy) FROM dbo.NHATKY);', false);
  const sau = demNhatKy();
  const daSua = sql("SELECT COUNT(*) FROM dbo.NHATKY WHERE KetQua = N'Đã sửa';").ra.trim();
  kt('E24', 'Trigger chặn UPDATE trên NHATKY (sqlcmd báo lỗi, không dòng nào bị sửa)', /chỉ được ghi thêm/.test(s1.ra) && daSua === '0', `${s1.ra.split('\n').pop()} | đã sửa: ${daSua}`);
  kt('E25', 'Trigger chặn DELETE trên NHATKY (số dòng không đổi)', /chỉ được ghi thêm/.test(s2.ra) && truoc === sau && truoc > 0, `${s2.ra.split('\n').pop()} | ${truoc} → ${sau}`);
  r = await GET('/api/quantri/nhatky?trang=0', qt);
  kt('E26', 'Xem nhật ký với số trang 0 → 400', r.s === 400, mo(r));
}

// ---------------------------------------------------------------------
// F. Báo cáo MB05 / MB06 / MB07 & CSV
// ---------------------------------------------------------------------
async function nhomF() {
  nhom('F');
  const ql = await dangNhap('bp2.thamdinh');
  let r = await GET('/api/baocao/mb05?idNamHoc=2026-2027', ql);
  kt('F01', 'MB05: 200, mẫu MB05, năm học 2026-2027, phạm vi Toàn Học viện', r.s === 200 && r.b.ThongTin.MauBieu === 'MB05' && r.b.ThongTin.ID_NamHoc === '2026-2027' && r.b.ThongTin.PhamVi === 'Toàn Học viện', JSON.stringify(r.b.ThongTin ?? r.b));
  kt('F02', 'MB05: tổng "đề tài đề xuất" theo khoa = tổng số dòng danh sách (tongSo, tính trên toàn tập)', tongCot(r.b.TheoKhoa, 'SoDeTaiDeXuat') === r.b.tongSo,
    `${tongCot(r.b.TheoKhoa, 'SoDeTaiDeXuat')} vs ${r.b.tongSo}`);
  kt('F03', 'MB05: tổng "đề tài đăng ký" theo khoa = tổng theo đơn vị', tongCot(r.b.TheoKhoa, 'SoDeTaiDangKy') === tongCot(r.b.TheoDonVi, 'SoDeTaiDangKy'),
    `${tongCot(r.b.TheoKhoa, 'SoDeTaiDangKy')} vs ${tongCot(r.b.TheoDonVi, 'SoDeTaiDangKy')}`);
  r = await GET('/api/baocao/mb06?idNamHoc=2026-2027&dot=1&kichThuoc=100', ql);
  const dsDo = r.b.danhSach?.filter((d) => d.MucCanhBao === 'Đỏ').map((d) => d.ID_DeTai) ?? [];
  kt('F04', 'MB06 đợt 1: 26.KA.02 và 26.KA.04 ở mức Đỏ; số Đỏ theo khoa khớp danh sách',
    r.s === 200 && dsDo.includes('26.KA.02') && dsDo.includes('26.KA.04') && tongCot(r.b.TheoKhoa, 'SoDo') === dsDo.length, `${dsDo.join(',')} | SoDo=${tongCot(r.b.TheoKhoa, 'SoDo')}`);
  kt('F05', 'MB06: số "đã nộp" và số "có kế hoạch" theo khoa khớp danh sách chi tiết',
    tongCot(r.b.TheoKhoa, 'SoDaNop') === r.b.danhSach?.filter((d) => d.ID_PhieuTD).length && tongCot(r.b.TheoKhoa, 'SoDeTaiCoKeHoach') === r.b.tongSo,
    `${tongCot(r.b.TheoKhoa, 'SoDaNop')}/${r.b.danhSach?.filter((d) => d.ID_PhieuTD).length} ; ${tongCot(r.b.TheoKhoa, 'SoDeTaiCoKeHoach')}/${r.b.tongSo}`);
  r = await GET('/api/baocao/mb06?idNamHoc=2026-2027', ql);
  kt('F06', 'MB06 thiếu đợt → 400', r.s === 400, mo(r));
  r = await GET('/api/baocao/mb07?idNamHoc=2025-2026', ql);
  const tk = (c) => tongCot(r.b.TheoKhoa, c);
  kt('F07', 'MB07 2025-2026: 3 đề tài, 2 đã nghiệm thu (1 Giỏi, 1 Không đạt), 1 chờ thẩm định',
    r.s === 200 && tk('SoDeTaiThucHien') === 3 && tk('SoDaNghiemThu') === 2 && tk('SoGioi') === 1 && tk('SoKhongDat') === 1 && tk('SoChoThamDinh') === 1,
    JSON.stringify(r.b.TheoKhoa));
  r = await GET('/api/baocao/mb05?idNamHoc=2099-2100', ql);
  const r2 = await GET('/api/baocao/mb05', ql);
  kt('F08', 'Báo cáo với năm học không tồn tại / bỏ trống năm học → 400', r.s === 400 && r2.s === 400, `${mo(r)} | ${mo(r2)}`);

  for (const [ma, mau, ts] of [['F09', 'mb05', 'idNamHoc=2026-2027'], ['F10', 'mb06', 'idNamHoc=2026-2027&dot=1'], ['F11', 'mb07', 'idNamHoc=2025-2026']]) {
    r = await GET(`/api/baocao/${mau}/csv?${ts}`, ql);
    const t = r.tho;
    const vb = t.toString('utf8').replace(/^﻿/, '');
    const dong = vb.split(/\r?\n/).filter((x) => x);
    const sai = dong.filter((x) => !/^"(?:[^"]|"")*"(?:,"(?:[^"]|"")*")*$/.test(x));
    kt(ma, `CSV ${mau.toUpperCase()}: 200, text/csv, BOM UTF-8 (EF BB BF), có tên tệp, mọi dòng là ô trong ngoặc kép phân cách dấu phẩy, tiếng Việt đúng`,
      r.s === 200 && (r.h.get('content-type') ?? '').startsWith('text/csv') && t[0] === 0xef && t[1] === 0xbb && t[2] === 0xbf &&
      /filename/.test(r.h.get('content-disposition') ?? '') && sai.length === 0 && dong[0].includes(mau.toUpperCase()) && /Phạm vi/.test(vb),
      `${r.s} ${r.h.get('content-type')} ${r.h.get('content-disposition')} ${dong.length} dòng; dòng sai: ${sai.slice(0, 2).join(' || ')}`);
  }
  r = await GET('/api/baocao/mb05/csv?idNamHoc=2026-2027', ql);
  const vb = r.tho.toString('utf8');
  kt('F12', 'CSV MB05: số thập phân dùng dấu chấm ("7.85"), không lẫn với dấu phân cách cột', vb.includes('"7.85"') && !vb.includes('"7,85"'), vb.slice(0, 300));
  r = await GET('/api/quantri/nhatky?maChucNang=03.00.12&kichThuoc=5', await dangNhap('quantri'));
  kt('F13', 'Xem/xuất báo cáo được ghi nhật ký (03.00.12)', r.s === 200 && r.b.tongSo >= 1, JSON.stringify(r.b).slice(0, 250));
}

// ---------------------------------------------------------------------
// P. Phân trang các API danh sách: tham số trang (mặc định 1, >= 1), kichThuoc (mặc định 10, 1..100);
//    kết quả { danhSach, tongSo, trang, kichThuoc, tongTrang } — tongSo, tongHop tính trên toàn tập lọc.
//    CSV và API danh mục (dropdown) không phân trang.
// ---------------------------------------------------------------------
async function nhomP() {
  nhom('P');
  const ql = await dangNhap('bp2.thamdinh'), qt = await dangNhap('quantri');
  const ma = (ds, cot) => (ds ?? []).map((x) => x[cot]).join(',');
  const dungDang = (b) => b && Array.isArray(b.danhSach) && ['tongSo', 'trang', 'kichThuoc', 'tongTrang'].every((k) => Number.isInteger(b[k])) &&
    b.tongTrang === Math.ceil(b.tongSo / b.kichThuoc) && b.danhSach.length === Math.max(0, Math.min(b.kichThuoc, b.tongSo - (b.trang - 1) * b.kichThuoc));
  // [đường dẫn, token] của mọi API danh sách có phân trang
  const dsApi = [
    ['/api/dexuat', ql], ['/api/dangky', ql], ['/api/tiendo', ql], ['/api/nghiemthu', ql], ['/api/detai', ql],
    ['/api/hotro/canhbao', ql], ['/api/hotro/kiemtra', ql], ['/api/baocao/mb05?idNamHoc=2026-2027', ql],
    ['/api/baocao/mb06?idNamHoc=2026-2027&dot=1', ql], ['/api/baocao/mb07?idNamHoc=2025-2026', ql],
    ['/api/quantri/taikhoan', qt], ['/api/quantri/phien', qt], ['/api/quantri/nhatky', qt], ['/api/quantri/saoluu', qt]
  ];
  const noi = (u) => (u.includes('?') ? '&' : '?');

  // Mặc định
  const mac = [];
  for (const [u, t] of dsApi) mac.push([u, await GET(u, t)]);
  const saiMac = mac.filter(([, r]) => !(r.s === 200 && dungDang(r.b) && r.b.trang === 1 && r.b.kichThuoc === 10));
  kt('P01', `Không truyền tham số: cả ${dsApi.length} API danh sách trả { danhSach, tongSo, trang = 1, kichThuoc = 10, tongTrang } đúng số dòng`,
    saiMac.length === 0, saiMac.map(([u, r]) => `${u}: ${mo(r).slice(0, 120)}`).join(' | ') || 'đủ');

  // Trang 1 / trang 2 của tra cứu đề tài, tổng số khớp
  const tatCa = await GET('/api/detai?kichThuoc=100', ql);
  const t1 = await GET('/api/detai?kichThuoc=5&trang=1', ql), t2 = await GET('/api/detai?kichThuoc=5&trang=2', ql);
  const ma12 = [...t1.b.danhSach, ...t2.b.danhSach].map((d) => d.ID_DeTai);
  kt('P02', 'Tra cứu đề tài kichThuoc=5: trang 1 và trang 2 mỗi trang 5 dòng, không trùng, nối lại đúng 10 dòng đầu của toàn bộ kết quả',
    dungDang(t1.b) && dungDang(t2.b) && t1.b.danhSach.length === 5 && t2.b.danhSach.length === 5 && new Set(ma12).size === 10 &&
    ma12.join() === tatCa.b.danhSach.slice(0, 10).map((d) => d.ID_DeTai).join(), `T1: ${ma(t1.b.danhSach, 'ID_DeTai')} | T2: ${ma(t2.b.danhSach, 'ID_DeTai')}`);
  const soDeTai = soSql('SELECT COUNT(*) FROM dbo.vw_TrangThaiDeTai;');
  kt('P03', 'Tra cứu đề tài: tongSo = số đề tài trong CSDL, như nhau ở mọi trang và mọi cỡ trang; tongTrang = ⌈tongSo / kichThuoc⌉',
    t1.b.tongSo === soDeTai && t2.b.tongSo === soDeTai && tatCa.b.tongSo === soDeTai && t1.b.tongTrang === Math.ceil(soDeTai / 5) && tatCa.b.danhSach.length === soDeTai,
    `CSDL ${soDeTai}; tongSo ${t1.b.tongSo}/${t2.b.tongSo}/${tatCa.b.tongSo}; tongTrang ${t1.b.tongTrang}`);
  const r1 = await GET('/api/detai?idNamHoc=2026-2027&kichThuoc=1', ql);
  const tongTT = tongCot(r1.b.tongHop?.TheoTrangThai, 'SoDeTai');
  const so2026 = soSql("SELECT COUNT(*) FROM dbo.vw_TrangThaiDeTai WHERE ID_NamHoc = '2026-2027';");
  kt('P04', 'Tra cứu kichThuoc=1: chỉ 1 dòng nhưng tongHop.TheoTrangThai cộng lại = tongSo = số đề tài năm 2026-2027 trong CSDL',
    r1.b.danhSach.length === 1 && tongTT === r1.b.tongSo && r1.b.tongSo === so2026, `danhSach ${r1.b.danhSach?.length}; tổng theo trạng thái ${tongTT}; tongSo ${r1.b.tongSo}; CSDL ${so2026}`);
  const rVuot = await GET(`/api/detai?kichThuoc=10&trang=${Math.ceil(soDeTai / 10) + 1}`, ql);
  kt('P05', 'Trang vượt tongTrang → 200, danhSach rỗng, tongSo giữ nguyên', rVuot.s === 200 && rVuot.b.danhSach.length === 0 && rVuot.b.tongSo === soDeTai, mo(rVuot).slice(0, 150));

  // Tham số sai bị chặn ở mọi API danh sách
  const r0 = await GET('/api/detai?trang=0', ql), rAm = await GET('/api/detai?trang=-1', ql);
  kt('P06', 'trang=0 và trang=-1 → 400, thông báo tiếng Việt nêu tham số trang', r0.s === 400 && rAm.s === 400 && /trang/.test(tb(r0)) && /từ 1/.test(tb(r0)), `${mo(r0)} | ${rAm.s}`);
  const r500 = await GET('/api/detai?kichThuoc=500', ql), r101 = await GET('/api/detai?kichThuoc=101', ql), rK0 = await GET('/api/detai?kichThuoc=0', ql);
  const r100 = await GET('/api/detai?kichThuoc=100', ql), rK1 = await GET('/api/detai?kichThuoc=1', ql);
  kt('P07', 'kichThuoc=500, 101, 0 → 400 (tiếng Việt, nêu khoảng 1–100); biên kichThuoc=1 và 100 → 200',
    r500.s === 400 && r101.s === 400 && rK0.s === 400 && /1–100/.test(tb(r500)) && r100.s === 200 && rK1.s === 200, `${mo(r500)} | ${r101.s},${rK0.s},${r100.s},${rK1.s}`);
  const chan = [];
  for (const [u, t] of dsApi) {
    const a = await GET(`${u}${noi(u)}trang=0`, t), b = await GET(`${u}${noi(u)}kichThuoc=500`, t);
    if (a.s !== 400 || b.s !== 400) chan.push(`${u}: trang=0→${a.s}, kichThuoc=500→${b.s}`);
  }
  kt('P08', `Cả ${dsApi.length} API danh sách chặn trang=0 và kichThuoc=500 → 400`, chan.length === 0, chan.join(' | ') || 'đủ');
  const rChu = await GET('/api/dexuat?kichThuoc=abc', ql);
  kt('P09', 'kichThuoc không phải số (abc) → 400 tiếng Việt', rChu.s === 400 && /kichThuoc/.test(tb(rChu)), mo(rChu));

  // Phiếu, cảnh báo, tài khoản: tongSo và tongHop khớp CSDL (toàn tập lọc, không riêng trang)
  const p1 = await GET('/api/dexuat?kichThuoc=2&trang=1', ql), p2 = await GET('/api/dexuat?kichThuoc=2&trang=2', ql);
  const soPhieu = soSql('SELECT COUNT(*) FROM dbo.PHIEUDEXUAT;');
  const soCho = soSql("SELECT COUNT(*) FROM dbo.CT_PHIEUDEXUAT WHERE KetLuanThamDinh = 'ChoThamDinh';");
  kt('P10', 'Phiếu đề xuất kichThuoc=2: trang 1, 2 không trùng; tongSo = số phiếu trong CSDL; tongHop.SoChoThamDinh = số đề tài chờ thẩm định trong CSDL',
    p1.b.danhSach.length === 2 && p2.b.danhSach.length === 2 && !p2.b.danhSach.some((x) => p1.b.danhSach.some((y) => y.ID_PhieuDX === x.ID_PhieuDX)) &&
    p1.b.tongSo === soPhieu && Number(p1.b.tongHop?.SoChoThamDinh) === soCho && Number(p2.b.tongHop?.SoChoThamDinh) === soCho,
    `T1 ${ma(p1.b.danhSach, 'ID_PhieuDX')} | T2 ${ma(p2.b.danhSach, 'ID_PhieuDX')} | tongSo ${p1.b.tongSo}/${soPhieu} | chờ ${p1.b.tongHop?.SoChoThamDinh}/${soCho}`);
  const cb = await GET('/api/hotro/canhbao?kichThuoc=1&mucCanhBao=Đỏ&mucCanhBao=Vàng&mucCanhBao=Xanh&mucCanhBao=Chưa đến hạn', ql);
  const th = cb.b.tongHop ?? {};
  const soDo = soSql("SELECT COUNT(*) FROM dbo.vw_DoLechTienDo WHERE MucCanhBao = N'Đỏ';");
  kt('P11', 'Cảnh báo kichThuoc=1 (mọi mức): 1 dòng; SoDo + SoVang + SoXanh + SoChuaDenHan = tongSo; SoDo = số dòng Đỏ trong CSDL',
    cb.b.danhSach.length === 1 && th.SoDo + th.SoVang + th.SoXanh + th.SoChuaDenHan === cb.b.tongSo && th.SoDo === soDo, `${JSON.stringify(th)} tongSo=${cb.b.tongSo} CSDL Đỏ=${soDo}`);
  const tk = await GET('/api/quantri/taikhoan?kichThuoc=1', qt);
  const soTk = soSql('SELECT COUNT(*) FROM dbo.TAIKHOAN;'), soKhoa = soSql('SELECT COUNT(*) FROM dbo.TAIKHOAN WHERE BiKhoa = 1;');
  kt('P12', 'Tài khoản kichThuoc=1: tongSo = số tài khoản trong CSDL; tongHop.SoBiKhoa khớp CSDL; có tongHop.SoPhienConHieuLuc',
    tk.b.danhSach.length === 1 && tk.b.tongSo === soTk && tk.b.tongHop?.SoBiKhoa === soKhoa && Number.isInteger(tk.b.tongHop?.SoPhienConHieuLuc),
    `tongSo ${tk.b.tongSo}/${soTk}; ${JSON.stringify(tk.b.tongHop)}; CSDL khóa ${soKhoa}`);
  const n1 = await GET('/api/quantri/nhatky?kichThuoc=5&trang=1', qt), n2 = await GET('/api/quantri/nhatky?kichThuoc=5&trang=2', qt);
  const soNK = demNhatKy();
  const id = [...n1.b.danhSach, ...n2.b.danhSach].map((d) => Number(d.ID_NhatKy));
  kt('P13', 'Nhật ký kichThuoc=5: trang 1, 2 mỗi trang 5 dòng, mã giảm dần liên tục qua 2 trang (mới nhất trước); tongSo = số dòng NHATKY',
    id.length === 10 && id.every((v, i) => i === 0 || v < id[i - 1]) && n1.b.tongSo === soNK, `${id.join(',')} | tongSo ${n1.b.tongSo}/${soNK}`);

  // Báo cáo: bảng tổng hợp tính trên toàn tập; danh sách chi tiết theo trang; CSV xuất toàn bộ
  const b1 = await GET('/api/baocao/mb06?idNamHoc=2026-2027&dot=1&kichThuoc=2&trang=1', ql);
  const b2 = await GET('/api/baocao/mb06?idNamHoc=2026-2027&dot=1&kichThuoc=2&trang=2', ql);
  kt('P14', 'MB06 kichThuoc=2: danh sách chi tiết 2 dòng/trang, trang 2 khác trang 1; TheoKhoa vẫn đủ (tổng "có kế hoạch" = tongSo), giống nhau ở 2 trang',
    b1.b.danhSach.length === 2 && b2.b.danhSach.length === 2 && ma(b1.b.danhSach, 'ID_DeTai') !== ma(b2.b.danhSach, 'ID_DeTai') &&
    tongCot(b1.b.TheoKhoa, 'SoDeTaiCoKeHoach') === b1.b.tongSo && b1.b.tongSo > 2 && JSON.stringify(b1.b.TheoKhoa) === JSON.stringify(b2.b.TheoKhoa),
    `T1 ${ma(b1.b.danhSach, 'ID_DeTai')} | T2 ${ma(b2.b.danhSach, 'ID_DeTai')} | tổng có KH ${tongCot(b1.b.TheoKhoa, 'SoDeTaiCoKeHoach')} / tongSo ${b1.b.tongSo}`);
  const b5 = await DS('/api/baocao/mb05?idNamHoc=2026-2027', ql);
  const csv = await GET('/api/baocao/mb05/csv?idNamHoc=2026-2027&trang=2&kichThuoc=1', ql);
  const vb = csv.tho.toString('utf8');
  const thieu = b5.b.filter((d) => !vb.includes(`"${d.ID_DeTai}"`)).map((d) => d.ID_DeTai);
  kt('P15', `CSV MB05 không phân trang (kể cả khi gửi trang=2&kichThuoc=1): có đủ ${b5.tongSo} đề tài của báo cáo`,
    csv.s === 200 && b5.b.length === b5.tongSo && b5.tongSo > 1 && thieu.length === 0, `thiếu: ${thieu.join(',') || '-'}`);

  // API danh mục (dropdown) giữ nguyên trả mảng đầy đủ
  const dd = [await GET('/api/danhmuc/khoa', ql), await GET('/api/danhmuc/donvi', ql), await GET('/api/danhmuc/namhoc', ql),
    await GET('/api/tiendo/detai-co-the-nop?idKVT=KA&dot=1', await dangNhap('bp1.hanhchinh')), await GET('/api/quantri/nhom', qt)];
  kt('P16', 'API dropdown (danh mục Khoa, Đơn vị, Năm học, đề tài có thể nộp, nhóm quyền) vẫn trả mảng, không phân trang',
    dd.every((r) => r.s === 200 && Array.isArray(r.b)), dd.map((r) => `${r.s}:${Array.isArray(r.b) ? r.b.length : typeof r.b}`).join(' '));
  const kt0 = await GET('/api/hotro/kiemtra?kichThuoc=1', ql);
  const soKT = soSql('SELECT COUNT(*) FROM dbo.KIEMTRATAICHO;');
  kt('P17', 'Kiểm tra tại chỗ kichThuoc=1: tongSo = số phiếu kiểm tra trong CSDL, tongTrang = tongSo', kt0.s === 200 && kt0.b.tongSo === soKT && kt0.b.tongTrang === soKT,
    `tongSo ${kt0.b.tongSo}/${soKT}; tongTrang ${kt0.b.tongTrang}`);
}

// ---------------------------------------------------------------------
// H. Luồng trọn vòng: Đề xuất → Đăng ký → Tiến độ 2 đợt → Nghiệm thu
// ---------------------------------------------------------------------
async function nhomH() {
  nhom('H');
  const h1 = await dangNhap('bp1.hanhchinh'), h2 = await dangNhap('bp1.troly2'), ql = await dangNhap('bp2.thamdinh'), qt = await dangNhap('quantri');
  const trangThai = async (ma) => { const r = await DS(`/api/detai?tuKhoa=${encodeURIComponent(ma)}`, ql); return Array.isArray(r.b) ? r.b.find((d) => d.ID_DeTai === ma)?.TrangThai : mo(r); };

  let r = await POST('/api/dexuat', { ID_KVT: 'KB', ID_NamHoc: '2026-2027', DeTai: [{ TenDeTai: 'Đề tài trọn vòng Khoa VTĐT', CanBoHD: 'Cán bộ hướng dẫn B4', BoMon: 'Kỹ thuật thông tin vô tuyến', MucTieu: 'Kiểm thử luồng trọn vòng' }] }, h1);
  const pDX = r.b?.ID_PhieuDX, ma = r.b?.DeTai?.[0];
  kt('H01', 'BP1 lập phiếu đề xuất cho Khoa VTĐT → 200, mã đề tài dạng 26.KB.nn', r.s === 200 && /^26\.KB\.\d{2}$/.test(ma ?? ''), mo(r));
  let tt = await trangThai(ma);
  kt('H02', 'Trạng thái: Chờ thẩm định đề xuất', tt === 'Chờ thẩm định đề xuất', tt);
  r = await POST(`/api/dexuat/${pDX}/thamdinh`, { KetQua: [{ ID_DeTai: ma, KetLuanThamDinh: 'Dat', NhanXetThamDinh: 'Đồng ý' }] }, ql);
  tt = await trangThai(ma);
  kt('H03', 'BP2 thẩm định đề xuất Đạt → trạng thái Đã duyệt (trong danh mục)', r.s === 200 && tt === 'Đã duyệt (trong danh mục)', `${mo(r)} | ${tt}`);
  r = await GET('/api/dangky/detai-co-the-dang-ky?idNamHoc=2026-2027', h2);
  kt('H04', 'Đề tài xuất hiện trong danh sách có thể đăng ký', Array.isArray(r.b) && r.b.some((d) => d.ID_DeTai === ma), mo(r).slice(0, 200));

  r = await POST('/api/dangky', { ID_DonVi: 'TD2', DeTai: [{ ID_DeTai: ma, HocVien: 'HV260210 - Dương Văn Hậu, HV260211 - Nghiêm Xuân Bách', DiemTBNH: 8.2 }] }, h2);
  const pDK = r.b?.ID_PhieuDK;
  tt = await trangThai(ma);
  kt('H05', 'BP1 lập phiếu đăng ký cho Tiểu đoàn 2 (2 học viên, điểm 8,20) → 200; trạng thái Chờ thẩm định đăng ký', r.s === 200 && tt === 'Chờ thẩm định đăng ký', `${mo(r)} | ${tt}`);
  r = await POST(`/api/dangky/${pDK}/thamdinh`, { KetQua: [{ ID_DeTai: ma, KetLuanThamDinh: 'Dat' }] }, ql);
  tt = await trangThai(ma);
  kt('H06', 'Thẩm định đăng ký Đạt → trạng thái Đăng ký đạt - chờ cập nhật', r.s === 200 && tt === 'Đăng ký đạt - chờ cập nhật', `${mo(r)} | ${tt}`);
  r = await POST(`/api/dangky/${pDK}/capnhat`, {}, ql);
  tt = await trangThai(ma);
  kt('H07', 'Cập nhật đăng ký → sinh 2 dòng kế hoạch; trạng thái Đang thực hiện', r.s === 200 && tt === 'Đang thực hiện', `${mo(r)} | ${tt}`);
  r = await GET(`/api/detai/${ma}`, ql);
  const kh = r.b.KeHoachTienDo ?? [];
  kt('H08', 'Kế hoạch theo tham số năm học: đợt 1 hạn 20/12/2026 – 60%, đợt 2 hạn 31/03/2027 – 100%',
    kh.length === 2 && String(kh[0].HanNop).startsWith('2026-12-20') && Number(kh[0].PhanTramKeHoach) === 60 && String(kh[1].HanNop).startsWith('2027-03-31') && Number(kh[1].PhanTramKeHoach) === 100, JSON.stringify(kh));
  r = await DS(`/api/hotro/canhbao?idNamHoc=2026-2027&mucCanhBao=${encodeURIComponent('Chưa đến hạn')}`, ql);
  kt('H09', 'Hỗ trợ quyết định: đề tài mới ở mức "Chưa đến hạn" (đợt 1)', Array.isArray(r.b) && r.b.some((d) => d.ID_DeTai === ma && d.Dot === 1), mo(r).slice(0, 250));

  r = await GET('/api/tiendo/detai-co-the-nop?idKVT=KB&dot=1', h1);
  kt('H10', 'Đề tài xuất hiện trong danh sách có thể nộp tiến độ đợt 1 khi chọn Khoa VTĐT', Array.isArray(r.b) && r.b.some((d) => d.ID_DeTai === ma), mo(r).slice(0, 200));
  r = await POST('/api/tiendo', { ID_KVT: 'KB', Dot: 1, DeTai: [{ ID_DeTai: ma, PhanTramThucTe: 65, KetQuaTienDo: 'Hoàn thành tổng quan' }] }, h1);
  const pTD1 = r.b?.ID_PhieuTD;
  tt = await trangThai(ma);
  kt('H11', 'BP1 lập phiếu tiến độ đợt 1 (Khoa VTĐT) (65%) → trạng thái Chờ thẩm định tiến độ đợt 1', r.s === 200 && tt === 'Chờ thẩm định tiến độ đợt 1', `${mo(r)} | ${tt}`);
  r = await DS(`/api/hotro/canhbao?idNamHoc=2026-2027&dot=1&mucCanhBao=Xanh`, ql);
  kt('H12', 'Tiến độ 65% ≥ kế hoạch 60%, nộp đúng hạn → mức Xanh', Array.isArray(r.b) && r.b.some((d) => d.ID_DeTai === ma), mo(r).slice(0, 250));
  r = await POST(`/api/tiendo/${pTD1}/thamdinh`, { KetQua: [{ ID_DeTai: ma, KetLuanThamDinh: 'Dat' }] }, ql);
  tt = await trangThai(ma);
  kt('H13', 'Thẩm định tiến độ đợt 1 Đạt → Đang thực hiện - tiến độ đợt 1 đạt', r.s === 200 && tt === 'Đang thực hiện - tiến độ đợt 1 đạt', `${mo(r)} | ${tt}`);
  r = await POST('/api/tiendo', { ID_KVT: 'KB', Dot: 2, DeTai: [{ ID_DeTai: ma, PhanTramThucTe: 100, KetQuaTienDo: 'Hoàn thành sản phẩm' }] }, h2);
  const pTD2 = r.b?.ID_PhieuTD;
  kt('H14', 'BP1 lập phiếu tiến độ đợt 2 (Khoa VTĐT) (100%) → 200', r.s === 200, mo(r));
  r = await POST(`/api/tiendo/${pTD2}/thamdinh`, { KetQua: [{ ID_DeTai: ma, KetLuanThamDinh: 'Dat' }] }, ql);
  tt = await trangThai(ma);
  kt('H15', 'Thẩm định tiến độ đợt 2 Đạt → Đang thực hiện - tiến độ đợt 2 đạt', r.s === 200 && tt === 'Đang thực hiện - tiến độ đợt 2 đạt', `${mo(r)} | ${tt}`);

  r = await GET('/api/nghiemthu/detai-co-the-nop?idKVT=KB', h1);
  kt('H16', 'Đề tài xuất hiện trong danh sách đủ điều kiện nghiệm thu khi chọn Khoa VTĐT', Array.isArray(r.b) && r.b.some((d) => d.ID_DeTai === ma), mo(r).slice(0, 200));
  r = await POST('/api/nghiemthu', { ID_KVT: 'KB', DeTai: [{ ID_DeTai: ma, DiemTrungBinh: 8.5, KetQuaNghiemThu: 'Hội đồng đánh giá tốt' }] }, h1);
  const pNT = r.b?.ID_PhieuNT;
  tt = await trangThai(ma);
  kt('H17', 'BP1 lập phiếu nghiệm thu (Khoa VTĐT) điểm 8,50 → xếp loại Giỏi; trạng thái Chờ thẩm định nghiệm thu',
    r.s === 200 && r.b.DeTai?.[0]?.XepLoai === 'Giỏi' && tt === 'Chờ thẩm định nghiệm thu', `${mo(r)} | ${tt}`);
  r = await POST('/api/nghiemthu', { ID_KVT: 'KB', DeTai: [{ ID_DeTai: ma, DiemTrungBinh: 9 }] }, h2);
  kt('H18', 'Nộp nghiệm thu lần 2 khi đang chờ thẩm định → 409', r.s === 409, mo(r));
  r = await POST(`/api/nghiemthu/${pNT}/thamdinh`, { KetQua: [{ ID_DeTai: ma, KetLuanThamDinh: 'Dat' }] }, ql);
  tt = await trangThai(ma);
  kt('H19', 'Thẩm định nghiệm thu Đạt → trạng thái Đã nghiệm thu', r.s === 200 && tt === 'Đã nghiệm thu', `${mo(r)} | ${tt}`);

  r = await GET(`/api/detai/${ma}`, ql);
  const hs = r.b;
  const dem = (x) => (Array.isArray(x) ? x.length : x ? 1 : 0);
  kt('H20', 'Hồ sơ xuyên suốt đủ: 1 đề xuất, 1 đăng ký, 2 kế hoạch, 2 tiến độ, 1 nghiệm thu',
    dem(hs.DeXuat) === 1 && dem(hs.DangKy) === 1 && dem(hs.KeHoachTienDo) === 2 && dem(hs.TienDo) === 2 && dem(hs.NghiemThu) === 1,
    `DX=${dem(hs.DeXuat)} DK=${dem(hs.DangKy)} KH=${dem(hs.KeHoachTienDo)} TD=${dem(hs.TienDo)} NT=${dem(hs.NghiemThu)}`);
  r = await DS('/api/baocao/mb07?idNamHoc=2026-2027', ql);
  kt('H21', 'MB07 2026-2027 có đề tài với điểm 8,50, xếp loại Giỏi, kết luận Đạt',
    (Array.isArray(r.b) ? r.b : []).some((d) => d.ID_DeTai === ma && Number(d.DiemTrungBinh) === 8.5 && d.XepLoai === 'Giỏi' && d.KetLuanThamDinh === 'Dat'), JSON.stringify(Array.isArray(r.b) ? r.b.find((d) => d.ID_DeTai === ma) : r.b));
  r = await DS('/api/quantri/nhatky', qt);
  const phieu = [pDX, pDK, pTD1, pTD2, pNT];
  const coMa = new Set(r.b.filter((d) => d.KetQua === 'Thành công' && phieu.some((p) => JSON.stringify(d).includes(p))).map((d) => d.MaChucNang));
  const can = ['01.01.01', '02.01.02', '01.01.04', '02.01.05', '02.01.06', '01.02.01', '02.02.02', '01.03.01', '02.03.02'];
  kt('H22', 'Nhật ký có dòng Thành công cho đủ 9 chức năng của luồng, gắn đúng mã phiếu', can.every((c) => coMa.has(c)), `thiếu: ${can.filter((c) => !coMa.has(c)).join(',')}`);
}

// ---------------------------------------------------------------------
// S. Sửa phiếu (N1), sửa hồ sơ đề tài (N2), tìm kiếm/lọc, quản lý năm học (N3)
// Nhóm tự tạo dữ liệu riêng (không phụ thuộc trạng thái các nhóm trước).
// ---------------------------------------------------------------------
async function nhomS() {
  nhom('S');
  const h1 = await dangNhap('bp1.hanhchinh'), ql = await dangNhap('bp2.thamdinh'), qt = await dangNhap('quantri');
  const nk = (ma, doiTuong, hanhDong, ketQua) => soSql(`SELECT COUNT(*) FROM dbo.NHATKY WHERE MaChucNang = '${ma}' AND DoiTuong = N'${doiTuong}' AND HanhDong = N'${hanhDong}' AND KetQua = N'${ketQua}';`);
  const cot = (bang, cotLay, dk) => sql(`SELECT ${cotLay} FROM dbo.${bang} WHERE ${dk};`).ra;

  // ---------- Sửa phiếu đề xuất ----------
  let r = await POST('/api/dexuat', { ID_KVT: 'KA', ID_NamHoc: '2026-2027', DeTai: [
    { TenDeTai: 'Đề tài thử sửa phiếu S1', CanBoHD: 'Cán bộ hướng dẫn S1', MucTieu: 'Mục tiêu ban đầu' },
    { TenDeTai: 'Đề tài thử sửa phiếu S2', CanBoHD: 'Cán bộ hướng dẫn S2' }] }, h1);
  const pDX = r.b?.ID_PhieuDX, [m1, m2] = r.b?.DeTai ?? [];
  const dongDX = (thay = {}) => [
    { ID_DeTai: m1, TenDeTai: 'Đề tài thử sửa phiếu S1 (đã sửa)', CanBoHD: 'Cán bộ hướng dẫn S1', MucTieu: 'Mục tiêu đã sửa', BoMon: 'Bộ môn thử', ...thay },
    { ID_DeTai: m2, TenDeTai: 'Đề tài thử sửa phiếu S2', CanBoHD: 'Cán bộ hướng dẫn S2' }];
  r = await PUT(`/api/dexuat/${pDX}`, { DeTai: dongDX() }, h1);
  kt('S01', 'N1 sửa phiếu đề xuất còn chờ thẩm định (đổi tên, mục tiêu, bộ môn) → 200; DETAI cập nhật; số phiếu và danh sách đề tài giữ nguyên',
    r.s === 200 && r.b.ID_PhieuDX === pDX && cot('DETAI', 'TenDeTai', `ID_DeTai = '${m1}'`) === 'Đề tài thử sửa phiếu S1 (đã sửa)' &&
    cot('DETAI', 'BoMon', `ID_DeTai = '${m1}'`) === 'Bộ môn thử' && soSql(`SELECT COUNT(*) FROM dbo.CT_PHIEUDEXUAT WHERE ID_PhieuDX = '${pDX}';`) === 2, mo(r));
  kt('S02', 'Sửa phiếu đề xuất ghi NHATKY: mã 01.01.01, hành động Sửa, Thành công, đối tượng PHIEUDEXUAT <số phiếu>',
    nk('01.01.01', `PHIEUDEXUAT ${pDX}`, 'Sửa', 'Thành công') === 1, `số dòng: ${nk('01.01.01', `PHIEUDEXUAT ${pDX}`, 'Sửa', 'Thành công')}`);
  const rThieu = await PUT(`/api/dexuat/${pDX}`, { DeTai: dongDX().slice(0, 1) }, h1);
  const rNgoai = await PUT(`/api/dexuat/${pDX}`, { DeTai: [...dongDX(), { ID_DeTai: '26.KA.01', TenDeTai: 'Thêm', CanBoHD: 'X' }] }, h1);
  kt('S03', 'Sửa phiếu thiếu dòng hoặc thêm đề tài ngoài phiếu → 400 (chỉ sửa nội dung dòng, không thêm/bớt đề tài)',
    rThieu.s === 400 && /còn thiếu/.test(tb(rThieu)) && rNgoai.s === 400 && /không thuộc/.test(tb(rNgoai)), `${mo(rThieu)} | ${mo(rNgoai)}`);
  const tenCo = (await GET('/api/detai/26.KA.01', ql)).b?.DeTai?.TenDeTai;
  r = await PUT(`/api/dexuat/${pDX}`, { DeTai: dongDX({ TenDeTai: tenCo }) }, h1);
  kt('S04', 'Sửa phiếu đề xuất trùng tên đề tài khác cùng năm học (26.KA.01) → 409', r.s === 409 && /đã được đề xuất/.test(tb(r)), mo(r));
  r = await PUT(`/api/dexuat/${pDX}`, { DeTai: dongDX({ CanBoHD: 'TS Nguyễn Văn Minh' }) }, h1);
  kt('S05', 'Sửa phiếu đổi cán bộ hướng dẫn sang người đã đủ định mức (TS Nguyễn Văn Minh) → 400 R2', r.s === 400 && /^R2:/.test(tb(r)), mo(r));
  r = await PUT(`/api/dexuat/${pDX}`, { DeTai: dongDX({ TenDeTai: '  ' }) }, h1);
  kt('S06', 'Sửa phiếu bỏ trống tên đề tài → 400 tiếng Việt', r.s === 400 && /Phải nhập tên/.test(tb(r)), mo(r));
  const r403 = [await PUT(`/api/dexuat/${pDX}`, { DeTai: dongDX() }, ql), await PUT(`/api/dexuat/${pDX}`, { DeTai: dongDX() }, qt)];
  const r404 = await PUT('/api/dexuat/DX-2026-999', { DeTai: dongDX() }, h1);
  kt('S07', 'N2, N3 gọi PUT sửa phiếu → 403; phiếu không tồn tại → 404', r403.every((x) => x.s === 403) && r404.s === 404,
    `${r403.map((x) => x.s).join(',')} | ${mo(r404)}`);

  // R1: N3 lùi hạn đề xuất về hôm qua → N1 sửa phiếu đề xuất bị chặn; trả lại hạn cũ
  const dsNam = (await GET('/api/quantri/namhoc', qt)).b ?? [];
  const nam27 = dsNam.find((n) => n.ID_NamHoc === '2026-2027');
  const homQua = ngayISO(new Date(Date.now() - 864e5));
  const rHan = await PUT('/api/quantri/namhoc/2026-2027', { ...nam27, HanDeXuat: homQua, DangMo: null }, qt);
  r = await PUT(`/api/dexuat/${pDX}`, { DeTai: dongDX() }, h1);
  const rTra = await PUT('/api/quantri/namhoc/2026-2027', { ...nam27, DangMo: null }, qt);
  kt('S08', 'R1: N3 đặt hạn đề xuất 2026-2027 về hôm qua → N1 sửa phiếu đề xuất bị chặn 400 R1; đặt lại hạn cũ → 200',
    rHan.s === 200 && r.s === 400 && /^R1:/.test(tb(r)) && rTra.s === 200 && cot('NAMHOC', 'CONVERT(CHAR(10), HanDeXuat, 23)', "ID_NamHoc = '2026-2027'") === '2026-12-31',
    `${mo(rHan)} | ${mo(r)} | ${mo(rTra)}`);

  // Đã có dòng được thẩm định → chặn sửa
  await POST(`/api/dexuat/${pDX}/thamdinh`, { KetQua: [{ ID_DeTai: m1, KetLuanThamDinh: 'Dat' }] }, ql);
  const nkTruoc = nk('01.01.01', `PHIEUDEXUAT ${pDX}`, 'Sửa', 'Thất bại');
  r = await PUT(`/api/dexuat/${pDX}`, { DeTai: dongDX({ TenDeTai: 'Không được đổi' }) }, h1);
  kt('S09', 'Phiếu đề xuất đã có dòng được thẩm định → N1 sửa bị chặn 400; DETAI không đổi; NHATKY ghi Thất bại',
    r.s === 400 && /đã có dòng được thẩm định/.test(tb(r)) && cot('DETAI', 'TenDeTai', `ID_DeTai = '${m1}'`) === 'Đề tài thử sửa phiếu S1 (đã sửa)' &&
    nk('01.01.01', `PHIEUDEXUAT ${pDX}`, 'Sửa', 'Thất bại') === nkTruoc + 1, mo(r));

  // ---------- Sửa phiếu đăng ký ----------
  r = await POST('/api/dangky', { ID_DonVi: 'TD1', DeTai: [{ ID_DeTai: m1, HocVien: 'HV260120 - Tạ Quang Dũng', DiemTBNH: 7.5 }] }, h1);
  const pDK = r.b?.ID_PhieuDK;
  r = await PUT(`/api/dangky/${pDK}`, { DeTai: [{ ID_DeTai: m1, HocVien: 'HV260120 - Tạ Quang Dũng, HV260108 - Phùng Văn Kiên', DiemTBNH: 8.5 }] }, h1);
  kt('S10', 'N1 sửa phiếu đăng ký còn chờ (thêm học viên, điểm 8,50) → 200; CT_PHIEUDANGKY cập nhật; NHATKY 01.01.04 Sửa',
    r.s === 200 && Number(cot('CT_PHIEUDANGKY', 'DiemTBNH', `ID_PhieuDK = '${pDK}'`)) === 8.5 &&
    /HV260108/.test(cot('CT_PHIEUDANGKY', 'HocVien', `ID_PhieuDK = '${pDK}'`)) && nk('01.01.04', `PHIEUDANGKY ${pDK}`, 'Sửa', 'Thành công') === 1, mo(r));
  const rR4 = await PUT(`/api/dangky/${pDK}`, { DeTai: [{ ID_DeTai: m1, HocVien: 'HV260120 - Tạ Quang Dũng', DiemTBNH: 6 }] }, h1);
  const rR3 = await PUT(`/api/dangky/${pDK}`, { DeTai: [{ ID_DeTai: m1, HocVien: 'HV1 - A, HV2 - B, HV3 - C, HV4 - D', DiemTBNH: 8 }] }, h1);
  const rDiem = await PUT(`/api/dangky/${pDK}`, { DeTai: [{ ID_DeTai: m1, HocVien: 'HV260120 - Tạ Quang Dũng', DiemTBNH: 11 }] }, h1);
  kt('S11', 'Sửa phiếu đăng ký: điểm 6 → 400 R4; 4 học viên → 400 R3; điểm 11 → 400 (0–10); dữ liệu giữ giá trị đã sửa',
    rR4.s === 400 && /^R4:/.test(tb(rR4)) && rR3.s === 400 && /R3/.test(tb(rR3)) && rDiem.s === 400 &&
    Number(cot('CT_PHIEUDANGKY', 'DiemTBNH', `ID_PhieuDK = '${pDK}'`)) === 8.5, `${mo(rR4)} | ${mo(rR3)} | ${mo(rDiem)}`);
  await POST(`/api/dangky/${pDK}/thamdinh`, { KetQua: [{ ID_DeTai: m1, KetLuanThamDinh: 'KhongDat' }] }, ql);
  r = await PUT(`/api/dangky/${pDK}`, { DeTai: [{ ID_DeTai: m1, HocVien: 'HV260120 - Tạ Quang Dũng', DiemTBNH: 9 }] }, h1);
  kt('S12', 'Phiếu đăng ký đã thẩm định (Không đạt) → N1 sửa bị chặn 400', r.s === 400 && /đã có dòng được thẩm định/.test(tb(r)), mo(r));

  // ---------- Sửa phiếu tiến độ ----------
  const mTD = await chuanBiDeTai({ tkN1: h1, tkN2: ql, idKVT: 'KB', idDonVi: 'TD2', ten: 'Đề tài thử sửa phiếu tiến độ', canBo: 'Cán bộ hướng dẫn S3', hocVien: 'HV260209 - Cao Tiến Lực', soDotDat: 0 });
  r = await POST('/api/tiendo', { ID_KVT: 'KB', Dot: 1, DeTai: [{ ID_DeTai: mTD, PhanTramThucTe: 40, KetQuaTienDo: 'Ban đầu' }] }, h1);
  const pTD = r.b?.ID_PhieuTD;
  r = await PUT(`/api/tiendo/${pTD}`, { DeTai: [{ ID_DeTai: mTD, PhanTramThucTe: 75.5, KetQuaTienDo: 'Đã sửa', GhiChu: 'Ghi chú sửa' }] }, h1);
  const rPT = await PUT(`/api/tiendo/${pTD}`, { DeTai: [{ ID_DeTai: mTD, PhanTramThucTe: 120 }] }, h1);
  kt('S13', 'N1 sửa phiếu tiến độ còn chờ: 75,5% → 200, đợt giữ nguyên, NHATKY 01.02.01 Sửa; 120% → 400',
    r.s === 200 && r.b.Dot === 1 && Number(cot('CT_PHIEUTIENDO', 'PhanTramThucTe', `ID_PhieuTD = '${pTD}'`)) === 75.5 &&
    nk('01.02.01', `PHIEUTIENDO ${pTD}`, 'Sửa', 'Thành công') === 1 && rPT.s === 400, `${mo(r)} | ${mo(rPT)}`);
  await POST(`/api/tiendo/${pTD}/thamdinh`, { KetQua: [{ ID_DeTai: mTD, KetLuanThamDinh: 'Dat' }] }, ql);
  r = await PUT(`/api/tiendo/${pTD}`, { DeTai: [{ ID_DeTai: mTD, PhanTramThucTe: 50 }] }, h1);
  kt('S14', 'Phiếu tiến độ đã thẩm định → N1 sửa bị chặn 400; phần trăm giữ 75,5',
    r.s === 400 && Number(cot('CT_PHIEUTIENDO', 'PhanTramThucTe', `ID_PhieuTD = '${pTD}'`)) === 75.5, mo(r));

  // ---------- Sửa phiếu nghiệm thu + N2 sửa hồ sơ đề tài đang chờ nghiệm thu ----------
  const mNT = await chuanBiDeTai({ tkN1: h1, tkN2: ql, idKVT: 'KA', idDonVi: 'TD1', ten: 'Đề tài thử sửa phiếu nghiệm thu', canBo: 'Cán bộ hướng dẫn S4', hocVien: 'HV260108 - Phùng Văn Kiên', soDotDat: 2 });
  r = await POST('/api/nghiemthu', { ID_KVT: 'KA', DeTai: [{ ID_DeTai: mNT, DiemTrungBinh: 8 }] }, h1);
  const pNT = r.b?.ID_PhieuNT;
  r = await PUT(`/api/nghiemthu/${pNT}`, { DeTai: [{ ID_DeTai: mNT, DiemTrungBinh: 9.2, KetQuaNghiemThu: 'Hoàn thành tốt' }] }, h1);
  const rNT = await PUT(`/api/nghiemthu/${pNT}`, { DeTai: [{ ID_DeTai: mNT, DiemTrungBinh: 10.5 }] }, h1);
  kt('S15', 'N1 sửa phiếu nghiệm thu còn chờ: điểm 9,20 → 200, xếp loại tính lại Xuất sắc (R9), NHATKY 01.03.01 Sửa; điểm 10,5 → 400',
    r.s === 200 && r.b.DeTai?.[0]?.XepLoai === 'Xuất sắc' && Number(cot('CT_PHIEUNGHIEMTHU', 'DiemTrungBinh', `ID_PhieuNT = '${pNT}'`)) === 9.2 &&
    nk('01.03.01', `PHIEUNGHIEMTHU ${pNT}`, 'Sửa', 'Thành công') === 1 && rNT.s === 400, `${mo(r)} | ${mo(rNT)}`);
  const hoSo = (thay = {}) => ({ TenDeTai: 'Đề tài thử sửa phiếu nghiệm thu', CanBoHD: 'Cán bộ hướng dẫn S4', MucTieu: 'Mục tiêu do BP2 sửa', ...thay });
  r = await PUT(`/api/detai/${mNT}`, hoSo(), ql);
  kt('S16', 'N2 sửa hồ sơ đề tài đang chờ thẩm định nghiệm thu → 200; DETAI cập nhật; NHATKY mã 02.00.01 Sửa Thành công',
    r.s === 200 && cot('DETAI', 'MucTieu', `ID_DeTai = '${mNT}'`) === 'Mục tiêu do BP2 sửa' && nk('02.00.01', `DETAI ${mNT}`, 'Sửa', 'Thành công') === 1, mo(r));
  await POST(`/api/nghiemthu/${pNT}/thamdinh`, { KetQua: [{ ID_DeTai: mNT, KetLuanThamDinh: 'Dat' }] }, ql);
  const rNTDaTD = await PUT(`/api/nghiemthu/${pNT}`, { DeTai: [{ ID_DeTai: mNT, DiemTrungBinh: 7 }] }, h1);
  const rHoSoNT = await PUT(`/api/detai/${mNT}`, hoSo({ MucTieu: 'Không được sửa' }), ql);
  kt('S17', 'Sau khi nghiệm thu được kết luận Đạt: N1 sửa phiếu nghiệm thu → 400; N2 sửa hồ sơ đề tài → 400 (đã có kết luận nghiệm thu)',
    rNTDaTD.s === 400 && rHoSoNT.s === 400 && /kết luận nghiệm thu/.test(tb(rHoSoNT)) && cot('DETAI', 'MucTieu', `ID_DeTai = '${mNT}'`) === 'Mục tiêu do BP2 sửa',
    `${mo(rNTDaTD)} | ${mo(rHoSoNT)}`);

  // ---------- N2 sửa hồ sơ đề tài: trùng tên, R2, quyền ----------
  const hoSoM2 = (thay = {}) => ({ TenDeTai: 'Đề tài thử sửa phiếu S2', CanBoHD: 'Cán bộ hướng dẫn S2', ...thay });
  const rTrung = await PUT(`/api/detai/${m2}`, hoSoM2({ TenDeTai: tenCo }), ql);
  const rR2 = await PUT(`/api/detai/${m2}`, hoSoM2({ CanBoHD: 'TS Nguyễn Văn Minh' }), ql);
  const rRong = await PUT(`/api/detai/${m2}`, hoSoM2({ CanBoHD: '' }), ql);
  kt('S18', 'N2 sửa hồ sơ: trùng tên đề tài khác cùng năm → 409; đổi cán bộ hướng dẫn sang người đã đủ định mức → 400 R2; bỏ trống cán bộ → 400',
    rTrung.s === 409 && rR2.s === 400 && /^R2:/.test(tb(rR2)) && rRong.s === 400, `${mo(rTrung)} | ${mo(rR2)} | ${mo(rRong)}`);
  r = await PUT(`/api/detai/${m2}`, hoSoM2({ CanBoHD: 'Cán bộ hướng dẫn S5', BoMon: 'Bộ môn S5', SanPhamDuKien: 'Báo cáo', YeuCau: 'Không' }), ql);
  kt('S19', 'N2 đổi cán bộ hướng dẫn sang người chưa đủ định mức → 200; CanBoHD, BoMon cập nhật',
    r.s === 200 && cot('DETAI', 'CanBoHD', `ID_DeTai = '${m2}'`) === 'Cán bộ hướng dẫn S5' && cot('DETAI', 'BoMon', `ID_DeTai = '${m2}'`) === 'Bộ môn S5', mo(r));
  const rQuyen = [await PUT(`/api/detai/${m2}`, hoSoM2(), h1), await PUT(`/api/detai/${m2}`, hoSoM2(), qt)];
  const rKhong = await PUT('/api/detai/26.KA.99', hoSoM2(), ql);
  kt('S20', 'N1, N3 gọi PUT /api/detai/{id} → 403; đề tài không tồn tại → 404', rQuyen.every((x) => x.s === 403) && rKhong.s === 404,
    `${rQuyen.map((x) => x.s).join(',')} | ${mo(rKhong)}`);

  // ---------- Tìm kiếm và lọc ----------
  const dsMa = (b, c) => (Array.isArray(b) ? b : []).map((x) => x[c]);
  const rSo = await DS(`/api/dexuat?tuKhoa=${encodeURIComponent(pDX)}`, ql);
  const rMa = await DS(`/api/dexuat?tuKhoa=${encodeURIComponent(m2)}`, ql);
  const rTen = await DS(`/api/dexuat?tuKhoa=${encodeURIComponent('sửa phiếu S1 (đã sửa)')}`, ql);
  kt('S21', 'Danh sách phiếu đề xuất tuKhoa theo số phiếu, mã đề tài, tên đề tài → đều chỉ trả đúng phiếu chứa đề tài đó',
    [rSo, rMa, rTen].every((x) => x.s === 200 && dsMa(x.b, 'ID_PhieuDX').join() === pDX), [rSo, rMa, rTen].map((x) => dsMa(x.b, 'ID_PhieuDX').join('/')).join(' | '));
  const rKB = await DS('/api/dexuat?idKVT=KB', ql), rTD1 = await DS('/api/dangky?idDonVi=TD1', ql);
  const rTDKA = await DS('/api/tiendo?idKVT=KA', ql), rNTKA = await DS('/api/nghiemthu?idKVT=KA', ql);
  kt('S22', 'Lọc Khoa (idKVT) cho đề xuất/tiến độ/nghiệm thu, lọc Tiểu đoàn (idDonVi) cho đăng ký: mọi dòng đúng đơn vị, tongSo = số phiếu trong CSDL',
    rKB.b.every((x) => x.ID_KVT === 'KB') && rKB.tongSo === soSql("SELECT COUNT(*) FROM dbo.PHIEUDEXUAT WHERE ID_KVT = 'KB';") &&
    rTD1.b.every((x) => x.ID_DonVi === 'TD1') && rTD1.tongSo === soSql("SELECT COUNT(*) FROM dbo.PHIEUDANGKY WHERE ID_DonVi = 'TD1';") &&
    rTDKA.b.every((x) => x.ID_KVT === 'KA') && rTDKA.tongSo === soSql("SELECT COUNT(*) FROM dbo.PHIEUTIENDO WHERE ID_KVT = 'KA';") &&
    rNTKA.b.every((x) => x.ID_KVT === 'KA') && rNTKA.tongSo === soSql("SELECT COUNT(*) FROM dbo.PHIEUNGHIEMTHU WHERE ID_KVT = 'KA';"),
    `DX KB ${rKB.tongSo}, DK TD1 ${rTD1.tongSo}, TD KA ${rTDKA.tongSo}, NT KA ${rNTKA.tongSo}`);
  const saiTT = [];
  for (const loai of ['dexuat', 'dangky', 'tiendo', 'nghiemthu']) {
    const cho = await DS(`/api/${loai}?trangThaiThamDinh=ChoThamDinh`, ql), xong = await DS(`/api/${loai}?trangThaiThamDinh=DaXong`, ql);
    const tat = await DS(`/api/${loai}`, ql);
    if (!(cho.b.every((x) => x.SoChoThamDinh > 0) && xong.b.every((x) => x.SoChoThamDinh === 0) && cho.tongSo + xong.tongSo === tat.tongSo &&
      cho.tongHop?.SoChoThamDinh === tat.tongHop?.SoChoThamDinh)) saiTT.push(`${loai}: chờ ${cho.tongSo} + xong ${xong.tongSo} / ${tat.tongSo}`);
  }
  kt('S23', 'Lọc trạng thái thẩm định (ChoThamDinh / DaXong) trên 4 danh sách phiếu: đúng điều kiện, hai tập cộng lại bằng toàn bộ', saiTT.length === 0, saiTT.join(' | ') || 'đủ');
  r = await GET('/api/tiendo?trangThaiThamDinh=abc', ql);
  kt('S24', 'trangThaiThamDinh không hợp lệ → 400 tiếng Việt', r.s === 400 && /Trạng thái thẩm định/.test(tb(r)), mo(r));
  // Bảo đảm có ít nhất 2 phiếu KA còn chờ: phiếu của S01 (dòng m2 còn chờ) và một phiếu mới
  await POST('/api/dexuat', { ID_KVT: 'KA', ID_NamHoc: '2026-2027', DeTai: [{ TenDeTai: 'Đề tài thử lọc kết hợp phân trang', CanBoHD: 'Cán bộ hướng dẫn S6' }] }, h1);
  const locDu = await DS('/api/dexuat?idKVT=KA&trangThaiThamDinh=ChoThamDinh', ql);
  const t2 = await GET('/api/dexuat?idKVT=KA&trangThaiThamDinh=ChoThamDinh&kichThuoc=1&trang=2', ql);
  kt('S25', 'Lọc kết hợp phân trang (idKVT=KA, còn chờ, kichThuoc=1, trang=2): tongSo khớp tập lọc, trả đúng dòng thứ 2',
    t2.s === 200 && t2.b.tongSo === locDu.tongSo && locDu.tongSo >= 2 && t2.b.danhSach[0]?.ID_PhieuDX === locDu.b[1]?.ID_PhieuDX,
    `tongSo ${t2.b?.tongSo}/${locDu.tongSo}; ${t2.b?.danhSach?.[0]?.ID_PhieuDX} vs ${locDu.b?.[1]?.ID_PhieuDX}`);

  const tkTu = await DS('/api/quantri/taikhoan?tuKhoa=bp1', qt);
  const tkN2 = await DS('/api/quantri/taikhoan?idNhom=N2', qt), tkMo = await DS('/api/quantri/taikhoan?biKhoa=false', qt);
  const tkSai = await GET('/api/quantri/taikhoan?idNhom=N9', qt);
  kt('S26', 'Tài khoản: tuKhoa, lọc nhóm, lọc trạng thái khóa khớp CSDL; nhóm không hợp lệ → 400',
    tkTu.b.every((x) => /bp1/i.test(`${x.ID_NguoiDung}${x.TenDangNhap}${x.HoTen}`)) &&
    tkTu.tongSo === soSql("SELECT COUNT(*) FROM dbo.TAIKHOAN WHERE ID_NguoiDung LIKE '%bp1%' OR TenDangNhap LIKE '%bp1%' OR HoTen LIKE N'%bp1%';") &&
    tkN2.b.every((x) => x.ID_Nhom === 'N2') && tkN2.tongSo === soSql("SELECT COUNT(*) FROM dbo.TAIKHOAN_NHOM WHERE ID_Nhom = 'N2';") &&
    tkMo.b.every((x) => x.BiKhoa === false) && tkMo.tongSo === soSql('SELECT COUNT(*) FROM dbo.TAIKHOAN WHERE BiKhoa = 0;') && tkSai.s === 400,
    `tuKhoa ${tkTu.tongSo}, N2 ${tkN2.tongSo}, mở ${tkMo.tongSo}, sai ${mo(tkSai)}`);
  const kKA = await GET('/api/quantri/khoa?tuKhoa=KA', qt), kRong = await GET('/api/quantri/khoa?tuKhoa=khong-co-khoa-nay', qt);
  const dvTD1 = await GET('/api/quantri/donvi?tuKhoa=TD1', qt);
  kt('S27', 'Khoa/Viện và Đơn vị: tuKhoa trả mảng các dòng khớp (không phân trang); từ khóa không khớp → mảng rỗng',
    Array.isArray(kKA.b) && kKA.b.some((x) => x.ID_KVT === 'KA') && kKA.b.every((x) => /KA/i.test(`${x.ID_KVT}${x.TenKVT}${x.ThuTruongKVT ?? ''}`)) &&
    Array.isArray(kRong.b) && kRong.b.length === 0 && Array.isArray(dvTD1.b) && dvTD1.b.some((x) => x.ID_DonVi === 'TD1'),
    `${kKA.s}:${kKA.b?.length} ${kRong.s}:${kRong.b?.length} ${dvTD1.s}:${dvTD1.b?.length}`);

  // ---------- Năm học (N3) ----------
  r = await GET('/api/quantri/namhoc', qt);
  kt('S28', 'N3 xem năm học: đủ năm trong CSDL, đúng một năm đang mở (2026-2027), có số đề tài',
    r.s === 200 && r.b.length === soSql('SELECT COUNT(*) FROM dbo.NAMHOC;') && r.b.filter((n) => n.DangMo).map((n) => n.ID_NamHoc).join() === '2026-2027' &&
    r.b.every((n) => Number.isInteger(n.SoDeTai)), mo(r).slice(0, 200));
  const namMoi = { ...nam27, ID_NamHoc: '2027-2028', NgayBatDau: '2027-09-01', NgayKetThuc: '2028-08-31', HanDeXuat: '2027-12-31', HanDangKy: '2027-12-31',
    HanTienDoDot1: '2027-12-20', HanTienDoDot2: '2028-03-31', HanNghiemThu: '2028-06-30', DangMo: false };
  delete namMoi.SoDeTai;
  const quyenNam = [];
  for (const t of [h1, ql]) {
    quyenNam.push(await GET('/api/quantri/namhoc', t), await POST('/api/quantri/namhoc', namMoi, t),
      await PUT('/api/quantri/namhoc/2026-2027', nam27, t), await DEL('/api/quantri/namhoc/2025-2026', t));
  }
  kt('S29', 'N1, N2 gọi GET/POST/PUT/DELETE /api/quantri/namhoc → 403 cả 8 yêu cầu', quyenNam.every((x) => x.s === 403), quyenNam.map((x) => x.s).join(','));
  r = await POST('/api/quantri/namhoc', namMoi, qt);
  kt('S30', 'N3 thêm năm học 2027-2028 (không mở) → 200; NAMHOC có năm mới, DangMo = 0; NHATKY 03.00.13 Thêm',
    r.s === 200 && cot('NAMHOC', 'CAST(DangMo AS INT)', "ID_NamHoc = '2027-2028'") === '0' && nk('03.00.13', 'NAMHOC 2027-2028', 'Thêm', 'Thành công') === 1, mo(r));
  const nSai = [
    await POST('/api/quantri/namhoc', { ...namMoi, ID_NamHoc: '2028-2030' }, qt),
    await POST('/api/quantri/namhoc', namMoi, qt),
    await POST('/api/quantri/namhoc', { ...namMoi, ID_NamHoc: '2029-2030', KeHoachDot1: 80, KeHoachDot2: 70 }, qt),
    await POST('/api/quantri/namhoc', { ...namMoi, ID_NamHoc: '2029-2030', NgayKetThuc: '2029-01-01', NgayBatDau: '2029-09-01' }, qt),
    await POST('/api/quantri/namhoc', { ...namMoi, ID_NamHoc: '2029-2030', DiemToiThieu: 11 }, qt),
    await POST('/api/quantri/namhoc', { ...namMoi, ID_NamHoc: '2029-2030', SoDeTaiToiDaCBHD: 0 }, qt),
    await POST('/api/quantri/namhoc', { ...namMoi, ID_NamHoc: '2029-2030', HanDeXuat: null }, qt)
  ];
  kt('S31', 'Thêm năm học sai: mã sai dạng → 400; trùng mã → 409; kế hoạch đợt 2 < đợt 1, ngày kết thúc trước ngày bắt đầu, điểm 11, định mức 0, thiếu hạn → 400',
    nSai.map((x) => x.s).join() === '400,409,400,400,400,400,400' && soSql("SELECT COUNT(*) FROM dbo.NAMHOC WHERE ID_NamHoc = '2029-2030';") === 0,
    nSai.map((x) => mo(x).slice(0, 80)).join(' | '));
  r = await PUT('/api/quantri/namhoc/2027-2028', { ...namMoi, SoDeTaiToiDaCBHD: 4, DiemToiThieu: 6.5, SoThanhVienToiDa: 4, HanDeXuat: '2027-11-30', DangMo: null }, qt);
  kt('S32', 'N3 sửa tham số năm 2027-2028 (R2 = 4, R3 = 4, R4 = 6,50, hạn đề xuất 30/11/2027) → 200; CSDL cập nhật; NHATKY 03.00.13 Sửa',
    r.s === 200 && cot('NAMHOC', "CONCAT(SoDeTaiToiDaCBHD, '|', SoThanhVienToiDa, '|', DiemToiThieu, '|', CONVERT(CHAR(10), HanDeXuat, 23), '|', CAST(DangMo AS INT))", "ID_NamHoc = '2027-2028'") === '4|4|6.50|2027-11-30|0' &&
    nk('03.00.13', 'NAMHOC 2027-2028', 'Sửa', 'Thành công') === 1, mo(r));
  r = await PUT('/api/quantri/namhoc/2027-2028', { ...namMoi, DangMo: true }, qt);
  const dm = await GET('/api/danhmuc/namhoc', ql);
  kt('S33', 'Chuyển năm đang mở sang 2027-2028 → 200; CSDL chỉ còn đúng 1 năm DangMo = 1 là 2027-2028; danh mục năm học trả DangMo',
    r.s === 200 && sql('SELECT ID_NamHoc FROM dbo.NAMHOC WHERE DangMo = 1;').ra === '2027-2028' &&
    dm.b.filter((n) => n.DangMo === true).map((n) => n.ID_NamHoc).join() === '2027-2028', mo(r));
  const rTat = await PUT('/api/quantri/namhoc/2027-2028', { ...namMoi, DangMo: false }, qt);
  const rXoaMo = await DEL('/api/quantri/namhoc/2027-2028', qt);
  kt('S34', 'Bỏ mở năm đang mở (DangMo = false) → 400; xóa năm đang mở → 400; vẫn đúng 1 năm mở',
    rTat.s === 400 && rXoaMo.s === 400 && soSql('SELECT COUNT(*) FROM dbo.NAMHOC WHERE DangMo = 1;') === 1, `${mo(rTat)} | ${mo(rXoaMo)}`);
  r = await PUT('/api/quantri/namhoc/2026-2027', { ...nam27, DangMo: true }, qt);
  const rXoaCoDeTai = await DEL('/api/quantri/namhoc/2025-2026', qt);
  kt('S35', 'Chuyển lại năm mở về 2026-2027 → 200; xóa năm 2025-2026 đã có đề tài → 409, năm vẫn còn',
    r.s === 200 && sql('SELECT ID_NamHoc FROM dbo.NAMHOC WHERE DangMo = 1;').ra === '2026-2027' && rXoaCoDeTai.s === 409 &&
    soSql("SELECT COUNT(*) FROM dbo.NAMHOC WHERE ID_NamHoc = '2025-2026';") === 1, `${mo(r)} | ${mo(rXoaCoDeTai)}`);
  r = await DEL('/api/quantri/namhoc/2027-2028', qt);
  kt('S36', 'Xóa năm 2027-2028 (chưa có đề tài, không mở) → 200; NAMHOC không còn năm này; NHATKY 03.00.13 Xóa',
    r.s === 200 && soSql("SELECT COUNT(*) FROM dbo.NAMHOC WHERE ID_NamHoc = '2027-2028';") === 0 && nk('03.00.13', 'NAMHOC 2027-2028', 'Xóa', 'Thành công') === 1, mo(r));
  const sqlHaiMo = sql('UPDATE dbo.NAMHOC SET DangMo = 1;');
  kt('S37', 'CSDL chặn trực tiếp hai năm cùng mở (UPDATE NAMHOC SET DangMo = 1 vi phạm UX_NAMHOC_DangMo)',
    sqlHaiMo.ma !== 0 && /UX_NAMHOC_DangMo/.test(sqlHaiMo.ra) && soSql('SELECT COUNT(*) FROM dbo.NAMHOC WHERE DangMo = 1;') === 1, sqlHaiMo.ra.slice(0, 200));
}

// ---------------------------------------------------------------------
// Chạy
// ---------------------------------------------------------------------
const batDau = Date.now();
try {
  if (thamSo.includes('--nap-lai-csdl')) napLaiCsdl();
  const kiemTra = await fetch(`${API}/api/xacthuc/toi`).catch(() => null);
  if (!kiemTra) { console.error(`Không kết nối được API ${API}. Hãy chạy backend trước.`); process.exit(2); }
  console.log(`Kiểm thử API: ${API} — ${new Date().toLocaleString('vi-VN')}`);
  for (const f of [nhomA, nhomB, nhomC, nhomD, nhomE, nhomF, nhomP, nhomH, nhomS]) {
    try { await f(); } catch (e) { kt(`${nhomHienTai}!!`, `Nhóm ${nhomHienTai} dừng giữa chừng do lỗi kịch bản`, false, e.stack ?? String(e)); }
  }
} catch (e) {
  console.error(e); process.exit(2);
}

const tong = ketQua.length, dat = ketQua.filter((k) => k.dat).length;
console.log('\n===== TỔNG HỢP =====');
const bangNhom = Object.keys(TEN_NHOM).map((m) => {
  const ds = ketQua.filter((k) => k.nhom === m);
  return { m, ten: TEN_NHOM[m], so: ds.length, dat: ds.filter((k) => k.dat).length };
});
for (const n of bangNhom) console.log(`${n.m}  ${n.ten.padEnd(36)} ${String(n.dat).padStart(3)}/${String(n.so).padEnd(3)} đạt${n.so - n.dat ? `, ${n.so - n.dat} lỗi` : ''}`);
console.log(`TỔNG: ${tong} ca — ${dat} Đạt, ${tong - dat} Lỗi — ${((Date.now() - batDau) / 1000).toFixed(1)} giây`);

if (TEP_MD) {
  const o = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const md = [
    `Chạy lúc ${new Date().toLocaleString('vi-VN')} — API ${API} — ${tong} ca: ${dat} Đạt, ${tong - dat} Lỗi.`, '',
    '| Nhóm | Nội dung | Số ca | Đạt | Lỗi |', '|---|---|---:|---:|---:|',
    ...bangNhom.map((n) => `| ${n.m} | ${n.ten} | ${n.so} | ${n.dat} | ${n.so - n.dat} |`),
    `| | **Tổng** | **${tong}** | **${dat}** | **${tong - dat}** |`, '',
    '| Mã | Ca kiểm thử | Kết quả |', '|---|---|---|',
    ...ketQua.map((k) => `| ${k.ma} | ${o(k.moTa)} | ${k.dat ? 'Đạt' : `**Lỗi** — ${o(k.thucTe)}`} |`)
  ].join('\n');
  writeFileSync(TEP_MD, md + '\n', 'utf8');
  console.log(`Đã ghi kết quả: ${TEP_MD}`);
}
process.exit(dat === tong ? 0 : 1);
