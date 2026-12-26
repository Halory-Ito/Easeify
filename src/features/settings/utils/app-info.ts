export interface AppInfo {
  name: string;
  version: string;
}

export interface ProjectLinkItem {
  id: "author" | "repository" | "releases" | "issues";
  label: string;
  description: string;
  url: string;
}

export const APP_NAME = "Easeify";
export const APP_TAGLINE = "本地优先的音乐播放器，支持本地无损曲库管理与在线音源播放。";
export const APP_AUTHOR_NAME = "Halory";
export const APP_AUTHOR_HANDLE = "Halory-Ito";
export const APP_AUTHOR_URL = `https://github.com/${APP_AUTHOR_HANDLE}`;
export const APP_REPOSITORY_SLUG = `${APP_AUTHOR_HANDLE}/Easeify`;
export const APP_REPOSITORY_URL = `https://github.com/${APP_REPOSITORY_SLUG}`;
export const APP_RELEASES_URL = `${APP_REPOSITORY_URL}/releases`;
export const APP_ISSUES_URL = `${APP_REPOSITORY_URL}/issues`;

export const APP_PROJECT_LINKS: readonly ProjectLinkItem[] = [
  {
    id: "author",
    label: "作者",
    description: `${APP_AUTHOR_NAME} (@${APP_AUTHOR_HANDLE})`,
    url: APP_AUTHOR_URL,
  },
  {
    id: "repository",
    label: "GitHub 仓库",
    description: APP_REPOSITORY_SLUG,
    url: APP_REPOSITORY_URL,
  },
  {
    id: "releases",
    label: "版本发布",
    description: "查看更新日志与桌面端安装包",
    url: APP_RELEASES_URL,
  },
  {
    id: "issues",
    label: "问题反馈",
    description: "提交 Bug 报告或功能建议",
    url: APP_ISSUES_URL,
  },
];

export function getFallbackAppVersion(): string {
  return typeof __APP_VERSION__ === "string" && __APP_VERSION__.trim()
    ? __APP_VERSION__.trim()
    : "0.1.0";
}
