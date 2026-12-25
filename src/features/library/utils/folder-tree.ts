import type { PlaylistFolder } from "@/lib/db/db";

/**
 * Builds the breadcrumb chain from top-level folder down to `folderId`.
 * Guards against malformed cycles.
 */
export function getFolderBreadcrumbs(
  folders: PlaylistFolder[],
  folderId?: string,
): PlaylistFolder[] {
  if (!folderId) return [];
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  const chain: PlaylistFolder[] = [];
  const visited = new Set<string>();

  let currentId: string | undefined = folderId;
  while (currentId && !visited.has(currentId)) {
    const folder = byId.get(currentId);
    if (!folder) break;
    visited.add(currentId);
    chain.push(folder);
    currentId = folder.parentId;
  }

  return chain.reverse();
}

/**
 * Returns a set containing `rootFolderId` and all of its nested descendant folder IDs.
 */
export function getDescendantFolderIds(
  folders: PlaylistFolder[],
  rootFolderId: string,
): Set<string> {
  const childrenByParent = new Map<string, string[]>();
  for (const folder of folders) {
    if (!folder.parentId) continue;
    const list = childrenByParent.get(folder.parentId) ?? [];
    list.push(folder.id);
    childrenByParent.set(folder.parentId, list);
  }

  const result = new Set<string>();
  const stack = [rootFolderId];
  while (stack.length > 0) {
    const id = stack.pop();
    if (!id || result.has(id)) continue;
    result.add(id);
    const children = childrenByParent.get(id);
    if (children) {
      for (const childId of children) {
        stack.push(childId);
      }
    }
  }
  return result;
}

/**
 * Returns false if moving `folderId` under `targetParentId` would create a cycle.
 */
export function canMoveFolder(
  folders: PlaylistFolder[],
  folderId: string,
  targetParentId?: string,
): boolean {
  if (!targetParentId) return true;
  if (folderId === targetParentId) return false;
  const descendants = getDescendantFolderIds(folders, folderId);
  return !descendants.has(targetParentId);
}

export interface FolderSelectOption {
  id: string;
  label: string;
  depth: number;
}

/**
 * Builds depth-ordered select options for choosing a parent folder.
 */
export function buildFolderSelectOptions(
  folders: PlaylistFolder[],
  excludeIds?: Set<string>,
): FolderSelectOption[] {
  const childrenByParent = new Map<string | undefined, PlaylistFolder[]>();
  for (const folder of folders) {
    const key = folder.parentId || undefined;
    const list = childrenByParent.get(key) ?? [];
    list.push(folder);
    childrenByParent.set(key, list);
  }

  const options: FolderSelectOption[] = [];

  const visit = (parentId: string | undefined, depth: number, prefix: string) => {
    const children = childrenByParent.get(parentId) ?? [];
    const sorted = [...children].sort((a, b) => a.name.localeCompare(b.name, "zh-CN"));
    for (const folder of sorted) {
      if (excludeIds?.has(folder.id)) continue;
      const label = prefix ? `${prefix} / ${folder.name}` : folder.name;
      options.push({ id: folder.id, label, depth });
      visit(folder.id, depth + 1, label);
    }
  };

  visit(undefined, 0, "");
  return options;
}
