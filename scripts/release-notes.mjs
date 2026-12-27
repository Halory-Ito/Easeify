import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const DEFAULT_SUMMARY =
  "Windows x64 & x86 (NSIS) / macOS (Apple Silicon & Intel DMG) / Linux x64 (AppImage, DEB & RPM)";

/**
 * Extract `[package] version = "..."` from a Cargo.toml string.
 * @param {string} cargoToml
 * @returns {string | null}
 */
export function parseCargoVersion(cargoToml) {
  const packageSectionMatch = cargoToml.match(/^\[package\]\r?\n([\s\S]*?)(?=^\[|(?![\s\S]))/m);
  if (!packageSectionMatch) return null;
  const versionMatch = packageSectionMatch[1].match(/^\s*version\s*=\s*"([^"]+)"/m);
  return versionMatch ? versionMatch[1].trim() : null;
}

/**
 * Validate version consistency across package.json, tauri.conf.json, and Cargo.toml.
 * @param {{ packageVersion: string | null | undefined; tauriVersion: string | null | undefined; cargoVersion: string | null | undefined }} versions
 * @returns {{ version: string; tag: string; isPrerelease: boolean }}
 */
export function resolveReleaseVersion({ packageVersion, tauriVersion, cargoVersion }) {
  const normalizedTauri = typeof tauriVersion === "string" ? tauriVersion.trim() : "";
  const normalizedPkg = typeof packageVersion === "string" ? packageVersion.trim() : "";
  const normalizedCargo = typeof cargoVersion === "string" ? cargoVersion.trim() : "";

  if (!normalizedTauri || !SEMVER_RE.test(normalizedTauri)) {
    throw new Error(`Invalid version in src-tauri/tauri.conf.json: "${normalizedTauri}"`);
  }

  const mismatches = [];
  if (normalizedPkg && normalizedPkg !== normalizedTauri) {
    mismatches.push(`package.json (${normalizedPkg})`);
  }
  if (normalizedCargo && normalizedCargo !== normalizedTauri) {
    mismatches.push(`src-tauri/Cargo.toml (${normalizedCargo})`);
  }

  if (mismatches.length > 0) {
    throw new Error(
      `Version mismatch detected: src-tauri/tauri.conf.json is ${normalizedTauri}, but ${mismatches.join(", ")} differ. Please keep versions in sync.`,
    );
  }

  return {
    version: normalizedTauri,
    tag: `v${normalizedTauri}`,
    isPrerelease: normalizedTauri.includes("-"),
  };
}

/**
 * Parse `git log --pretty=format:%H%x1f%h%x1f%s` output into structured commits.
 * @param {string} raw
 * @returns {Array<{ hash: string; shortHash: string; subject: string }>}
 */
export function parseGitLogOutput(raw) {
  if (!raw.trim()) return [];
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [hash = "", shortHash = "", ...rest] = line.split("\x1f");
      return {
        hash: hash.trim(),
        shortHash: shortHash.trim(),
        subject: rest.join("\x1f").trim(),
      };
    })
    .filter((entry) => entry.hash && entry.shortHash && entry.subject);
}

/**
 * Format release notes matching the repository's GitHub Release layout.
 * @param {{ commits: Array<{ hash: string; shortHash: string; subject: string }>; repoSlug?: string; summary?: string }} params
 * @returns {string}
 */
export function formatReleaseNotes({ commits, repoSlug = "", summary = DEFAULT_SUMMARY }) {
  const normalizedRepo = repoSlug.trim().replace(/^\/+|\/+$/g, "");
  const lines = [summary, "", "## Commits", ""];

  if (commits.length === 0) {
    lines.push("- No commits recorded.");
  } else {
    for (const commit of commits) {
      const hashRef = normalizedRepo
        ? `[${commit.shortHash}](https://github.com/${normalizedRepo}/commit/${commit.hash})`
        : commit.shortHash;
      lines.push(`- ${hashRef} ${commit.subject}`);
    }
  }

  return `${lines.join("\n")}\n`;
}

/**
 * Execute a git command and return trimmed stdout.
 * @param {string[]} args
 * @param {{ cwd?: string; allowFailure?: boolean }} [options]
 * @returns {string}
 */
