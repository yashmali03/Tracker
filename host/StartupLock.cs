using System.Security.Cryptography;
sealed class StartupLock(string root)
{
    readonly string file = Path.Combine(root, "startup.lock");
    public bool Enabled => File.Exists(file);
    static byte[] Derive(string phrase, byte[] salt) => Rfc2898DeriveBytes.Pbkdf2(phrase, salt, 600000, HashAlgorithmName.SHA256, 32);
    public bool Verify(string phrase)
    {
        var data = File.ReadAllBytes(file);
        return data.Length == 48 && CryptographicOperations.FixedTimeEquals(data[16..], Derive(phrase, data[..16]));
    }
    public void Set(string phrase)
    {
        if (Enabled || phrase.Length < 6) throw new InvalidOperationException("Choose at least six characters.");
        var salt = RandomNumberGenerator.GetBytes(16);
        File.WriteAllBytes(file + ".tmp", [.. salt, .. Derive(phrase, salt)]);
        File.Move(file + ".tmp", file);
    }
    public void Remove(string phrase)
    {
        if (!Verify(phrase)) throw new UnauthorizedAccessException("Incorrect passphrase.");
        File.Delete(file);
    }
    public bool Prompt()
    {
        if (!Enabled) return true;
        return ArkNotice.Show("Unlock your workspace", "Enter your previous startup passphrase.", Verify);
    }
}
