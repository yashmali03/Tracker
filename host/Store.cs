using System.Security.Cryptography;
using Microsoft.Data.Sqlite;
using System.Text.Json;
using System.Text.Json.Nodes;

sealed class Store : IDisposable
{
    readonly SqliteConnection db;
    readonly string folder;
    static SqliteConnection Open(string path, bool read = false)
    {
        var c = new SqliteConnection(new SqliteConnectionStringBuilder { DataSource = path, Pooling = false, ForeignKeys = true, Mode = read ? SqliteOpenMode.ReadOnly : SqliteOpenMode.ReadWriteCreate }.ToString());
        c.Open(); return c;
    }
    public Store(string root)
    {
        folder = Directory.CreateDirectory(Path.Combine(root, "Backups")).FullName;
        db = Open(Path.Combine(root, "ark.sqlite"));
        var v = Migrate();
        Run("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;");
        if (v != 0 && !List().Any(x => x.StartsWith($"auto-{DateTime.Now:yyyyMMdd}"))) Backup("auto");
    }
    long Migrate()
    {
        using var version = Query("PRAGMA user_version"); var v = (long)version.ExecuteScalar()!;
        if (v > 5) throw new InvalidDataException("Unsupported database version");
        if (v is 2 or 3 or 4) Backup("before-upgrade");
        for (long j = v + 1; j <= 5; j++)
        {
            using var input = typeof(Store).Assembly.GetManifestResourceStream($"Ark.{j:000}.sql")!;
            using var reader = new StreamReader(input);
            Run(reader.ReadToEnd());
        }
        return v;
    }
    public void Dispose() => db.Dispose();
    SqliteCommand Query(string sql, params object[] args)
    {
        var cmd = db.CreateCommand(); cmd.CommandText = sql;
        for (int i = 0; i < args.Length; i++) cmd.Parameters.AddWithValue("$p" + i, args[i]);
        return cmd;
    }
    void Run(string sql, params object[] args) { using var cmd = Query(sql, args); cmd.ExecuteNonQuery(); }
    string[] Rows(string sql, params object[] args)
    {
        using var cmd = Query(sql, args); using var r = cmd.ExecuteReader(); var list = new List<string>();
        while (r.Read()) list.Add(r.GetString(0)); return list.ToArray();
    }
    string[] List() => Directory.GetFiles(folder, "*.sqlite").Concat(Directory.GetFiles(folder, "*.ark")).Concat(Directory.GetFiles(folder,"*.winbak")).Select(x => Path.GetFileName(x)!).OrderDescending().ToArray();
    static void Verify(SqliteConnection c)
    {
        using var cmd = c.CreateCommand(); cmd.CommandText = "PRAGMA integrity_check";
        if ((string?)cmd.ExecuteScalar() != "ok") throw new InvalidDataException("Database integrity check failed.");
        cmd.CommandText = "SELECT user_version FROM pragma_user_version WHERE user_version IN (2,3,4,5) AND NOT EXISTS(SELECT 1 FROM pragma_foreign_key_check) AND NOT EXISTS(SELECT 1 FROM records WHERE NOT json_valid(details))";
        if (cmd.ExecuteScalar() == null) throw new InvalidDataException("Incompatible or damaged backup.");
    }
    string Backup(string label)
    {
        var name = $"{label}-{DateTime.Now:yyyyMMdd-HHmmss-fffffff}.sqlite";
        var path = Path.Combine(folder, name);
        using (var dest = Open(path + ".partial")) { db.BackupDatabase(dest); Verify(dest); }
        if (label == "auto" && new FileInfo(path + ".partial").Length <= 128L*1024*1024)
        {
            var target = Path.ChangeExtension(path, ".winbak");
            try {
                var bytes = File.ReadAllBytes(path + ".partial");
                try {
                    var encrypted = ProtectedData.Protect(bytes, null, DataProtectionScope.CurrentUser);
                    File.WriteAllBytes(target + ".partial", encrypted);
                    File.Move(target + ".partial", target);
                    name = Path.GetFileName(target);
                } finally { CryptographicOperations.ZeroMemory(bytes); }
            } finally { File.Delete(path + ".partial"); File.Delete(target + ".partial"); }
        }
        else File.Move(path + ".partial", path);
        if (label == "auto") foreach (var old in List().Where(x => x.StartsWith("auto-")).Skip(7)) File.Delete(Path.Combine(folder, old));
        return name;
    }
    const string Projection = """
    SELECT id,updated,CASE WHEN kind IN ('Habit','Tracker')
    THEN json_set(details,'$.logs',json((SELECT json_group_object(day,amount) FROM tracking WHERE owner=records.id)),
    '$.readings',(SELECT json_group_object(day,json(readings)) FROM tracking WHERE owner=records.id AND readings IS NOT NULL))
    ELSE details END AS payload FROM records
    """;
    void Save(JsonArray changes)
    {
        Run("BEGIN IMMEDIATE");
        try
        {
            foreach (var n in changes)
            {
                var item = n!.DeepClone().AsObject();
                string Get(string key) => item[key]?.GetValue<string>() ?? "";
                var id = Get("id"); var kind = Get("kind");
                if (kind == "delete") { Run("DELETE FROM records WHERE id=$p0", id); continue; }
                if (!"Task Event Project Note Habit Goal Journal Tracker Review Time Settings Timer Reminder Transaction Budget Executive".Split().Contains(kind)) throw new InvalidDataException("Unknown record type");
                string doc = "";
                if (item.ContainsKey("rich") || item.ContainsKey("markdown"))
                {
                    doc = JsonSerializer.Serialize(new { rich = Get("rich"), markdown = Get("markdown") });
                    item.Remove("rich"); item.Remove("markdown");
                }
                if (kind != "Settings" && kind != "Timer")
                {
                    Run("INSERT INTO history(id,revision) SELECT id,payload FROM (" + Projection + ") WHERE id=$p0 AND (payload<>$p1 OR ($p2<>\u0027\u0027 AND NOT EXISTS(SELECT 1 FROM documents WHERE owner=$p0 AND data=$p2)))", id, item.ToJsonString(), doc);
                    Run("DELETE FROM history WHERE id=$p0 AND seq NOT IN (SELECT seq FROM history WHERE id=$p0 ORDER BY seq DESC LIMIT 50)", id);
                }
                var logs = item["logs"]?.ToJsonString() ?? "{}";
                var readings = Get("readings");
                if (kind is "Habit" or "Tracker") { item.Remove("logs"); item.Remove("readings"); }
                Run("INSERT INTO records VALUES($p0,$p1,$p2,$p3,$p4,$p5) ON CONFLICT(id) DO UPDATE SET title=excluded.title,day=excluded.day,updated=excluded.updated,details=excluded.details,kind=excluded.kind", id, kind, Get("title"), Get("day"), Get("updated"), item.ToJsonString());
                if (doc != "") Run("INSERT INTO documents VALUES($p0,$p1) ON CONFLICT(owner) DO UPDATE SET data=excluded.data", id, doc);
                if (kind is "Habit" or "Tracker")
                {
                    Run("DELETE FROM tracking WHERE owner=$p0 AND day NOT IN (SELECT key FROM json_each($p1))", id, logs);
                    Run("""
                    INSERT INTO tracking(owner,day,amount,readings)
                    SELECT $p0,j.key,j.value,r.value FROM json_each($p1) j LEFT JOIN json_each($p2) r ON j.key=r.key WHERE true
                    ON CONFLICT(owner,day) DO UPDATE SET amount=excluded.amount,readings=excluded.readings
                    WHERE amount IS NOT excluded.amount OR readings IS NOT excluded.readings
                    """, id, logs, readings == "" ? "{}" : readings);
                }
                Run("DELETE FROM links WHERE source=$p0", id);
            }
            foreach (var n in changes) foreach (var key in new[] { "project", "goal", "task", "note", "dependency", "parent" })
            {
                if (n![key]?.GetValue<string>() is { Length: > 0 } target)
                    Run("INSERT OR IGNORE INTO links SELECT $p0,id,$p2 FROM records WHERE id=$p1", n["id"]!.GetValue<string>(), target, key);
            }
            foreach (var n in changes) foreach (var id in (n!["links"]?.GetValue<string>() ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries))
                Run("INSERT OR IGNORE INTO links SELECT $p0,id,'related' FROM records WHERE id=$p1", n["id"]!.GetValue<string>(), id);
            Run("COMMIT");
        }
        catch { Run("ROLLBACK"); throw; }
    }
    public void Attach(string id, string name, byte[] bytes) => Run("INSERT INTO attachments(owner,name,bytes) VALUES($p0,$p1,$p2)", id, name, bytes);
    public void Detach(string id, long number) => Run("DELETE FROM attachments WHERE owner=$p0 AND id=$p1", id, number);
    public (string name, byte[] data) Attachment(string id, long number)
    {
        using var cmd = Query("SELECT name,bytes FROM attachments WHERE owner=$p0 AND id=$p1", id, number);
        using var r = cmd.ExecuteReader(); if (!r.Read()) throw new FileNotFoundException();
        return (r.GetString(0), (byte[])r.GetValue(1));
    }
    public object Call(string op, JsonNode? data)
    {
        switch (op)
        {
            case "attachments":
                using (var cmd = Query("SELECT id,name,length(bytes) FROM attachments WHERE owner=$p0", data!.GetValue<string>()))
                {
                    using var r = cmd.ExecuteReader(); var entries = new List<object>();
                    while (r.Read()) entries.Add(new { id = r.GetInt64(0), name = r.GetString(1), size = r.GetInt64(2) });
                    return entries;
                }
            case "all": return Rows("SELECT payload FROM (" + Projection + ") ORDER BY updated DESC");
            case "document": return Rows("SELECT data FROM documents WHERE owner=$p0", data!.GetValue<string>());
            case "export": return Rows("SELECT COALESCE(json_patch(payload,data),payload) FROM (" + Projection + ") LEFT JOIN documents ON owner=id WHERE json_extract(payload,'$.kind') NOT IN ('Settings','Timer') ORDER BY updated DESC");
            case "history": return Rows("SELECT COALESCE(json_patch(revision,data),revision) FROM history LEFT JOIN revision_docs USING(seq) WHERE id=$p0 ORDER BY seq DESC", data!.GetValue<string>());
            case "save": Save(data!.AsArray()); return true;
            case "fileSearch":
                {
                    var keyword = data!.GetValue<string>().Trim();
                    if(keyword.Length<3 || keyword.Length>128) return Array.Empty<string>();
                    return Rows("""
                      SELECT DISTINCT owner FROM attachments WHERE instr(lower(name),lower($p0))>0 OR
                      (length(bytes)<=1048576 AND (lower(name) LIKE '%.txt' OR lower(name) LIKE '%.md' OR lower(name) LIKE '%.csv')
                      AND instr(lower(CAST(bytes AS TEXT)),lower($p0))>0) LIMIT 100
                      """,keyword);
                }
            case "search":
                var words = System.Text.RegularExpressions.Regex.Matches(data!.GetValue<string>(), @"[\p{L}\p{N}]+").Take(12).Select(x => "\"" + x.Value + "\"*").ToArray();
                return words.Length == 0 ? Array.Empty<string>() : Rows("SELECT records.id FROM search JOIN records ON records.rowid=search.rowid WHERE search MATCH $p0 ORDER BY rank LIMIT 300", string.Join(" AND ", words));
            case "backup": return Backup("manual");
            case "list": return List();
            case "protect":
            case "restoreProtected":
                {
                    string password = data!["password"]!.GetValue<string>();
                    var temp = Path.Combine(folder, Guid.NewGuid().ToString("N") + ".partial");
                    try
                    {
                        if (op == "protect")
                        {
                            using (var snapshot = Open(temp)) { db.BackupDatabase(snapshot); Verify(snapshot); }
                            var name = $"protected-{DateTime.Now:yyyyMMdd-HHmmss-fffffff}.ark";
                            ProtectedCopy.Seal(temp, temp + ".sealed", password);
                            File.Move(temp + ".sealed", Path.Combine(folder, name)); return name;
                        }
                        var nameToRestore = data["file"]!.GetValue<string>();
                        if (!nameToRestore.EndsWith(".ark", StringComparison.Ordinal) || !List().Contains(nameToRestore)) throw new InvalidDataException("Unknown backup.");
                        ProtectedCopy.Open(Path.Combine(folder, nameToRestore), temp, password);
                        using var source = Open(temp, true); Verify(source); Backup("before-restore"); source.BackupDatabase(db); Migrate(); Verify(db); return true;
                    }
                    finally { File.Delete(temp); File.Delete(temp + ".sealed"); File.Delete(temp + "-shm"); File.Delete(temp + "-wal"); }
                }
            case "restoreWindows":
            case "verifyWindows":
                {
                    var local = data!.GetValue<string>();
                    if (!local.EndsWith(".winbak", StringComparison.Ordinal) || !List().Contains(local)) throw new InvalidDataException("Unknown local backup.");
                    var sourcePath = Path.Combine(folder, local);
                    if (new FileInfo(sourcePath).Length > 130L*1024*1024) throw new InvalidDataException("Invalid local backup size.");
                    var temp = Path.Combine(folder, Guid.NewGuid().ToString("N") + ".partial");
                    var plain = ProtectedData.Unprotect(File.ReadAllBytes(sourcePath), null, DataProtectionScope.CurrentUser);
                    try {
                        File.WriteAllBytes(temp, plain);
                        using var copy = Open(temp,true);
                        Verify(copy);
                        if (op == "restoreWindows") { Backup("before-restore"); copy.BackupDatabase(db); Migrate(); Verify(db); }
                        return true;
                    } finally { CryptographicOperations.ZeroMemory(plain); File.Delete(temp); File.Delete(temp+"-wal"); File.Delete(temp+"-shm"); }
                }
            case "restore":
                var file = data!.GetValue<string>(); if (!file.EndsWith(".sqlite", StringComparison.Ordinal) || !List().Contains(file)) throw new InvalidDataException();
                using (var src = Open(Path.Combine(folder, file), true)) { Verify(src); Backup("before-restore"); src.BackupDatabase(db); Migrate(); Verify(db); }
                return true;
            default: throw new InvalidOperationException("Unsupported operation");
        }
    }
}

