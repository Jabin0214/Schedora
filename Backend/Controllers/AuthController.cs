using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using InspectionApi.Security;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.IdentityModel.Tokens;

namespace InspectionApi.Controllers;

public record LoginRequest(string Username, string Password);
public record LoginResponse(string Token, DateTime ExpiresAt);
public record VerifyResponse(bool Valid, string? Username, DateTime? ExpiresAt);

[ApiController]
[Route("api/auth")]
public class AuthController : ControllerBase
{
    private readonly IConfiguration _configuration;
    private readonly JwtSettings _jwtSettings;
    private readonly ILogger<AuthController> _logger;

    public AuthController(
        IConfiguration configuration,
        JwtSettings jwtSettings,
        ILogger<AuthController> logger)
    {
        _configuration = configuration;
        _jwtSettings = jwtSettings;
        _logger = logger;
    }

    /// <summary>
    /// Login — validates credentials and returns a JWT token.
    /// </summary>
    [HttpPost("login")]
    [AllowAnonymous]
    [EnableRateLimiting(LoginRateLimitPolicy.Name)]
    public IActionResult Login([FromBody] LoginRequest request)
    {
        var expectedUsername = _configuration["Auth:Credentials:Username"] ?? "admin";
        var expectedPassword = _configuration["Auth:Credentials:Password"] ?? "";

        if (string.IsNullOrEmpty(expectedPassword))
        {
            _logger.LogError("Auth password is not configured in appsettings");
            return StatusCode(500, new { message = "认证未配置，请联系管理员" });
        }

        // Both are always checked, so the reply takes as long for a wrong name as for a wrong password.
        var usernameMatches = CredentialCheck.Matches(request.Username, expectedUsername);
        var passwordMatches = CredentialCheck.Matches(request.Password, expectedPassword);
        if (!usernameMatches || !passwordMatches)
        {
            // The typed name is not logged: a password is easily typed into the wrong box.
            _logger.LogWarning("Failed login attempt from {ClientIp}", LoginRateLimitPolicy.GetPartitionKey(HttpContext));
            return Unauthorized(new { message = "用户名或密码错误" });
        }

        var token = GenerateJwtToken(expectedUsername);
        _logger.LogInformation("User '{Username}' logged in successfully", expectedUsername);
        return Ok(token);
    }

    /// <summary>
    /// Verify — check if the current token is valid (used by frontend to restore sessions).
    /// </summary>
    [HttpGet("verify")]
    [Authorize]
    public IActionResult Verify()
    {
        var username = User.Identity?.Name;
        var expClaim = User.FindFirst(JwtRegisteredClaimNames.Exp)?.Value;

        DateTime? expiresAt = null;
        if (long.TryParse(expClaim, out var unixSeconds))
            expiresAt = DateTimeOffset.FromUnixTimeSeconds(unixSeconds).UtcDateTime;

        return Ok(new VerifyResponse(true, username, expiresAt));
    }

    private LoginResponse GenerateJwtToken(string username)
    {
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_jwtSettings.Secret));
        var credentials = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

        var expiresAt = DateTime.UtcNow.AddHours(_jwtSettings.ExpiryHours);
        var claims = new[]
        {
            new Claim(JwtRegisteredClaimNames.Sub, username),
            new Claim(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString()),
            new Claim(ClaimTypes.Name, username),
        };

        var token = new JwtSecurityToken(
            issuer: _jwtSettings.Issuer,
            audience: _jwtSettings.Audience,
            claims: claims,
            expires: expiresAt,
            signingCredentials: credentials
        );

        return new LoginResponse(
            Token: new JwtSecurityTokenHandler().WriteToken(token),
            ExpiresAt: expiresAt
        );
    }
}
