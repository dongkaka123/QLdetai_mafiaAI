#!/usr/bin/env node
// =====================================================================
// thu-tai.mjs — Thử tải 3 đường dẫn truy vấn nặng nhất của API (Nhóm 13)
// Node thuần (fetch có sẵn từ Node 18), không cài thêm gói.
//
// Cách chạy (đứng trong thư mục src, API đang chạy):
//   node tools/thu-tai.mjs 50                       # 50 yêu cầu đồng thời / đường dẫn
//   node tools/thu-tai.mjs 200
//   node tools/thu-tai.mjs 50 --api http://localhost:5281
//   node tools/thu-tai.mjs 50 --ghi KET_QUA_THU_TAI.md   # ghi thêm bảng kết quả vào tệp
//
// Cách đo:
//   - Đăng nhập một lần bằng tài khoản bp2.thamdinh (N2 – BP2; mọi tài khoản đều thấy dữ liệu toàn Học viện).
//   - Với từng đường dẫn (lần lượt): gửi 1 yêu cầu làm nóng (không tính), rồi phát cùng lúc
//     N yêu cầu (N = số luồng đồng thời), chờ tất cả xong.
//   - Các API danh sách có phân trang: mỗi yêu cầu lấy trang 1, kichThuoc = 10 (cỡ mặc định của màn hình);
//     tongSo và bảng tổng hợp vẫn tính trên toàn tập lọc ở API.
//   - Lỗi = lỗi kết nối, mã HTTP khác 200, hoặc thân phản hồi không đúng dạng phân trang
//     { danhSach, tongSo, trang, kichThuoc, tongTrang }.
//   - Thời gian phản hồi của một yêu cầu = từ lúc gửi đến lúc đọc xong thân phản hồi.
//   - P95 theo phương pháp nearest-rank; tổng thời gian = từ lúc phát yêu cầu đầu đến lúc yêu cầu cuối xong.
// Mã thoát: 0 = không có lỗi; 1 = có yêu cầu lỗi; 2 = không chạy được.
// =====================================================================
import { appendFileSync, existsSync } from 'node:fs';

const thamSo = process.argv.slice(2);
const layThamSo = (ten) => { const i = thamSo.indexOf(ten); return i >= 0 ? thamSo[i + 1] : undefined; };
const API = (layThamSo('--api') ?? process.env.NCKH_API ?? 'http://localhost:5280').replace(/\/$/, '');
const TEP_GHI = layThamSo('--ghi');
const soLuong = Number(thamSo.find((x, i) => /^\d+$/.test(x) && !['--api', '--ghi'].includes(thamSo[i - 1])) ?? 50);
if (!Number.isInteger(soLuong) || soLuong < 1) { console.error('Số luồng đồng thời phải là số nguyên dương.'); process.exit(2); }

const DUONG_DAN = [
  { ten: 'Tra cứu đề tài', url: '/api/detai?trang=1&kichThuoc=10' },
  { ten: 'Cảnh báo tiến độ', url: '/api/hotro/canhbao?mucCanhBao=Đỏ&mucCanhBao=Vàng&mucCanhBao=Xanh&mucCanhBao=Chưa đến hạn&trang=1&kichThuoc=10' },
  { ten: 'Báo cáo MB06', url: '/api/baocao/mb06?idNamHoc=2026-2027&dot=1&trang=1&kichThuoc=10' }
];

const bayGio = () => Number(process.hrtime.bigint()) / 1e6;
const lamTron = (x) => Math.round(x * 10) / 10;

async function goiMot(url, token) {
  const bd = bayGio();
  try {
    const r = await fetch(API + encodeURI(url), { headers: { Authorization: `Bearer ${token}` } });
    const vb = await r.text();
    const ms = bayGio() - bd;
    if (r.status !== 200) return { ms, loi: true, ma: r.status };
    let b;
    try { b = JSON.parse(vb); } catch { return { ms, loi: true, ma: 'không phải JSON' }; }
    const dungDang = Array.isArray(b?.danhSach) && ['tongSo', 'trang', 'kichThuoc', 'tongTrang'].every((k) => Number.isInteger(b[k]));
    return { ms, loi: !dungDang, ma: dungDang ? 200 : 'sai dạng phân trang', tongSo: b?.tongSo, soDong: b?.danhSach?.length };
  } catch (e) {
    return { ms: bayGio() - bd, loi: true, ma: e.cause?.code ?? e.message };
  }
}

