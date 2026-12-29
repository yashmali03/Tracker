using System.Text.Json;
using System.Text.Json.Nodes;
static class AccessChecks
{
    public static void Run(string path)
    {
        var clock = new DateTimeOffset(2028, 12, 31, 23, 58, 0, TimeSpan.FromHours(5.5));
        void ExpectFailure(Action action)
        {
            try { action(); } catch (ArgumentException) { return; } catch (UnauthorizedAccessException) { return; } catch (InvalidOperationException) { return; }
            throw new Exception("An invalid access request succeeded.");
        }
        JsonArray Days(DailyAccess auth) => JsonSerializer.SerializeToNode(auth.History())!.AsArray();
        using (var gate = new DailyAccess(path, () => clock))
        {
            ExpectFailure(() => gate.History());
            foreach (var wrong in new[] { "", "123", "12345", "abcd", "१२३४" }) ExpectFailure(() => gate.Unlock(wrong, true));
            if (gate.Configured || gate.Open) throw new Exception("Created invalid PIN");
            gate.Unlock("0042", true);
            ExpectFailure(() => gate.Unlock("1234", true));
            gate.Lock();
            if (gate.Open) throw new Exception("Manual lock failed");
            for (var j = 0; j < 5; j++) ExpectFailure(() => gate.Unlock("0000"));
            ExpectFailure(() => gate.Unlock("0042"));
            clock = clock.AddSeconds(31);
            gate.Unlock("0042");
            var days = Days(gate);
            if (days.Count != 1 || days[0]!["count"]!.GetValue<int>() != 2) throw new Exception("Bad same-day check-in");
            ExpectFailure(() => gate.Change("7777", "1234"));
            ExpectFailure(() => gate.Change("0042", "12"));
            gate.Change("0042", "7654");
            clock = clock.AddMinutes(3);
            if (gate.Open) throw new Exception("Stale midnight session");
            ExpectFailure(() => gate.History()); ExpectFailure(() => gate.Unlock("0042"));
            gate.Unlock("7654");
            days = Days(gate);
            if (days.Count != 2 || days[0]!["day"]!.GetValue<string>() != "2029-01-01" || days[0]!["count"]!.GetValue<int>() != 1) throw new Exception("Wrong local day");
        }
        using (var restarted = new DailyAccess(path, () => clock))
        {
            if (restarted.Open || !restarted.Configured) throw new Exception("Invalid startup state");
            restarted.Unlock("7654");
            if (Days(restarted).Count != 2) throw new Exception("Lost login history");
        }
    }
}
