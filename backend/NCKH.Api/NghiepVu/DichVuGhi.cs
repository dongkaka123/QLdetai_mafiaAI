using System.Data;
using Microsoft.Data.SqlClient;
using NCKH.Api.BaoMat;
using NCKH.Api.DuLieu;

namespace NCKH.Api.NghiepVu;

/// <summary>Kết quả một thao tác ghi: dữ liệu trả về, đối tượng và nội dung ghi nhật ký.</summary>
public sealed record KetQuaGhi<T>(T DuLieu, string DoiTuong, string NoiDung);

/// <summary>
/// Bọc mọi thao tác ghi trong một giao dịch:
///   - thành công: ghi NHATKY "Thành công" TRONG cùng giao dịch rồi commit;
///   - lỗi: rollback, ghi NHATKY "Thất bại" (kèm thông báo tiếng Việt) bằng kết nối riêng,
///     rồi ném lại lỗi để middleware trả về người dùng.
/// </summary>
public sealed class DichVuGhi
{
    private readonly KetNoiCsdl _csdl;
    private readonly GhiNhatKy _nhatKy;

    public DichVuGhi(KetNoiCsdl csdl, GhiNhatKy nhatKy)
    {
        _csdl = csdl;
        _nhatKy = nhatKy;
    }

    public async Task<T> ThucHienAsync<T>(string? idNguoiDung, string maChucNang, string hanhDong,
        string doiTuongMacDinh, Func<SqlConnection, SqlTransaction, Task<KetQuaGhi<T>>> thaoTac)
    {
        await using var cn = await _csdl.MoKetNoiAsync();
        await using var tx = (SqlTransaction)await cn.BeginTransactionAsync(IsolationLevel.ReadCommitted);
        try
        {
            var kq = await thaoTac(cn, tx);
            await _nhatKy.GhiAsync(cn, tx, idNguoiDung, maChucNang, kq.DoiTuong, hanhDong, "Thành công", kq.NoiDung);
            await tx.CommitAsync();
            return kq.DuLieu;
        }
        catch (Exception ex)
        {
            try { await tx.RollbackAsync(); } catch (InvalidOperationException) { /* giao dịch đã bị CSDL hủy */ }
            var (_, thongBao) = DichLoi.Dich(ex);
            await _nhatKy.GhiRiengAsync(idNguoiDung, maChucNang, doiTuongMacDinh, hanhDong, "Thất bại", thongBao);
            throw;
        }
    }

    public Task<T> ThucHienAsync<T>(NguoiDungPhien nd, string maChucNang, string hanhDong,
        string doiTuongMacDinh, Func<SqlConnection, SqlTransaction, Task<KetQuaGhi<T>>> thaoTac) =>
        ThucHienAsync(nd.ID_NguoiDung, maChucNang, hanhDong, doiTuongMacDinh, thaoTac);
}
