import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite-plus";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", ["TAURI_"]);
  const isTauri = mode === "tauri" || Boolean(env.TAURI_ENV_PLATFORM || env.TAURI_BUILD);

  return {
    clearScreen: false,
    server: {
      port: 5173,
      strictPort: true,
      watch: {
        ignored: ["**/src-tauri/**"],
      },
    },
    resolve: {
      tsconfigPaths: true,
    },
    plugins: [
      tailwindcss(),
      tanstackStart(
        isTauri
          ? {
              spa: {
                enabled: true,
                prerender: {
                  outputPath: "/index.html",
                },
              },
            }
          : undefined,
      ),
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
