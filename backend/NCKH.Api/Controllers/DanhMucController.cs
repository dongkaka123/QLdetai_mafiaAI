using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NCKH.Api.BaoMat;
using NCKH.Api.DuLieu;

namespace NCKH.Api.Controllers;

/// <summary>Danh mục chỉ đọc cho mọi nhóm (ma trận quyền 4.3: N1, N2 đọc danh mục) — dùng cho ô chọn trên giao diện.</summary>
[ApiController]
[Route("api/danhmuc")]
[Authorize(Roles = VaiTro.TatCa)]
public sealed class DanhMucController : ControllerBase
{
    private readonly KetNoiCsdl _csdl;

    public DanhMucController(KetNoiCsdl csdl) => _csdl = csdl;

    /// <summary>Năm học và các tham số điều hành (hạn R1, định mức R2, R3, R4, kế hoạch tiến độ).</summary>
    [HttpGet("namhoc")]
    public async Task<IActionResult> NamHoc()
    {
        await using var cn = _csdl.TaoKetNoi();
        return Ok(await cn.QueryAsync("SELECT * FROM dbo.NAMHOC ORDER BY ID_NamHoc DESC;"));
    }

    /// <summary>Danh mục khoa, viện, trung tâm.</summary>
    [HttpGet("khoa")]
    public async Task<IActionResult> Khoa()
    {
        await using var cn = _csdl.TaoKetNoi();
        return Ok(await cn.QueryAsync("SELECT * FROM dbo.KHOAVIENTRUNGTAM ORDER BY ID_KVT;"));
    }

    /// <summary>Danh mục đơn vị quản lý học viên.</summary>
    [HttpGet("donvi")]
    public async Task<IActionResult> DonVi()
    {
        await using var cn = _csdl.TaoKetNoi();
        return Ok(await cn.QueryAsync("SELECT * FROM dbo.DONVI ORDER BY ID_DonVi;"));
    }
}
