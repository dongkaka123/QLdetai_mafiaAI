using System.Reflection;
using Microsoft.AspNetCore.Mvc;
using Microsoft.OpenApi.Models;
using NCKH.Api.BaoMat;
using NCKH.Api.DuLieu;
using NCKH.Api.NghiepVu;

var builder = WebApplication.CreateBuilder(args);

// Cổng cố định 5280 (cũng khai trong appsettings.json "Urls")
builder.WebHost.UseUrls(builder.Configuration["Urls"] ?? "http://localhost:5280");

builder.Services.AddSingleton<KetNoiCsdl>();
builder.Services.AddSingleton<GhiNhatKy>();
builder.Services.AddSingleton<DichVuToken>();
builder.Services.AddSingleton<DichVuGhi>();

builder.Services.ThemXacThuc(builder.Configuration);

builder.Services
    .AddControllers()
    .AddJsonOptions(o =>
    {
        // Giữ nguyên tên thuộc tính = tên cột của đặc tả (ID_DeTai, TenDeTai...)
        o.JsonSerializerOptions.PropertyNamingPolicy = null;
        o.JsonSerializerOptions.DictionaryKeyPolicy = null;
    })
    .ConfigureApiBehaviorOptions(o => o.InvalidModelStateResponseFactory = XuLyLoi.PhanHoiMoHinhSai);

builder.Services.AddCors(o => o.AddDefaultPolicy(p => p
    .WithOrigins(builder.Configuration.GetSection("Cors:NguonChoPhep").Get<string[]>() ?? Array.Empty<string>())
    .AllowAnyHeader()
    .AllowAnyMethod()
    .WithExposedHeaders("Content-Disposition")));

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(o =>
{
    o.SwaggerDoc("v1", new OpenApiInfo
    {
        Title = "NCKH.Api — Quản lý đề tài NCKH (Nhóm 13)",
        Version = "v1",
        Description = "M0 Xác thực · M1 Đề xuất · M2 Đăng ký · M3 Tiến độ · M4 Nghiệm thu · " +
                      "M5 Tra cứu & báo cáo · M6 Hỗ trợ quyết định · M7 Quản trị. " +
                      "Đăng nhập ở /api/xacthuc/dangnhap rồi bấm Authorize, dán token."
    });
    o.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Name = "Authorization",
        Type = SecuritySchemeType.Http,
        Scheme = "bearer",
        BearerFormat = "JWT",
        In = ParameterLocation.Header,
        Description = "Dán token nhận được khi đăng nhập (không cần gõ chữ Bearer)."
    });
    o.AddSecurityRequirement(new OpenApiSecurityRequirement
    {
        [new OpenApiSecurityScheme
        {
            Reference = new OpenApiReference { Type = ReferenceType.SecurityScheme, Id = "Bearer" }
        }] = Array.Empty<string>()
    });
    var tepXml = Path.Combine(AppContext.BaseDirectory, $"{Assembly.GetExecutingAssembly().GetName().Name}.xml");
    if (File.Exists(tepXml)) o.IncludeXmlComments(tepXml);
});

var app = builder.Build();

app.UseMiddleware<XuLyLoi>();
app.UseSwagger();
app.UseSwaggerUI(o => o.DocumentTitle = "NCKH.Api — Swagger");
app.UseCors();
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();
app.MapGet("/", () => Results.Redirect("/swagger")).ExcludeFromDescription();

app.Run();
