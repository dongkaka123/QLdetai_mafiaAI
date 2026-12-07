import { createContext, useContext } from 'react';

/**
 * Thông tin người dùng của phiên — lấy từ API (/api/xacthuc/toi). Tài khoản không gắn phạm vi Khoa/Đơn vị:
 * BP1 (N1) và BP2 (N2) đều thuộc Ban QLKHQS, quyền chỉ phân theo nhóm N1/N2/N3.
 */
export interface NguoiDung {
  ID_NguoiDung: string;
  TenDangNhap: string;
  HoTen: string;
  ChucVu: string | null;
  ID_Nhom: 'N1' | 'N2' | 'N3';
  TenNhom: string;
}

export interface Quyen {
  nd: NguoiDung;
  laN1: boolean;  // BP1 – Bộ phận hành chính Ban QLKHQS: lập phiếu, xem tra cứu/cảnh báo/báo cáo
  laN2: boolean;  // BP2 – Bộ phận quản lý đề tài Ban QLKHQS: thẩm định, kiểm tra tại chỗ
  laN3: boolean;  // Quản trị hệ thống
}

export function taoQuyen(nd: NguoiDung): Quyen {
  return {
    nd,
    laN1: nd.ID_Nhom === 'N1',
    laN2: nd.ID_Nhom === 'N2',
    laN3: nd.ID_Nhom === 'N3'
  };
}

export const NguCanhPhien = createContext<Quyen | null>(null);

export function useQuyen(): Quyen {
  const q = useContext(NguCanhPhien);
  if (!q) throw new Error('Chưa đăng nhập.');
  return q;
}
