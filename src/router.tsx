import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { LoadingIndicator } from "@/components/ui/LoadingIndicator";
import { getFreshnessPolicy } from "@/lib/query-freshness";
import { routeTree } from "./routeTree.gen";

export interface RouterContext {
  queryClient: QueryClient;
}

function DefaultRoutePending() {
  return (
    <div className="flex min-h-[240px] flex-1 items-center justify-center text-[0.875rem] text-text-muted">
      <LoadingIndicator label="正在加载页面" />
    </div>
  );
}

export function getRouter() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        ...getFreshnessPolicy("STANDARD"),
        retry: 1,
      },
    },
  });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    defaultPreload: "intent",
    defaultPendingComponent: DefaultRoutePending,
    defaultPendingMs: 200,
    defaultPendingMinMs: 200,
    scrollRestoration: true,
  });

  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
