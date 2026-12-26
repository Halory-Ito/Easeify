import { expect, it } from "vite-plus/test";
import { libraryScrollRefs } from "@/features/library/stores/library-tab-store";

it("restores each library tab independently across remounts", () => {
  const list = { dataset: {}, scrollTop: 0 };
  const leaveArtists = libraryScrollRefs.artists(list);
  list.scrollTop = 640;
  leaveArtists?.();
  const leaveAlbums = libraryScrollRefs.albums(list);
  expect(list.scrollTop).toBe(0);
  list.scrollTop = 120;
  leaveAlbums?.();
  libraryScrollRefs.artists(list);
  expect(list.scrollTop).toBe(640);
  expect(list.dataset).toEqual({ scrollRestorationId: "library-artists" });
});
