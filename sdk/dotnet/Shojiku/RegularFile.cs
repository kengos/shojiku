// The bytes of a path, when what is there is a regular file — and not at all
// otherwise. Opening a FIFO blocks until something writes to it, and the
// framework's file APIs report one as an ordinary file, so the question has to
// be answered without opening.
//
// The tar writer is the framework's one public API that asks the operating
// system what kind of file a path is: it records a FIFO or a device as such,
// without opening it, and reads the content of a regular file only. It refuses a
// socket with an IOException. Windows has no FIFO among its files, so there a
// directory is all there is to rule out.

using System.Formats.Tar;

namespace Shojiku;

/// <summary>A read that never opens anything but a regular file.</summary>
internal static class RegularFile
{
    /// <summary>
    /// The content of the regular file at <paramref name="path"/>, or null when it
    /// is something else. <paramref name="path"/> must have no link left to follow.
    /// </summary>
    /// <remarks>The platform is a parameter so the Windows half is provable anywhere.</remarks>
    /// <exception cref="IOException">The file, or its kind, cannot be read.</exception>
    internal static byte[]? Read(string path, bool windows)
    {
        if (windows)
        {
            return Directory.Exists(path) ? null : File.ReadAllBytes(path);
        }

        using var archive = new MemoryStream();
        using (var writer = new TarWriter(archive, leaveOpen: true))
        {
            writer.WriteEntry(path, "file");
        }

        archive.Position = 0;
        using var reader = new TarReader(archive);
        var entry = reader.GetNextEntry()!;
        if (entry.EntryType != TarEntryType.RegularFile)
        {
            return null;
        }

        var content = new byte[entry.Length];
        entry.DataStream?.ReadExactly(content);
        return content;
    }
}
