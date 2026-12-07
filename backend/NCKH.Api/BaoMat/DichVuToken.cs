using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.IdentityModel.Tokens;

namespace NCKH.Api.BaoMat;

/// <summary>
/// Phát JWT chỉ mang sub (ID_NguoiDung) và jti (ID_Phien). Nhóm quyền, phạm vi KHÔNG nằm
/// trong thẻ mà được tra lại từ CSDL ở mỗi yêu cầu, nên khóa tài khoản / đổi nhóm / đăng xuất
/// có hiệu lực ngay.
/// </summary>
public sealed class DichVuToken
{
    private readonly IConfiguration _cauHinh;

    public DichVuToken(IConfiguration cauHinh) => _cauHinh = cauHinh;

    public static SymmetricSecurityKey LayKhoa(IConfiguration cauHinh) =>
        new(Encoding.UTF8.GetBytes(cauHinh["Jwt:KhoaBiMat"]
            ?? throw new InvalidOperationException("Thiếu cấu hình Jwt:KhoaBiMat.")));

    public string Phat(string idNguoiDung, string idPhien, DateTime batDauLocal, DateTime hetHanLocal)
    {
        var thongTinKy = new SigningCredentials(LayKhoa(_cauHinh), SecurityAlgorithms.HmacSha256);
        var token = new JwtSecurityToken(
            issuer: _cauHinh["Jwt:NguonPhat"],
            audience: _cauHinh["Jwt:DoiTuong"],
            claims: new[]
            {
                new Claim(JwtRegisteredClaimNames.Sub, idNguoiDung),
                new Claim(JwtRegisteredClaimNames.Jti, idPhien)
            },
            notBefore: batDauLocal.ToUniversalTime(),
            expires: hetHanLocal.ToUniversalTime(),
            signingCredentials: thongTinKy);
        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}
