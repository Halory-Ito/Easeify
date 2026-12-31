import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite-plus";

const testDir = `${path.resolve(path.dirname(fileURLToPath(import.meta.url)), "test")}${path.sep}`;

const packageJson = JSON.parse(
  readFileSync(new URL("./package.json", import.meta.url), "utf8"),
) as {
  version?: string;
};
const appVersion = packageJson.version ?? "0.1.0";

const EAGER_ROUTE_IDS = new Set([
  "/",
  "/desktop-lyrics",
  "/search",
  "/library",
  "/library/",
  "/library/tracks",
  "/library/playlists",
  "/library/albums",
  "/library/artists",
  "/liked",
  "/settings",
]);

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", ["TAURI_"]);
  const isTauri = mode === "tauri" || Boolean(env.TAURI_ENV_PLATFORM || env.TAURI_BUILD);

  return {
    clearScreen: false,
    define: {
      __APP_VERSION__: JSON.stringify(appVersion),
    },
    server: {
      port: 5173,
      strictPort: true,
      watch: {
        ignored: ["**/src-tauri/**", "**/test/**"],
      },
    },
    test: {
      include: ["test/**/*.test.{ts,tsx,js,mjs}", "scripts/**/*.test.{ts,tsx,js,mjs}"],
    },
    resolve: {
      tsconfigPaths: true,
    },
    plugins: [
      {
        name: "exclude-test-dir",
        apply: "build",
        load(id) {
          const normalized = path.resolve(id.split("?")[0] ?? "");
          if (normalized.startsWith(testDir)) {
            throw new Error(`Test files under test/ are excluded from builds: ${id}`);
          }
          return null;
        },
      },
      tailwindcss(),
      tanstackStart({
        router: {
          codeSplittingOptions: {
            splitBehavior: ({ routeId }) => (EAGER_ROUTE_IDS.has(routeId) ? [] : undefined),
          },
        },
        ...(isTauri
          ? {
              spa: {
                enabled: true,
                prerender: {
                  outputPath: "/index.html",
                },
              },
            }
          : {}),
      }),
      viteReact(),
    ],
    staged: {
      "*": "vp check --fix",
    },
    fmt: {
      ignorePatterns: [
        "dist/**",
        ".output/**",
        "src-tauri/**",
        "src/routeTree.gen.ts",
        "DESIGN.md",
      ],
    },
    lint: {
      ignorePatterns: ["dist/**", ".output/**", "src-tauri/**", "src/routeTree.gen.ts"],
      jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
      rules: { "vite-plus/prefer-vite-plus-imports": "error" },
      options: { typeAware: true, typeCheck: true },
    },
  };
});
