import { useMaterialSync } from "../hooks/use-material";
import { useCardStyleSync } from "../hooks/use-card-style";
import type { ReactNode } from "react";
import { BackgroundContext, useBackgroundState } from "../hooks/use-background";

export function BackgroundShell({ children }: { children: ReactNode }) {
  const state = useBackgroundState();
  const cardStyle = useCardStyleSync();
  const { url, effects } = state;
  useMaterialSync(Boolean(url));
  return (
    <BackgroundContext.Provider value={state}>
      <div
        className="relative isolate flex h-screen flex-col overflow-hidden bg-bg-base text-text-base"
        data-card-style={cardStyle}
      >
        {url && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 bg-cover bg-center"
            style={{ backgroundImage: `url("${url}")` }}
          >
            <div
              className="absolute inset-0"
              style={{
                backdropFilter: `blur(${effects.blur}px)`,
                backgroundColor: `color-mix(in srgb, var(--color-bg-base) ${effects.mask}%, transparent)`,
              }}
            />
          </div>
        )}
        {children}
      </div>
    </BackgroundContext.Provider>
  );
}
