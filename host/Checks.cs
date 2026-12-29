using System.Text.Json.Nodes;
static class Checks
{
    public static int Run()
    {
        var path = Path.Combine(Path.GetTempPath(), "ArkTest-" + Guid.NewGuid());
        try
        {
            Directory.CreateDirectory(path); AccessChecks.Run(path);
            SyncChecks.Isolated(path).GetAwaiter().GetResult();
            var testFolder=Path.Combine(path,"localcopy");
            using(var first=new Store(testFolder)) first.Call("save",JsonNode.Parse("""[{"id":"auto","kind":"Task","title":"AutoTest"}]"""));
            using(var second=new Store(testFolder)){
                var win=((string[])second.Call("list",null)).Single(f=>f.EndsWith(".winbak"));
                second.Call("verifyWindows",win);
                second.Attach("auto","test.md","sample attachment data"u8.ToArray());
                if(((string[])second.Call("fileSearch","Attachment")).Single()!="auto")throw new Exception("Attachment search failed");
                second.Call("save",JsonNode.Parse("""[{"id":"auto","kind":"delete"}]"""));
                second.Call("restoreWindows",win);
                if(((string[])second.Call("search","AutoTest")).Length!=1)throw new Exception("Windows snapshot failed");
            }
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
            var v4 = Directory.CreateDirectory(Path.Combine(path, "v4")).FullName;
            using (var previousDb = new Microsoft.Data.Sqlite.SqliteConnection(new Microsoft.Data.Sqlite.SqliteConnectionStringBuilder { DataSource = Path.Combine(v4, "ark.sqlite"), Pooling = false }.ToString()))
            {
                previousDb.Open(); using var cmd = previousDb.CreateCommand();
                foreach (var resource in new[] { "Ark.001.sql", "Ark.002.sql", "Ark.003.sql", "Ark.004.sql" })
                {
                    using var script = new StreamReader(typeof(Store).Assembly.GetManifestResourceStream(resource)!);
                    cmd.CommandText = script.ReadToEnd(); cmd.ExecuteNonQuery();
                }
                cmd.CommandText = """
             INSERT INTO records VALUES('n','Note','Old','','','{"id":"n","kind":"Note","title":"Old"}');
             INSERT INTO documents VALUES('n','{"rich":"before"}');
             INSERT INTO history(id,revision) VALUES('n','{"title":"v1"}'),('n','{"title":"v2"}');
             """; cmd.ExecuteNonQuery();
            }
            using (var upgrade = new Store(v4))
            {
                var before = ((string[])upgrade.Call("list", null)).Single(f => f.StartsWith("before-upgrade"));
                upgrade.Call("restore", before);
                var revisions = (string[])upgrade.Call("history", "n");
                if (revisions.Length != 2 || revisions.Any(r => !r.Contains("before"))) throw new Exception("Version 4 revision migration failed.");
                for (int n = 0; n < 55; n++) upgrade.Call("save", new JsonArray(new JsonObject { ["id"] = "n", ["kind"] = "Note", ["title"] = "v" + n }));
                if (((string[])upgrade.Call("history", "n")).Length != 50) throw new Exception("Revision retention failed");
            }
            using (var check = new Microsoft.Data.Sqlite.SqliteConnection(new Microsoft.Data.Sqlite.SqliteConnectionStringBuilder { DataSource = Path.Combine(v4, "ark.sqlite"), Pooling = false }.ToString()))
            {
                check.Open(); using var cmd = check.CreateCommand(); cmd.CommandText = "SELECT COUNT(*) FROM revision_content";
                if ((long)cmd.ExecuteScalar()! != 1) throw new Exception("Duplicate historical content");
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
                var secret = new JsonObject { ["password"] = "test-only archive passphrase" };
                var sealedName = (string)db.Call("protect", secret);
                secret["file"] = sealedName;
                db.Call("save", JsonNode.Parse("""[{"id":"x","kind":"Task","title":"Modified"}]"""));
                try { db.Call("restoreProtected", new JsonObject { ["file"] = sealedName, ["password"] = "incorrect test phrase" }); throw new Exception("Wrong backup password accepted"); } catch (InvalidDataException) { }
                if (!((string[])db.Call("search", "Modified")).Any()) throw new Exception("Failed protected restore affected live data");
                db.Call("restoreProtected", secret);
                if (!((string[])db.Call("search", "Alpha")).Any() || db.Attachment("x", 1).data.Length != 2) throw new Exception("Protected restore failed");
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



