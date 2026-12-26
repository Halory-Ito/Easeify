export interface SidebarItem {
  id: string;
  folderId?: string;
  sidebarOrder?: number;
}

export function compareSidebarOrder(a: SidebarItem, b: SidebarItem) {
  return (a.sidebarOrder ?? Number.MAX_SAFE_INTEGER) - (b.sidebarOrder ?? Number.MAX_SAFE_INTEGER);
}

export function moveInSidebar(
  items: SidebarItem[],
  id: string,
  folderId?: string,
  anchor?: string,
  after = false,
) {
  const source = items.find((item) => item.id === id);
  if (!source || id === anchor || (!anchor && source.folderId === folderId)) return [];
  const siblings = items.filter((item) => item.folderId === folderId).sort(compareSidebarOrder);
  const ordered = siblings.filter((item) => item.id !== id);
  const index = anchor ? ordered.findIndex((item) => item.id === anchor) : ordered.length;
  if (index < 0) return [];
  ordered.splice(index + (anchor && after ? 1 : 0), 0, source);
  if (siblings.length === ordered.length && ordered.every((item, i) => item === siblings[i]))
    return [];
  return ordered.flatMap((item, sidebarOrder) =>
    item.folderId === folderId && item.sidebarOrder === sidebarOrder
      ? []
      : [{ id: item.id, folderId, sidebarOrder }],
  );
}
