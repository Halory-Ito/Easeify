import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distServerDir = path.join(rootDir, "dist", "server");
const serverEntrySrc = path.join(rootDir, "scripts", "tauri-server-entry.mjs");
const tauriDir = path.join(rootDir, "src-tauri");
const stagedServerDir = path.join(tauriDir, "resources", "server");
const binariesDir = path.join(tauriDir, "binaries");

function getHostTargetTriple() {
  if (process.platform === "win32") {
    if (process.arch === "ia32") return "i686-pc-windows-msvc";
    return process.arch === "arm64" ? "aarch64-pc-windows-msvc" : "x86_64-pc-windows-msvc";
  }
  if (process.platform === "darwin") {
    return process.arch === "arm64" ? "aarch64-apple-darwin" : "x86_64-apple-darwin";
  }
  if (process.platform === "linux") {
    return process.arch === "arm64" ? "aarch64-unknown-linux-gnu" : "x86_64-unknown-linux-gnu";
  }
  throw new Error(`Unsupported host platform: ${process.platform}/${process.arch}`);
}

function parseTargetArg(argv) {
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--target" && argv[i + 1]) {
      return argv[i + 1].trim();
    }
    if (argv[i].startsWith("--target=")) {
      return argv[i].slice("--target=".length).trim();
    }
  }
  return (
    process.env.TAURI_ENV_TARGET_TRIPLE?.trim() ||
    process.env.CARGO_BUILD_TARGET?.trim() ||
    getHostTargetTriple()
  );
}

function targetToNodeDist(triple) {
  switch (triple) {
    case "i686-pc-windows-msvc":
      // Pin the 32-bit runtime independently of the build host.
      return {
        os: "win",
        arch: "x86",
        ext: ".exe",
        archive: "exe",
        version: "v22.24.0",
        sha256: "028b5b7034737b404997f65a9f594100d8cd39e0f138e0aaa56f2c991d16909d",
      };
    case "x86_64-pc-windows-msvc":
      return { os: "win", arch: "x64", ext: ".exe", archive: "zip" };
    case "aarch64-pc-windows-msvc":
      return { os: "win", arch: "arm64", ext: ".exe", archive: "zip" };
    case "aarch64-apple-darwin":
      return { os: "darwin", arch: "arm64", ext: "", archive: "tar.gz" };
    case "x86_64-apple-darwin":
      return { os: "darwin", arch: "x64", ext: "", archive: "tar.gz" };
    case "x86_64-unknown-linux-gnu":
      return { os: "linux", arch: "x64", ext: "", archive: "tar.gz" };
    case "aarch64-unknown-linux-gnu":
      return { os: "linux", arch: "arm64", ext: "", archive: "tar.gz" };
    default:
      throw new Error(`Unsupported target triple for Node sidecar: ${triple}`);
  }
}