function runGit(args, options = {}) {
  try {
    return execFileSync("git", args, {
      cwd: options.cwd ?? process.cwd(),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
  } catch (error) {
    if (options.allowFailure) return "";
    throw error;
  }
}

/**
 * Find the most recent reachable `v*` tag before the target release tag.
 * @param {string} currentTag
 * @param {string} cwd
 * @returns {string | null}
 */
function findPreviousTag(currentTag, cwd) {
  const raw = runGit(["tag", "--merged", "HEAD", "--list", "v*", "--sort=-v:refname"], {
    cwd,
    allowFailure: true,
  });
  if (!raw) return null;
  const tags = raw
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter((item) => item && item !== currentTag);
  return tags[0] ?? null;
}

/**
 * Collect commits between `previousTag` (exclusive) and `HEAD` (inclusive) in chronological order.
 * @param {string | null} previousTag
 * @param {string} cwd
 */
function collectCommits(previousTag, cwd) {
  const range = previousTag ? `${previousTag}..HEAD` : "HEAD";
  const format = "--pretty=format:%H%x1f%h%x1f%s";
  const nonMergeRaw = runGit(["log", "--reverse", "--no-merges", format, range], {
    cwd,
    allowFailure: true,
  });
  const nonMergeCommits = parseGitLogOutput(nonMergeRaw);
  if (nonMergeCommits.length > 0) return nonMergeCommits;

  const allRaw = runGit(["log", "--reverse", format, range], {
    cwd,
    allowFailure: true,
  });
  return parseGitLogOutput(allRaw);
}

/**
 * Infer `owner/repo` slug from environment or git remote origin URL.
 * @param {string} cwd
 * @returns {string}
 */
function inferRepoSlug(cwd) {
  if (process.env.GITHUB_REPOSITORY?.trim()) {
    return process.env.GITHUB_REPOSITORY.trim();
  }
  const remoteUrl = runGit(["remote", "get-url", "origin"], { cwd, allowFailure: true });
  const match = remoteUrl.match(/github\.com[:/]([^/]+\/[^/.]+?)(?:\.git)?$/i);
  return match ? match[1] : "";
}

/**
 * Parse simple `--flag value` CLI arguments.
 * @param {string[]} argv
 */
function parseArgs(argv) {
  const result = {
    writeNotes: "",
    githubOutput: "",
    repo: "",
    summary: DEFAULT_SUMMARY,
    force: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--write-notes" && argv[i + 1]) {
      result.writeNotes = argv[++i];
    } else if (arg === "--github-output" && argv[i + 1]) {
      result.githubOutput = argv[++i];
    } else if (arg === "--repo" && argv[i + 1]) {
      result.repo = argv[++i];
    } else if (arg === "--summary" && argv[i + 1]) {
      result.summary = argv[++i];
    } else if (arg === "--force") {
      result.force = true;
    }
  }

  return result;
}

/**
 * Write key=value outputs to GitHub Actions `$GITHUB_OUTPUT`.
 * @param {string} outputFile
 * @param {Record<string, string>} values
 */
function writeGithubOutputs(outputFile, values) {
  if (!outputFile) return;
  const lines = Object.entries(values).map(([key, value]) => `${key}=${value}`);
  appendFileSync(outputFile, `${lines.join("\n")}\n`, "utf8");
}

function main() {
  const cwd = process.cwd();
  const options = parseArgs(process.argv.slice(2));

  const pkg = JSON.parse(readFileSync(path.join(cwd, "package.json"), "utf8"));
  const tauriConf = JSON.parse(
    readFileSync(path.join(cwd, "src-tauri", "tauri.conf.json"), "utf8"),
  );
  const cargoToml = readFileSync(path.join(cwd, "src-tauri", "Cargo.toml"), "utf8");

  const { version, tag, isPrerelease } = resolveReleaseVersion({
    packageVersion: pkg.version,
    tauriVersion: tauriConf.version,
    cargoVersion: parseCargoVersion(cargoToml),
  });

  const existingTagRef = runGit(["rev-parse", "-q", "--verify", `refs/tags/${tag}`], {
    cwd,
    allowFailure: true,
  });

  if (existingTagRef && !options.force) {
    console.log(`Tag ${tag} already exists (${existingTagRef}); skipping release.`);
    writeGithubOutputs(options.githubOutput, {
      should_release: "false",
      version,
      tag,
      prev_tag: "",
      is_prerelease: String(isPrerelease),
    });
    return;
  }

  const prevTag = findPreviousTag(tag, cwd);
  const commits = collectCommits(prevTag, cwd);
  const repoSlug = options.repo || inferRepoSlug(cwd);
  const notes = formatReleaseNotes({
    commits,
    repoSlug,
    summary: options.summary,
  });

  if (options.writeNotes) {
    writeFileSync(path.resolve(cwd, options.writeNotes), notes, "utf8");
  }

  writeGithubOutputs(options.githubOutput, {
    should_release: "true",
    version,
    tag,
    prev_tag: prevTag ?? "",
    is_prerelease: String(isPrerelease),
  });

  console.log(
    `Prepared release ${tag} (previous tag: ${prevTag ?? "none"}, commits: ${commits.length}).`,
  );
  console.log("--- Release Notes Preview ---");
  console.log(notes);
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  main();
}
