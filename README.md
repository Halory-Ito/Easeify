# Easeify

Local-first desktop music player built with Tauri 2, React 19, TanStack Start, and Dexie.js.

## Features

- **Local Library**: Multi-folder audio scanning (`MP3`, `FLAC`, `WAV`, `M4A`, `AAC`, `OGG`, `OPUS`, `AIFF`, `ALAC`, `.lrc`), multi-quality track deduplication, nested playlist folders, drag-and-drop organization, virtualized lists and grids.
- **Online Source & Download**: NetEase Cloud Music search, local-first track matching, per-tier quality probing for playback and download, strict FLAC header validation, lyric embedding, and optional toggleable `MUSIC_U` cookie authentication.
- **Playlist Import & Daily Sync**: Import via playlist URL/ID, account playlists, music cloud, Private Radar, and Daily Recommendations; automatic daily in-place refresh at 06:00 UTC+8 with archived daily recommendation snapshots.
- **Metadata & History**: Automated/manual metadata and lyric scraping with failure retry, playback calendar, daily breakdown, monthly statistics, and optional listening history sync.
- **Customization**: Light/dark themes, custom accent color, background image & frosted material, card styles, dynamic border radius, system/custom fonts, UI font scaling, title bar modes, and custom image/video splash screen.

## Downloads

Pre-built installers are published on [GitHub Releases](https://github.com/Halory-Ito/Easeify/releases):

| Platform | Architecture          | Artifact                         |
| -------- | --------------------- | -------------------------------- |
| Windows  | x64 / x86             | `*-setup.exe` (NSIS)             |
| macOS    | Apple Silicon / Intel | `*_aarch64.dmg` / `*_x64.dmg`    |
| Linux    | x64                   | `*.AppImage` / `*.deb` / `*.rpm` |

## Stack

| Layer           | Technology                                                               |
| --------------- | ------------------------------------------------------------------------ |
| Frontend        | React 19, TypeScript, TanStack Start / Router / Query / Virtual, Zustand |
| UI              | Tailwind CSS 4, Radix UI, Lucide Icons, Recharts, Sonner                 |
| Local Storage   | Dexie.js (IndexedDB), `music-metadata`                                   |
| Desktop Runtime | Tauri 2 (Rust)                                                           |
| Toolchain       | Vite+ (`vp`: Vite, Rolldown, Vitest, Oxlint, Oxfmt)                      |

## Development

### Prerequisites

- [Vite+ (`vp`)](https://viteplus.dev/guide/)
- Node.js 24+ and pnpm 12+
- Rust (stable) and platform system dependencies for Tauri 2 ([Tauri Prerequisites](https://v2.tauri.app/start/prerequisites/))

### Commands

```bash
vp install            # Install dependencies
vp run dev            # Start web dev server
vp run tauri:dev      # Start Tauri desktop dev environment
vp check              # Format check, lint, and type check
vp test               # Run unit tests
vp run build          # Build web production bundle
vp run tauri:build    # Build Tauri desktop installer
```

## Project Layout

```text
src/
├── routes/          # TanStack Router file routes
├── features/        # Feature modules (catalog, library, local-music, netease, player, scraper, search, settings)
├── components/      # Shared UI primitives and layout components
├── server/          # TanStack Start server functions and provider adapters
├── lib/             # Dexie schema, query freshness tiers, Tauri bridge, utilities
└── styles/          # Design tokens and theme stylesheets
src-tauri/           # Tauri 2 Rust backend and bundle config
test/                # Unit tests mirroring src/ (excluded from builds)
scripts/             # Release version check and changelog generator
.github/workflows/   # Multi-platform release CI
```

## Release Process

Releases are automated via [.github/workflows/release.yml](.github/workflows/release.yml):

1. Keep the version identical across `package.json`, `src-tauri/tauri.conf.json`, and `src-tauri/Cargo.toml`.
2. Push to `master`.
3. CI verifies that `v<version>` does not exist, runs `vp check` and `vp test`, builds Windows / macOS / Linux installers in parallel, generates commit notes since the previous tag, creates `v<version>`, and publishes the GitHub Release.

## Notice

For personal music management and study only. Rights to third-party online audio and metadata belong to their respective owners.
