using Microsoft.Data.SqlClient;

namespace NCKH.Api.DuLieu;

public sealed class KetNoiCsdl
{
    private readonly string _chuoiKetNoi;

    public KetNoiCsdl(IConfiguration cauHinh) =>
        _chuoiKetNoi = cauHinh.GetConnectionString("CsdlChinh")
                       ?? throw new InvalidOperationException("Thiếu chuỗi kết nối CsdlChinh.");

    /// <summary>Tạo kết nối chưa mở (Dapper tự mở khi cần).</summary>
    public SqlConnection TaoKetNoi() => new(_chuoiKetNoi);

    public async Task<SqlConnection> MoKetNoiAsync()
    {
        var cn = new SqlConnection(_chuoiKetNoi);
        await cn.OpenAsync();
        return cn;
    }
}
