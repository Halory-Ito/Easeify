import { createMemoryHistory } from "@tanstack/react-router";
import { expect, it, vi } from "vite-plus/test";
import { getRouter } from "@/router";

it.each(["tracks", "playlists", "artists", "albums", "history"])(
  "matches the %s library page directly",
  async (tab) => {
    const path = "/library/" + tab;
    const router = getRouter();
    router.update({
      ...router.options,
      isServer: true,
      history: createMemoryHistory({ initialEntries: [path] }),
    });
    await router.load();
    expect(router.state.matches.map((match) => match.routeId)).toEqual([
      "__root__",
      "/library",
      path,
    ]);
    expect(router.state.matches.at(-1)?.status).toBe("success");
  },
);

it("redirects the library index to local music", async () => {
  const router = getRouter();
  router.update({
    ...router.options,
    isServer: true,
    history: createMemoryHistory({ initialEntries: ["/library"] }),
  });
  const resolve = vi.spyOn(router, "resolveRedirect");
  await router.load();
  expect(resolve).toHaveBeenCalledWith(
    expect.objectContaining({
      options: expect.objectContaining({ to: "/library/tracks", replace: true }),
    }),
  );
});
