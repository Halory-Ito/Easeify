import { useQuery } from "@tanstack/react-query";
import { useCallback } from "react";
import { toast } from "sonner";
import { APP_NAME, type AppInfo, getFallbackAppVersion } from "@/features/settings/utils/app-info";
import { getFreshnessPolicy } from "@/lib/query-freshness";
import { getNativeAppVersion, isTauriRuntime, openExternalUrl } from "@/lib/tauri";

function getDefaultAppInfo(): AppInfo {
  return {
    name: APP_NAME,
    version: getFallbackAppVersion(),
  };
}

async function fetchAppInfo(): Promise<AppInfo> {
  const fallback = getDefaultAppInfo();
  if (!isTauriRuntime()) {
    return fallback;
  }
  try {
    const version = await getNativeAppVersion();
    if (!version) return fallback;
    return {
      name: APP_NAME,
      version,
    };
  } catch {
    return fallback;
  }
}

export function useAppInfo() {
  const { data: appInfo = getDefaultAppInfo() } = useQuery({
    queryKey: ["app-info"],
    queryFn: fetchAppInfo,
    placeholderData: getDefaultAppInfo,
    ...getFreshnessPolicy("IMMUTABLE"),
    enabled: typeof window !== "undefined",
  });

  const openLink = useCallback(async (url: string) => {
    try {
      await openExternalUrl(url);
    } catch {
      toast.error("无法打开外部链接");
    }
  }, []);

  return {
    appInfo,
    openLink,
  };
}
