using System.Security.Claims;
using System.Text.Json;
using Dapper;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;
using NCKH.Api.DuLieu;

namespace NCKH.Api.BaoMat;

public static class VaiTro
{
    public const string N1 = "N1";
    public const string N2 = "N2";
    public const string N3 = "N3";
    public const string N1N2 = "N1,N2";
    public const string TatCa = "N1,N2,N3";
}

/// <summary>
/// Cấu hình JwtBearer: sau khi chữ ký hợp lệ, đối chiếu jti với PHIEN_DANGNHAP
/// (chưa thu hồi, chưa hết hạn) và trạng thái tài khoản (chưa khóa). Nhóm quyền lấy từ CSDL,
/// gắn vào claim "role" và HttpContext.Items.
/// </summary>
public static class CauHinhXacThuc
{
    private const string SqlNapPhien = @"
SELECT p.ID_Phien, p.HetHan, t.ID_NguoiDung, t.TenDangNhap, t.HoTen, t.BiKhoa, tn.ID_Nhom
  FROM dbo.PHIEN_DANGNHAP AS p
  JOIN dbo.TAIKHOAN AS t ON t.ID_NguoiDung = p.ID_NguoiDung
  LEFT JOIN dbo.TAIKHOAN_NHOM AS tn ON tn.ID_NguoiDung = t.ID_NguoiDung
 WHERE p.ID_Phien = @jti AND p.ID_NguoiDung = @sub
   AND p.DaThuHoi = 0 AND p.HetHan > SYSDATETIME();";

    private sealed class DongPhien
    {
        public string ID_Phien { get; set; } = "";
        public DateTime HetHan { get; set; }
        public string ID_NguoiDung { get; set; } = "";
        public string TenDangNhap { get; set; } = "";
        public string HoTen { get; set; } = "";
        public bool BiKhoa { get; set; }
        public string? ID_Nhom { get; set; }
    }

    public static IServiceCollection ThemXacThuc(this IServiceCollection dichVu, IConfiguration cauHinh)
    {
        dichVu.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
            .AddJwtBearer(o =>
            {
                o.MapInboundClaims = false;
                o.TokenValidationParameters = new TokenValidationParameters
                {
                    ValidateIssuer = true,
                    ValidIssuer = cauHinh["Jwt:NguonPhat"],
                    ValidateAudience = true,
                    ValidAudience = cauHinh["Jwt:DoiTuong"],
                    ValidateIssuerSigningKey = true,
                    IssuerSigningKey = DichVuToken.LayKhoa(cauHinh),
                    ValidateLifetime = true,
                    ClockSkew = TimeSpan.Zero,
                    NameClaimType = "sub",
                    RoleClaimType = "role"
                };
                o.Events = new JwtBearerEvents
                {
                    OnTokenValidated = KiemTraPhienAsync,
                    OnChallenge = async ctx =>
                    {
                        ctx.HandleResponse();
                        await GhiPhanHoiAsync(ctx.Response, 401,
                            "Phiên đăng nhập không hợp lệ, đã hết hạn hoặc đã bị thu hồi. Vui lòng đăng nhập lại.");
                    },
                    OnForbidden = async ctx =>
                    {
                        // 03.00.02 Kiểm tra quyền: ghi nhận lần bị từ chối
                        var nd = ctx.HttpContext.Items[NguoiDungPhien.KhoaItems] as NguoiDungPhien;
                        var nk = ctx.HttpContext.RequestServices.GetRequiredService<GhiNhatKy>();
                        await nk.GhiRiengAsync(nd?.ID_NguoiDung, MaChucNang.KiemTraQuyen,
                            $"{ctx.Request.Method} {ctx.Request.Path}", HanhDongTheoPhuongThuc(ctx.Request.Method),
                            "Thất bại", $"Từ chối truy cập: nhóm {nd?.ID_Nhom} không có quyền với chức năng này.");
                        await GhiPhanHoiAsync(ctx.Response, 403, "Bạn không có quyền thực hiện chức năng này.");
                    }
                };
            });
        dichVu.AddAuthorization();
        return dichVu;
    }

    private static async Task KiemTraPhienAsync(TokenValidatedContext ctx)
    {
        var sub = ctx.Principal?.FindFirst("sub")?.Value;
        var jti = ctx.Principal?.FindFirst("jti")?.Value;
        if (string.IsNullOrEmpty(sub) || string.IsNullOrEmpty(jti))
        {
            ctx.Fail("Thẻ thiếu sub/jti.");
            return;
        }

        var csdl = ctx.HttpContext.RequestServices.GetRequiredService<KetNoiCsdl>();
        await using var cn = csdl.TaoKetNoi();
        var dong = await cn.QuerySingleOrDefaultAsync<DongPhien>(SqlNapPhien, new { jti, sub });

        if (dong == null) { ctx.Fail("Phiên đã thu hồi hoặc hết hạn."); return; }
        if (dong.BiKhoa) { ctx.Fail("Tài khoản đã bị khóa."); return; }
        if (dong.ID_Nhom == null) { ctx.Fail("Tài khoản chưa được cấp nhóm quyền."); return; }

        var nd = new NguoiDungPhien
        {
            ID_Phien = dong.ID_Phien.Trim(),
            ID_NguoiDung = dong.ID_NguoiDung,
            TenDangNhap = dong.TenDangNhap,
            HoTen = dong.HoTen,
            ID_Nhom = dong.ID_Nhom,
            HetHan = dong.HetHan
        };
        ctx.HttpContext.Items[NguoiDungPhien.KhoaItems] = nd;
        (ctx.Principal!.Identity as ClaimsIdentity)!.AddClaim(new Claim("role", dong.ID_Nhom));
    }

    public static string HanhDongTheoPhuongThuc(string phuongThuc) => phuongThuc.ToUpperInvariant() switch
    {
        "POST" => HanhDong.Them,
        "PUT" or "PATCH" => HanhDong.Sua,
        "DELETE" => HanhDong.Xoa,
        _ => HanhDong.Xem
    };

    public static async Task GhiPhanHoiAsync(HttpResponse phanHoi, int maTrangThai, string thongBao)
    {
        phanHoi.StatusCode = maTrangThai;
        phanHoi.ContentType = "application/json; charset=utf-8";
        await phanHoi.WriteAsync(JsonSerializer.Serialize(new { thongBao }));
    }
}
