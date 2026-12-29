using System.Text.Json.Nodes;
static class Checks
{
    public static int Run()
    {
        var path = Path.Combine(Path.GetTempPath(), "ArkTest-" + Guid.NewGuid());
        try
        {
            Directory.CreateDirectory(path); AccessChecks.Run(path);
            using (var old = new Microsoft.Data.Sqlite.SqliteConnection(new Microsoft.Data.Sqlite.SqliteConnectionStringBuilder { DataSource = Path.Combine(path, "ark.sqlite"), Pooling = false }.ToString()))
            {
                old.Open(); using var cmd = old.CreateCommand();
                foreach (var sql in new[] { "Ark.001.sql", "Ark.002.sql" })
                {
                    using var script = new StreamReader(typeof(Store).Assembly.GetManifestResourceStream(sql)!);
                    cmd.CommandText = script.ReadToEnd(); cmd.ExecuteNonQuery();
                }
                cmd.CommandText = """INSERT INTO records VALUES('legacy','Habit','Walk','2025-01-01','2025-01-01','{"id":"legacy","kind":"Habit","title":"Walk","logs":{"2025-01-01":"1"}}')"""; cmd.ExecuteNonQuery();
            }
            var previous = Directory.CreateDirectory(Path.Combine(path, "previous")).FullName;
            using (var v3 = new Microsoft.Data.Sqlite.SqliteConnection(new Microsoft.Data.Sqlite.SqliteConnectionStringBuilder { DataSource = Path.Combine(previous, "ark.sqlite"), Pooling = false }.ToString()))
            {
                v3.Open(); using var sql = v3.CreateCommand();
                foreach (var resource in new[] { "Ark.001.sql", "Ark.002.sql", "Ark.003.sql" })
                {
                    using var script = new StreamReader(typeof(Store).Assembly.GetManifestResourceStream(resource)!);
                    sql.CommandText = script.ReadToEnd(); sql.ExecuteNonQuery();
                }
                sql.CommandText = """
            INSERT INTO records VALUES('n','Note','Old','','','{"id":"n","kind":"Note","title":"Old","rich":"priorContent"}');
            INSERT INTO history(id,revision) VALUES('n','{"id":"n","kind":"Note","title":"Original","rich":"priorDraft"}');
            """; sql.ExecuteNonQuery();
            }
            using (var migrated = new Store(previous))
            {
                if (!((string[])migrated.Call("document", "n")).Single().Contains("priorContent") || !((string[])migrated.Call("history", "n")).Single().Contains("priorDraft")) throw new Exception("Upgrade of earlier notes failed");
            }
            using (var db = new Store(path))
            {
                var prior = ((string[])db.Call("list", null)).Single(f => f.StartsWith("before-upgrade"));
                db.Call("restore", prior);
                var legacy = JsonNode.Parse(((string[])db.Call("all", null)).Single())!;
                if (legacy["logs"]!["2025-01-01"]!.GetValue<string>() != "1") throw new Exception("Migration failure");
                db.Call("save", JsonNode.Parse("""[{"id":"legacy","kind":"delete"}]"""));
                db.Call("save", JsonNode.Parse("""[{"id":"doc","kind":"Note","title":"First","rich":"original","markdown":"md"}]"""));
                db.Call("save", JsonNode.Parse("""[{"id":"doc","kind":"Note","title":"Moved"}]"""));
                if (((string[])db.Call("all", null)).Single().Contains("original") || !((string[])db.Call("export", null)).Single().Contains("original")) throw new Exception("Document projection failed");
                db.Call("save", JsonNode.Parse("""[{"id":"doc","kind":"Note","title":"Moved","rich":"latest"}]"""));
                if (!((string[])db.Call("document", "doc")).Single().Contains("latest") || !((string[])db.Call("history", "doc")).First().Contains("original")) throw new Exception("Document revision failed");
                db.Call("save", JsonNode.Parse("""[{"id":"doc","kind":"delete"}]"""));
                if (((string[])db.Call("document", "doc")).Any()) throw new Exception("Orphaned document");
                var gate = new StartupLock(path); gate.Set("test phrase"); if (gate.Verify("incorrect") || !gate.Verify("test phrase")) throw new Exception("Startup lock failed"); gate.Remove("test phrase"); var task = JsonNode.Parse("""[{"id":"x","kind":"Task","title":"Alpha"}]""")!;
                db.Call("save", task); db.Call("save", task);
                if (((string[])db.Call("all", null)).Length != 1) throw new Exception("Duplicate");
                db.Attach("x", "one.txt", new byte[] { 1, 2 }); db.Call("save", JsonNode.Parse("""[{"kind":"Tracker","id":"m","title":"Reading","logs":{"2025-01-01":"3"},"readings":"{}"}]"""));
                var backup = (string)db.Call("backup", null);
                db.Call("save", JsonNode.Parse("""[{"id":"x","kind":"Task","title":"Beta"}]"""));
                if (((string[])db.Call("search", "Alpha")).Length != 0) throw new Exception("Stale search");
                db.Detach("x", 1); db.Call("restore", backup);
                var result = ((string[])db.Call("all", null)).Select(x => JsonNode.Parse(x)!).Single(x => x["id"]!.GetValue<string>() == "m");
                if (result["logs"]!["2025-01-01"]!.GetValue<string>() != "3") throw new Exception("Missing reading"); db.Call("restore", backup); if (db.Attachment("x", 1).data.Length != 2) throw new Exception("Attachment restore failed");
                try { db.Call("save", JsonNode.Parse("""[{"id":"x","kind":"delete"},{"kind":"Task"}]""")); throw new Exception("Bad row accepted"); } catch (Microsoft.Data.Sqlite.SqliteException) { }
            }
            using (var db = new Store(path))
            {
                if (((string[])db.Call("search", "Alp")).Single() != "x") throw new Exception("Restore failed");
            }
            Directory.Delete(path, true); return 0;
        }
        catch (Exception ex) { File.WriteAllText(Path.Combine(path, "error.log"), ex.ToString()); return 1; }
    }
}



