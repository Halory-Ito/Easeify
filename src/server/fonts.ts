import { createServerFn } from "@tanstack/react-start";

let cachedFonts: string[] | null = null;

function dedupeAndSort(names: string[]): string[] {
  const unique = new Set<string>();
  for (const raw of names) {
    const trimmed = raw.trim();
    if (trimmed && !trimmed.startsWith("@")) {
      unique.add(trimmed);
    }
  }
  return Array.from(unique).sort((a, b) => a.localeCompare(b, "zh-CN"));
}

export const listSystemFontsFn = createServerFn({ method: "GET" }).handler(
  async (): Promise<string[]> => {
    if (cachedFonts) {
      return cachedFonts;
    }

    try {
      const [{ execFile }, { promisify }] = await Promise.all([
        import("node:child_process"),
        import("node:util"),
      ]);
      const execFileAsync = promisify(execFile);

      let names: string[];
      if (process.platform === "win32") {
        const script =
          "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; " +
          "Add-Type -AssemblyName System.Drawing; " +
          "(New-Object System.Drawing.Text.InstalledFontCollection).Families.Name";

        const { stdout } = await execFileAsync(
          "powershell.exe",
          ["-NoProfile", "-NonInteractive", "-Command", script],
          { encoding: "utf8", maxBuffer: 4 * 1024 * 1024, timeout: 8000 },
        );
        names = stdout.split(/\r?\n/);
      } else {
        const { stdout } = await execFileAsync("fc-list", [":", "family"], {
          encoding: "utf8",
          maxBuffer: 4 * 1024 * 1024,
          timeout: 8000,
        });
        names = stdout
          .split(/\r?\n/)
          .flatMap((line) => line.split(","))
          .map((item) => item.trim());
      }

      const fonts = dedupeAndSort(names);
      if (fonts.length > 0) {
        cachedFonts = fonts;
      }
      return fonts;
    } catch {
      return [];
    }
  },
);
