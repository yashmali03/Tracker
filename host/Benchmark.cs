using System.Text.Json.Nodes;
using System.Diagnostics;
static class Benchmark
{
    public static int Run()
    {
        var path = Path.Combine(Path.GetTempPath(), "ArkBenchmark-" + Guid.NewGuid());
        var output = "benchmark.log";
        File.WriteAllText(output, "ARK OS synthetic SQLite benchmark\n");
        try
        {
            using (var db = new Store(path))
            {
                var changes = new JsonArray();
                foreach (var (kind, count) in new[] { ("Project", 500), ("Task", 10000), ("Event", 2000), ("Note", 5000), ("Habit", 25) })
                {
                    for (int j = 0; j < count; j++)
                    {
                        var d = DateTime.Today.AddDays(j % 730 - 365);
                        var row = new JsonObject { ["kind"] = kind, ["id"] = kind + j, ["title"] = $"{kind} {j} planning meeting", ["day"] = d.ToString("yyyy-MM-dd"), ["updated"] = DateTime.UtcNow.ToString("O"), ["created"] = DateTime.UtcNow.ToString("O"), ["body"] = kind == "Note" ? string.Concat(Enumerable.Repeat("Discuss delivery schedule and outstanding dependencies. ", 15)) : "Follow up" };
                        if (kind == "Task") row["project"] = "Project" + j % 500;
                        if (kind == "Habit")
                        {
                            var logs = new JsonObject();
                            for (int n = 0; n < 1095; n++) logs[DateTime.Today.AddDays(-n).ToString("yyyy-MM-dd")] = n % 3 == 0 ? "0" : "1";
                            row["logs"] = logs;
                        }
                        changes.Add(row);
                    }
                }
                var sw = Stopwatch.StartNew(); db.Call("save", changes);
                File.AppendAllText(output, $"Insert {changes.Count} records: {sw.ElapsedMilliseconds} ms\n");
                sw.Restart(); var rows = (string[])db.Call("all", null);
                File.AppendAllText(output, $"Read {rows.Length} records: {sw.ElapsedMilliseconds} ms\n");
                sw.Restart(); var ids = (string[])db.Call("search", "planning 192");
                File.AppendAllText(output, $"FTS query {ids.Length} hits: {sw.ElapsedMilliseconds} ms\n");
                if (ids.Length == 0 || rows.Length != changes.Count) return 1;
                var longNotes = new JsonArray();
                for (int j = 0; j < 100; j++) longNotes.Add(new JsonObject { ["kind"] = "Note", ["id"] = "text" + j, ["title"] = "Long note " + j, ["body"] = new string('a', 65536), ["rich"] = new string('b', 65536) });
                db.Call("save", longNotes);
                sw.Restart();
                var projected = (string[])db.Call("all", null);
                File.AppendAllText(output, $"Read with 100 extra 64 KiB plain text notes: {sw.ElapsedMilliseconds} ms, projected characters: {projected.Sum(s => s.Length)}, working set: {Environment.WorkingSet / 1048576} MiB{Environment.NewLine}");
                if (projected.Length != changes.Count + 100 || projected.Any(r => r.Contains(new string('b', 128)))) throw new Exception("Rich note was eagerly loaded");
            }
            Directory.Delete(path, true); return 0;
        }
        catch (Exception ex) { File.AppendAllText(output, ex.ToString()); return 1; }
    }
}