async function prepareNodeBinary(triple) {
  const hostTriple = getHostTargetTriple();
  const info = targetToNodeDist(triple);
  const destPath = path.join(binariesDir, `easeify-node-${triple}${info.ext}`);
  fs.mkdirSync(binariesDir, { recursive: true });

  if (triple === hostTriple) {
    console.log(
      `[sidecar] Copying host Node (${process.version}) -> ${path.relative(rootDir, destPath)}`,
    );
    fs.copyFileSync(process.execPath, destPath);
    if (process.platform !== "win32") {
      fs.chmodSync(destPath, 0o755);
    }
    return;
  }

  const version = info.version ?? process.version;
  const cacheDir = path.join(rootDir, ".cache", "node-binaries");
  const cachedBin = path.join(cacheDir, `node-${version}-${triple}${info.ext}`);
  fs.mkdirSync(cacheDir, { recursive: true });

  if (!fs.existsSync(cachedBin)) {
    const baseName = `node-${version}-${info.os}-${info.arch}`;
    const file = info.archive === "exe" ? "win-x86/node.exe" : `${baseName}.${info.archive}`;
    const url = `https://nodejs.org/dist/${version}/${file}`;
    console.log(`[sidecar] Downloading cross-target Node binary: ${url}`);
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to download Node binary from ${url}: HTTP ${response.status}`);
    }
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "easeify-node-dl-"));
    try {
      const archivePath = path.join(tmpDir, `${baseName}.${info.archive}`);
      fs.writeFileSync(archivePath, Buffer.from(await response.arrayBuffer()));
      if (info.archive === "exe") {
        const digest = createHash("sha256").update(fs.readFileSync(archivePath)).digest("hex");
        if (digest !== info.sha256) throw new Error(`Checksum mismatch for ${url}`);
        fs.copyFileSync(archivePath, cachedBin);
      } else if (info.archive === "tar.gz") {
        execFileSync("tar", ["-xzf", archivePath, "-C", tmpDir, `${baseName}/bin/node`], {
          stdio: "inherit",
        });
        fs.copyFileSync(path.join(tmpDir, baseName, "bin", "node"), cachedBin);
      } else {
        throw new Error(`Unsupported cross-compile archive format: ${info.archive}`);
      }
      if (process.platform !== "win32") {
        fs.chmodSync(cachedBin, 0o755);
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }

  console.log(
    `[sidecar] Copying cached Node (${version}, ${triple}) -> ${path.relative(rootDir, destPath)}`,
  );
  fs.copyFileSync(cachedBin, destPath);
  if (process.platform !== "win32") {
    fs.chmodSync(destPath, 0o755);
  }
}

function pruneNodeModules(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const lower = entry.name.toLowerCase();
      if (
        lower === ".bin" ||
        lower === "test" ||
        lower === "tests" ||
        lower === "__tests__" ||
        lower === "docs" ||
        lower === "example" ||
        lower === "examples"
      ) {
        fs.rmSync(full, { recursive: true, force: true });
      } else {
        pruneNodeModules(full);
      }
    } else {
      const lower = entry.name.toLowerCase();
      if (
        lower.endsWith(".d.ts") ||
        lower.endsWith(".d.mts") ||
        lower.endsWith(".d.cts") ||
        lower.endsWith(".map") ||
        lower.endsWith(".md") ||
        lower.startsWith("license") ||
        lower.startsWith("changelog")
      ) {
        fs.rmSync(full, { force: true });
      }
    }
  }
}

function runProdInstall(targetDir) {
  const workspaceCfgPath = path.join(targetDir, "pnpm-workspace.yaml");
  fs.writeFileSync(workspaceCfgPath, "nodeLinker: hoisted\npackageImportMethod: copy\n");

  const args = [
    "install",
    "--prod",
    "--ignore-scripts",
    "--no-lockfile",
    "--prefer-offline",
    "--",
    "--config.node-linker=hoisted",
    "--config.package-import-method=copy",
  ];
  const res = spawnSync(process.platform === "win32" ? "vp.exe" : "vp", args, {
    cwd: targetDir,
    stdio: "inherit",
  });
  if (res.status !== 0) {
    throw new Error(`vp install failed with exit code ${res.status ?? "unknown"}`);
  }
  fs.rmSync(workspaceCfgPath, { force: true });
}

function prepareServerResources() {
  if (!fs.existsSync(path.join(distServerDir, "server.js"))) {
    throw new Error("dist/server/server.js not found. Run `vp build --mode tauri` first.");
  }

  const rootPkg = JSON.parse(fs.readFileSync(path.join(rootDir, "package.json"), "utf8"));
  const serverDeps = { ...rootPkg.dependencies };
  // Exclude Tauri frontend-only packages that are never imported on the Node server.
  for (const key of Object.keys(serverDeps)) {
    if (key.startsWith("@tauri-apps/")) {
      delete serverDeps[key];
    }
  }

  fs.rmSync(stagedServerDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(stagedServerDir, "dist"), { recursive: true });

  fs.cpSync(distServerDir, path.join(stagedServerDir, "dist", "server"), { recursive: true });
  fs.copyFileSync(serverEntrySrc, path.join(stagedServerDir, "entry.mjs"));
  fs.writeFileSync(
    path.join(stagedServerDir, "package.json"),
    JSON.stringify(
      {
        name: "easeify-server",
        private: true,
        type: "module",
        dependencies: serverDeps,
      },
      null,
      2,
    ),
  );

  console.log("[sidecar] Installing flat production server dependencies...");
  runProdInstall(stagedServerDir);

  const nmDir = path.join(stagedServerDir, "node_modules");
  if (fs.existsSync(nmDir)) {
    pruneNodeModules(nmDir);
  }
  console.log(`[sidecar] Server resources staged at ${path.relative(rootDir, stagedServerDir)}`);
}

async function main() {
  const triple = parseTargetArg(process.argv.slice(2));
  console.log(`[sidecar] Preparing Tauri Node sidecar for target: ${triple}`);
  prepareServerResources();
  await prepareNodeBinary(triple);
  console.log("[sidecar] Done.");
}

main().catch((err) => {
  console.error("[sidecar] Error:", err);
  process.exit(1);
});
