using System.Security.Cryptography;

// ARKBAK01 | 16-byte salt | 12-byte nonce | 16-byte authentication tag | ciphertext
static class ProtectedCopy
{
    const int Header = 52, Limit = 128 * 1024 * 1024;
    static ReadOnlySpan<byte> Magic => "ARKBAK01"u8;
    static void Transform(string source, string target, string passphrase, bool encrypt)
    {
        if (string.IsNullOrWhiteSpace(passphrase) || passphrase.Length < 12 || passphrase.Length > 256) throw new ArgumentException("Use a backup password of 12–256 characters.");
        using var file = new FileStream(source, FileMode.Open, FileAccess.Read, FileShare.Read);
        long length = file.Length - (encrypt ? 0 : Header);
        if (length <= 0 || length > Limit) throw new InvalidDataException("Protected backups support databases up to 128 MiB.");
        var header = new byte[Header];
        if (encrypt) { Magic.CopyTo(header); RandomNumberGenerator.Fill(header.AsSpan(8, 28)); }
        else { file.ReadExactly(header); if (!header.AsSpan(0, 8).SequenceEqual(Magic)) throw new InvalidDataException("Unrecognized protected backup."); }
        var input = new byte[(int)length]; var output = new byte[input.Length];
        var key = Rfc2898DeriveBytes.Pbkdf2(passphrase, header.AsSpan(8, 16), 600000, HashAlgorithmName.SHA256, 32);
        try
        {
            file.ReadExactly(input);
            using var cipher = new AesGcm(key, 16);
            var nonce = header.AsSpan(24, 12); var tag = header.AsSpan(36, 16); var metadata = header.AsSpan(0, 36);
            if (encrypt) cipher.Encrypt(nonce, input, output, tag, metadata);
            else cipher.Decrypt(nonce, input, tag, output, metadata);
            using var destination = new FileStream(target, FileMode.CreateNew, FileAccess.Write, FileShare.None);
            if (encrypt) destination.Write(header);
            destination.Write(output); destination.Flush(true);
        }
        catch (AuthenticationTagMismatchException) { throw new InvalidDataException("Incorrect password or damaged backup."); }
        finally { CryptographicOperations.ZeroMemory(key); CryptographicOperations.ZeroMemory(input); CryptographicOperations.ZeroMemory(output); }
    }
    public static void Seal(string source, string target, string password) => Transform(source, target, password, true);
    public static void Open(string source, string target, string password) => Transform(source, target, password, false);
}