async function thuDuongDan(dd, token) {
  await goiMot(dd.url, token); // làm nóng, không tính
  const bd = bayGio();
  const kq = await Promise.all(Array.from({ length: soLuong }, () => goiMot(dd.url, token)));
  const tong = bayGio() - bd;
  const ms = kq.map((k) => k.ms).sort((a, b) => a - b);
  const loi = kq.filter((k) => k.loi);
  const maLoi = [...new Set(loi.map((k) => k.ma))].join(', ');
  const mau = kq.find((k) => !k.loi);
  return {
    ten: dd.ten, url: dd.url, soYeuCau: kq.length, soLoi: loi.length, maLoi,
    dong: mau ? `${mau.soDong}/${mau.tongSo}` : '-',
    tb: lamTron(ms.reduce((t, x) => t + x, 0) / ms.length),
    p95: lamTron(ms[Math.max(0, Math.ceil(0.95 * ms.length) - 1)]),
    tong: lamTron(tong)
  };
}

let token;
try {
  const r = await fetch(`${API}/api/xacthuc/dangnhap`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ TenDangNhap: 'bp2.thamdinh', MatKhau: '123456' })
  });
  if (r.status !== 200) { console.error(`Đăng nhập bp2.thamdinh thất bại (HTTP ${r.status}).`); process.exit(2); }
  token = (await r.json()).Token;
} catch {
  console.error(`Không kết nối được API ${API}. Hãy chạy backend trước.`);
  process.exit(2);
}

const thoiDiem = new Date().toLocaleString('vi-VN');
console.log(`Thử tải API ${API} — ${soLuong} yêu cầu đồng thời / đường dẫn — ${thoiDiem}\n`);
const ketQua = [];
for (const dd of DUONG_DAN) {
  const k = await thuDuongDan(dd, token);
  ketQua.push(k);
  console.log(`${k.ten} (${k.url})`);
  console.log(`  Số yêu cầu: ${k.soYeuCau} | Số lỗi: ${k.soLoi}${k.maLoi ? ` (${k.maLoi})` : ''} | Dòng/tổng: ${k.dong} | TB: ${k.tb} ms | P95: ${k.p95} ms | Tổng: ${k.tong} ms\n`);
}

console.log('| Đường dẫn | Số yêu cầu | Số lỗi | TB (ms) | P95 (ms) | Tổng (ms) |');
console.log('|---|---:|---:|---:|---:|---:|');
for (const k of ketQua) console.log(`| ${k.ten} | ${k.soYeuCau} | ${k.soLoi} | ${k.tb} | ${k.p95} | ${k.tong} |`);

if (TEP_GHI) {
  const md = [
    ...(existsSync(TEP_GHI) ? [] : ['# Kết quả thử tải API', '']),
    `## ${soLuong} yêu cầu đồng thời / đường dẫn`, '',
    `Chạy lúc ${thoiDiem} — API ${API} — tài khoản \`bp2.thamdinh\` (N2, dữ liệu toàn Học viện).`, '',
    '| Đường dẫn | URL | Số yêu cầu | Số lỗi | Dòng trả / tongSo | TB (ms) | P95 (ms) | Tổng (ms) |',
    '|---|---|---:|---:|---:|---:|---:|---:|',
    ...ketQua.map((k) => `| ${k.ten} | \`${k.url}\` | ${k.soYeuCau} | ${k.soLoi}${k.maLoi ? ` (${k.maLoi})` : ''} | ${k.dong} | ${k.tb} | ${k.p95} | ${k.tong} |`),
    ''
  ].join('\n');
  appendFileSync(TEP_GHI, md + '\n', 'utf8');
  console.log(`\nĐã ghi thêm kết quả vào: ${TEP_GHI}`);
}
process.exit(ketQua.some((k) => k.soLoi > 0) ? 1 : 0);
