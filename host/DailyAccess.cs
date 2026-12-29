using System.Security.Cryptography;
using System.Text.Json.Nodes;
using Microsoft.Data.Sqlite;
using System.Globalization;

// Access state stays on this PC. Restoring an older planner must never reset the PIN.
sealed class DailyAccess : IDisposable
{
    readonly SqliteConnection db;
    readonly Func<DateTimeOffset> clock;
    string? session;
    DateTimeOffset Now => clock();
    string Day => Now.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
    public bool Open => session != null && session == Day;
    public bool Configured => Query("SELECT 1 FROM credential WHERE id=1") != null;
    public void Lock() => session = null;
    public DailyAccess(string directory, Func<DateTimeOffset>? time = null)
    {
        clock = time ?? (() => DateTimeOffset.Now);
        Directory.CreateDirectory(directory);
        db = new SqliteConnection(new SqliteConnectionStringBuilder { DataSource = Path.Combine(directory, "access.sqlite"), Pooling = false }.ToString());
        db.Open();
        Run("""
 PRAGMA synchronous=FULL;
 CREATE TABLE IF NOT EXISTS credential(id INTEGER PRIMARY KEY CHECK(id=1),salt BLOB NOT NULL,verifier BLOB NOT NULL,failures INTEGER NOT NULL DEFAULT 0,retry INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE IF NOT EXISTS logins(day TEXT PRIMARY KEY,first_access TEXT NOT NULL,last_access TEXT NOT NULL,unlocks INTEGER NOT NULL CHECK(unlocks>0)) STRICT;
 """);
    }
    public void Dispose() => db.Dispose();
    SqliteCommand Cmd(string sql, params object[] args)
    {
        var c = db.CreateCommand(); c.CommandText = sql;
        for (var j = 0; j < args.Length; j++) c.Parameters.AddWithValue("$p" + j, args[j]); return c;
    }
    object? Query(string sql, params object[] args) { using var c = Cmd(sql, args); return c.ExecuteScalar(); }
    void Run(string sql, params object[] args) { using var c = Cmd(sql, args); c.ExecuteNonQuery(); }
    static void Validate(string pin) { if (pin.Length != 4 || !pin.All(char.IsAsciiDigit)) throw new ArgumentException("Use exactly four digits."); }
    static byte[] Derive(string pin, byte[] salt) => Rfc2898DeriveBytes.Pbkdf2(pin, salt, 600000, HashAlgorithmName.SHA256, 32);
    void Set(string pin, bool setup)
    {
        Validate(pin); var salt = RandomNumberGenerator.GetBytes(16);
        Run(setup ? "INSERT INTO credential(id,salt,verifier) VALUES(1,$p0,$p1)" : "UPDATE credential SET salt=$p0,verifier=$p1,failures=0,retry=0 WHERE id=1", salt, Derive(pin, salt));
    }
    void Check(string pin)
    {
        Validate(pin);
        if (!Configured) throw new InvalidOperationException("Set up your PIN first.");
        var wait = (long)Query("SELECT retry FROM credential")! - Now.ToUnixTimeSeconds();
        if (wait > 0) throw new UnauthorizedAccessException($"Try again in {wait} seconds.");
        var salt = (byte[])Query("SELECT salt FROM credential")!;
        if (!CryptographicOperations.FixedTimeEquals((byte[])Query("SELECT verifier FROM credential")!, Derive(pin, salt)))
        {
            var attempts = (long)Query("SELECT failures FROM credential")! + 1;
            long delay = attempts < 5 ? 0 : Math.Min(900, 30L << (int)Math.Min(5, attempts - 5));
            Run("UPDATE credential SET failures=$p0,retry=$p1", attempts, Now.ToUnixTimeSeconds() + delay);
            throw new UnauthorizedAccessException(delay == 0 ? "Incorrect PIN. Try again." : $"Too many attempts. Try again in {delay} seconds.");
        }
    }
    public string Unlock(string pin, bool setup = false)
    {
        if (setup && Configured) throw new InvalidOperationException("A PIN already exists.");
        if (!setup) Check(pin);
        var now = Now; var day = now.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture); var stamp = now.ToString("O", CultureInfo.InvariantCulture);
        Run("BEGIN IMMEDIATE");
        try
        {
            if (setup) Set(pin, true);
            Run("UPDATE credential SET failures=0,retry=0");
            Run("INSERT INTO logins VALUES($p0,$p1,$p1,1) ON CONFLICT(day) DO UPDATE SET last_access=excluded.last_access,unlocks=unlocks+1", day, stamp);
            Run("COMMIT"); session = day; return day;
        }
        catch { Run("ROLLBACK"); throw; }
    }
    public void Change(string oldPin, string pin)
    {
        if (!Open) throw new UnauthorizedAccessException("Unlock first.");
        Check(oldPin); Set(pin, false);
    }
    public object History()
    {
        if (!Open) throw new UnauthorizedAccessException("Unlock first.");
        using var cmd = Cmd("SELECT day,first_access,last_access,unlocks FROM logins ORDER BY day DESC");
        using var rows = cmd.ExecuteReader(); var data = new List<object>();
        while (rows.Read()) data.Add(new { day = rows.GetString(0), first = rows.GetString(1), last = rows.GetString(2), count = rows.GetInt32(3) });
        return data;
    }
}
