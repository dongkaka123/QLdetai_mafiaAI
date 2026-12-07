using System.Data;
using Dapper;
using Microsoft.Data.SqlClient;

namespace NCKH.Api.DuLieu;

/// <summary>Ghi NHATKY (chỉ INSERT; CSDL chặn UPDATE/DELETE bằng trigger).</summary>
public sealed class GhiNhatKy
{
    private const string SqlGhi = @"
INSERT INTO dbo.NHATKY (ID_NguoiDung, MaChucNang, DoiTuong, HanhDong, KetQua, NoiDung)
VALUES (@ID_NguoiDung, @MaChucNang, @DoiTuong, @HanhDong, @KetQua, @NoiDung);";

    private readonly KetNoiCsdl _csdl;
    private readonly ILogger<GhiNhatKy> _log;

    public GhiNhatKy(KetNoiCsdl csdl, ILogger<GhiNhatKy> log)
    {
        _csdl = csdl;
        _log = log;
    }

    private static object ThamSo(string? idNguoiDung, string maChucNang, string? doiTuong,
                                 string hanhDong, string ketQua, string? noiDung) => new
    {
        ID_NguoiDung = idNguoiDung,
        MaChucNang = maChucNang,
        DoiTuong = Cat(doiTuong, 200),
        HanhDong = hanhDong,
        KetQua = Cat(ketQua, 200),
        NoiDung = Cat(noiDung, 2000)
    };

    private static string? Cat(string? s, int toiDa) => s == null || s.Length <= toiDa ? s : s[..toiDa];

    /// <summary>Ghi trong cùng giao dịch với thao tác nghiệp vụ (thành công thì cùng được lưu).</summary>
    public Task GhiAsync(IDbConnection cn, IDbTransaction? tx, string? idNguoiDung, string maChucNang,
                         string? doiTuong, string hanhDong, string ketQua, string? noiDung) =>
        cn.ExecuteAsync(SqlGhi, ThamSo(idNguoiDung, maChucNang, doiTuong, hanhDong, ketQua, noiDung), tx);

    /// <summary>Ghi bằng kết nối riêng (dùng khi thao tác chính đã rollback hoặc không có giao dịch).</summary>
    public async Task GhiRiengAsync(string? idNguoiDung, string maChucNang, string? doiTuong,
                                    string hanhDong, string ketQua, string? noiDung)
    {
        try
        {
            await using var cn = _csdl.TaoKetNoi();
            await GhiAsync(cn, null, idNguoiDung, maChucNang, doiTuong, hanhDong, ketQua, noiDung);
        }
        catch (SqlException ex)
        {
            // Không để lỗi ghi nhật ký che mất lỗi gốc trả cho người dùng.
            _log.LogError(ex, "Không ghi được NHATKY ({Ma}, {DoiTuong}).", maChucNang, doiTuong);
        }
    }

    /// <summary>Tham số GhiTruyXuat của CAUHINH_NHATKY: '1' thì ghi cả thao tác Xem (tra cứu, báo cáo).</summary>
    public async Task<bool> CoGhiTruyXuatAsync()
    {
        await using var cn = _csdl.TaoKetNoi();
        var giaTri = await cn.ExecuteScalarAsync<string?>(
            "SELECT GiaTri FROM dbo.CAUHINH_NHATKY WHERE MaCauHinh = 'GhiTruyXuat';");
        return giaTri == "1";
    }

    /// <summary>Ghi một dòng "Xem" nếu cấu hình GhiTruyXuat = '1'.</summary>
    public async Task GhiTruyXuatAsync(string idNguoiDung, string maChucNang, string doiTuong, string? noiDung)
    {
        if (await CoGhiTruyXuatAsync())
            await GhiRiengAsync(idNguoiDung, maChucNang, doiTuong, HanhDong.Xem, "Thành công", noiDung);
    }
}
