using System.Security.Cryptography;

namespace NCKH.Api.BaoMat;

/// <summary>
/// Băm mật khẩu PBKDF2-SHA256 (Q19). Chuỗi lưu: PBKDF2$&lt;số vòng&gt;$&lt;muối base64&gt;$&lt;băm base64&gt;.
/// Khớp với chuỗi băm đã sinh sẵn trong 02_seed.sql (100.000 vòng, muối 16 byte, băm 32 byte).
/// </summary>
public static class BamMatKhau
{
    private const int SoVong = 100_000;
    private const int DoDaiMuoi = 16;
    private const int DoDaiBam = 32;

    public static string Bam(string matKhau)
    {
        var muoi = RandomNumberGenerator.GetBytes(DoDaiMuoi);
        var bam = Rfc2898DeriveBytes.Pbkdf2(matKhau, muoi, SoVong, HashAlgorithmName.SHA256, DoDaiBam);
        return $"PBKDF2${SoVong}${Convert.ToBase64String(muoi)}${Convert.ToBase64String(bam)}";
    }

    public static bool KiemTra(string matKhau, string chuoiDaLuu)
    {
        var phan = chuoiDaLuu.Split('$');
        if (phan.Length != 4 || phan[0] != "PBKDF2" || !int.TryParse(phan[1], out var soVong) || soVong <= 0)
            return false;
        byte[] muoi, bamLuu;
        try
        {
            muoi = Convert.FromBase64String(phan[2]);
            bamLuu = Convert.FromBase64String(phan[3]);
        }
        catch (FormatException)
        {
            return false;
        }
        var bam = Rfc2898DeriveBytes.Pbkdf2(matKhau, muoi, soVong, HashAlgorithmName.SHA256, bamLuu.Length);
        return CryptographicOperations.FixedTimeEquals(bam, bamLuu);
    }
}
