using Microsoft.AspNetCore.Mvc;
using NCKH.Api.BaoMat;

namespace NCKH.Api.NghiepVu;

/// <summary>Bắt mọi ngoại lệ, trả { thongBao } tiếng Việt với mã HTTP phù hợp.</summary>
public sealed class XuLyLoi
{
    private readonly RequestDelegate _tiepTheo;
    private readonly ILogger<XuLyLoi> _log;

    public XuLyLoi(RequestDelegate tiepTheo, ILogger<XuLyLoi> log)
    {
        _tiepTheo = tiepTheo;
        _log = log;
    }

    public async Task InvokeAsync(HttpContext ctx)
    {
        try
        {
            await _tiepTheo(ctx);
        }
        catch (Exception ex) when (!ctx.Response.HasStarted)
        {
            var (ma, thongBao) = DichLoi.Dich(ex);
            if (ma >= 500) _log.LogError(ex, "Lỗi khi xử lý {Path}", ctx.Request.Path);
            await CauHinhXacThuc.GhiPhanHoiAsync(ctx.Response, ma, thongBao);
        }
    }

    /// <summary>Thay thông báo kiểm tra mô hình mặc định (tiếng Anh) bằng tiếng Việt.</summary>
    public static IActionResult PhanHoiMoHinhSai(ActionContext ctx)
    {
        var truong = ctx.ModelState
            .Where(kv => kv.Value?.Errors.Count > 0)
            .Select(kv => string.IsNullOrEmpty(kv.Key) ? "nội dung yêu cầu" : kv.Key.TrimStart('$', '.'))
            .Distinct()
            .ToList();
        var thongBao = truong.Count == 0
            ? "Dữ liệu gửi lên không hợp lệ."
            : $"Dữ liệu gửi lên không đúng định dạng hoặc thiếu: {string.Join(", ", truong)}.";
        return new BadRequestObjectResult(new { thongBao });
    }
}
