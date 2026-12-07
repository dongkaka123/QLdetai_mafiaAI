using System.Data;
using Dapper;

namespace NCKH.Api.DuLieu;

/// <summary>
/// Cấp mã tự động theo quy ước của dữ liệu mẫu:
///   Đề tài : YY.KVT.NN        (YY = 2 số cuối năm bắt đầu năm học, ví dụ 26.KA.07)
///   Phiếu  : DX|DK|TD|NT|KT-YYYY-NNN (YYYY = năm bắt đầu năm học, ví dụ DX-2026-004)
///   Tài khoản: TKnn; sao lưu: SL-yyyyMMdd-NN
/// Lấy số lớn nhất + 1 trong giao dịch với UPDLOCK, HOLDLOCK để hai người lập cùng lúc
/// không nhận trùng mã.
/// </summary>
public static class CapMa
{
    private static async Task<int> SoLonNhatAsync(IDbConnection cn, IDbTransaction tx, string bang, string cot, string tienTo)
    {
        // bang/cot là hằng trong mã nguồn, không lấy từ người dùng.
        var sql = $@"
SELECT MAX(TRY_CAST(SUBSTRING({cot}, LEN(@tienTo) + 1, 20) AS INT))
  FROM dbo.{bang} WITH (UPDLOCK, HOLDLOCK)
 WHERE LEFT({cot}, LEN(@tienTo)) = @tienTo;";
        return await cn.ExecuteScalarAsync<int?>(sql, new { tienTo }, tx) ?? 0;
    }

    public static string NamBatDau(string idNamHoc) => idNamHoc[..4];

    public static async Task<string> MaDeTaiTiepAsync(IDbConnection cn, IDbTransaction tx, string idNamHoc, string idKvt, int lechThem = 0)
    {
        var tienTo = $"{idNamHoc.Substring(2, 2)}.{idKvt}.";
        var so = await SoLonNhatAsync(cn, tx, "DETAI", "ID_DeTai", tienTo) + 1 + lechThem;
        return $"{tienTo}{so:D2}";
    }

    public static async Task<string> MaPhieuTiepAsync(IDbConnection cn, IDbTransaction tx, string loai, string idNamHoc)
    {
        var (bang, cot) = loai switch
        {
            "DX" => ("PHIEUDEXUAT", "ID_PhieuDX"),
            "DK" => ("PHIEUDANGKY", "ID_PhieuDK"),
            "TD" => ("PHIEUTIENDO", "ID_PhieuTD"),
            "NT" => ("PHIEUNGHIEMTHU", "ID_PhieuNT"),
            "KT" => ("KIEMTRATAICHO", "ID_KiemTra"),
            _ => throw new ArgumentOutOfRangeException(nameof(loai))
        };
        var tienTo = $"{loai}-{NamBatDau(idNamHoc)}-";
        var so = await SoLonNhatAsync(cn, tx, bang, cot, tienTo) + 1;
        return $"{tienTo}{so:D3}";
    }

    public static async Task<string> MaTaiKhoanTiepAsync(IDbConnection cn, IDbTransaction tx)
    {
        var so = await SoLonNhatAsync(cn, tx, "TAIKHOAN", "ID_NguoiDung", "TK") + 1;
        return $"TK{so:D2}";
    }

    public static async Task<string> MaSaoLuuTiepAsync(IDbConnection cn, IDbTransaction tx, DateTime ngay)
    {
        var tienTo = $"SL-{ngay:yyyyMMdd}-";
        var so = await SoLonNhatAsync(cn, tx, "LICHSU_SAOLUU", "ID_BanSao", tienTo) + 1;
        return $"{tienTo}{so:D2}";
    }
}
