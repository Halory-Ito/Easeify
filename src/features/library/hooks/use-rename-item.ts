import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { create } from "zustand";
import { getEaseifyDb } from "@/lib/db/db";

interface Target {
  kind: "folder" | "playlist";
  id: string;
  name: string;
}

const useTarget = create<{ item: Target | null }>(() => ({ item: null }));

export function openRename(kind: Target["kind"], { id, name }: Pick<Target, "id" | "name">) {
  useTarget.setState({ item: { kind, id, name } });
}

export function useRenameItem() {
  const item = useTarget((s) => s.item);
  const close = () => useTarget.setState({ item: null });
  const save = useMutation({
    mutationFn: async (name: string) => {
      const db = getEaseifyDb();
      if (!db || !item || !name.trim()) throw new Error();
      const patch = { name: name.trim(), updatedAt: Date.now() };
      const changed =
        item.kind === "folder"
          ? await db.playlistFolders.update(item.id, patch)
          : await db.playlists.update(item.id, patch);
      if (!changed) throw new Error();
    },
    onSuccess: close,
    onError: () => toast.error("重命名失败，请重试"),
  });
  return { item, close, save };
}
