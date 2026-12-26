type LibraryTab = "tracks" | "playlists" | "artists" | "albums";
function createScrollRef(tab: LibraryTab) {
  let offset = 0;
  return (element: Pick<HTMLDivElement, "dataset" | "scrollTop"> | null) => {
    if (!element) return;
    element.dataset.scrollRestorationId = `library-${tab}`;
    element.scrollTop = offset;
    return () => {
      offset = element.scrollTop;
    };
  };
}

export const libraryScrollRefs = {
  tracks: createScrollRef("tracks"),
  playlists: createScrollRef("playlists"),
  artists: createScrollRef("artists"),
  albums: createScrollRef("albums"),
};
