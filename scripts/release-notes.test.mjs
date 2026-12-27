import { describe, expect, it } from "vite-plus/test";
import {
  formatReleaseNotes,
  parseCargoVersion,
  parseGitLogOutput,
  resolveReleaseVersion,
} from "./release-notes.mjs";

describe("release-notes", () => {
  it("parses package version from Cargo.toml while ignoring dependency versions", () => {
    const cargoToml = [
      "[package]",
      'name = "easeify"',
      'version = "0.2.18"',
      'edition = "2021"',
      "",
      "[dependencies]",
      'tauri = { version = "2" }',
    ].join("\n");

    expect(parseCargoVersion(cargoToml)).toBe("0.2.18");
    expect(parseCargoVersion('[package]\nname = "easeify"\nversion = "0.1.0"\n')).toBe("0.1.0");
  });

  it("resolves version and tag when all manifests match", () => {
    expect(
      resolveReleaseVersion({
        packageVersion: "0.2.18",
        tauriVersion: "0.2.18",
        cargoVersion: "0.2.18",
      }),
    ).toEqual({
      version: "0.2.18",
      tag: "v0.2.18",
      isPrerelease: false,
    });

    expect(
      resolveReleaseVersion({
        packageVersion: "0.3.0-beta.1",
        tauriVersion: "0.3.0-beta.1",
        cargoVersion: "0.3.0-beta.1",
      }),
    ).toEqual({
      version: "0.3.0-beta.1",
      tag: "v0.3.0-beta.1",
      isPrerelease: true,
    });
  });

  it("throws when manifest versions diverge", () => {
    expect(() =>
      resolveReleaseVersion({
        packageVersion: "0.2.0",
        tauriVersion: "0.1.0",
        cargoVersion: "0.1.0",
      }),
    ).toThrow(/Version mismatch detected/);
  });

  it("parses git log output and formats release notes with commit links", () => {
    const raw = [
      "7983810aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\x1f7983810\x1fchore: 添加发布工作流",
      "deddde8bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb\x1fdeddde8\x1fchore: 升级版本号至 v0.2.18",
    ].join("\n");

    const commits = parseGitLogOutput(raw);
    expect(commits).toHaveLength(2);

    const notes = formatReleaseNotes({
      commits,
      repoSlug: "Halory-Ito/Easeify",
    });

    expect(notes).toBe(
      [
        "Windows x64 & x86 (NSIS) / macOS (Apple Silicon & Intel DMG) / Linux x64 (AppImage, DEB & RPM)",
        "",
        "## Commits",
        "",
        "- [7983810](https://github.com/Halory-Ito/Easeify/commit/7983810aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa) chore: 添加发布工作流",
        "- [deddde8](https://github.com/Halory-Ito/Easeify/commit/deddde8bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb) chore: 升级版本号至 v0.2.18",
        "",
      ].join("\n"),
    );
  });
});
