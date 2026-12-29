using System.Text.Json.Nodes;
static class DesktopFiles
{
    public static async Task<object> Handle(Form owner, Store store, string op, JsonNode args)
    {
        string id = args["owner"]!.GetValue<string>();
        if (op == "attach")
        {
            using var picker = new OpenFileDialog { Title = "Attach a local file (up to 20 MB)", CheckFileExists = true, RestoreDirectory = true };
            if (picker.ShowDialog(owner) != DialogResult.OK) return false;
            var file = new FileInfo(picker.FileName);
            if (file.Length > 20971520) throw new InvalidDataException("Maximum attachment size is 20 MB.");
            var data = await File.ReadAllBytesAsync(file.FullName);
            await Task.Run(() => store.Attach(id, file.Name, data)); return true;
        }
        var number = args["id"]!.GetValue<long>();
        var attachment = await Task.Run(() => store.Attachment(id, number));
        if (op == "detach")
        {
            store.Detach(id, number);
            return true;
        }
        using var save = new SaveFileDialog { Title = "Save attachment", FileName = Path.GetFileName(attachment.name), OverwritePrompt = true, RestoreDirectory = true };
        if (save.ShowDialog(owner) == DialogResult.OK) await File.WriteAllBytesAsync(save.FileName, attachment.data);
        return true;
    }
}
