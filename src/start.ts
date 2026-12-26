import { createStart } from "@tanstack/react-start";
import { getLocalServerConfig, isTauriRuntime } from "@/lib/tauri";

export const startInstance = createStart(() => ({
  serverFns: {
    fetch: async (url, init) => {
      if (isTauriRuntime()) {
        const server = await getLocalServerConfig();
        if (server) {
          const target =
            typeof url === "string" && url.startsWith("/") ? `${server.baseUrl}${url}` : url;
          const headers = new Headers(init?.headers);
          headers.set("x-easeify-token", server.token);
          return fetch(target, { ...init, headers });
        }
      }
      return fetch(url, init);
    },
  },
}));
