using System.Security.Cryptography;
using System.Text;

namespace InspectionApi.Security;

public static class CredentialCheck
{
    /// <summary>Compares hashes so the time taken says nothing about how much of the text was right.</summary>
    public static bool Matches(string? presented, string expected) =>
        CryptographicOperations.FixedTimeEquals(
            SHA256.HashData(Encoding.UTF8.GetBytes(presented ?? string.Empty)),
            SHA256.HashData(Encoding.UTF8.GetBytes(expected)));
}
