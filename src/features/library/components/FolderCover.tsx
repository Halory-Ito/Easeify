import { Folder } from "lucide-react";
import { useFolderCoverUrl } from "@/features/library/hooks/use-local-library";
import { cn } from "@/lib/utils";

interface FolderCoverProps {
  folder: { id: string; name: string; hasCover?: boolean };
  className: string;
  iconClassName: string;
}

export function FolderCover({ folder, className, iconClassName }: FolderCoverProps) {
  const url = useFolderCoverUrl(folder.id, folder.hasCover);
  return (
    <span className={cn("flex shrink-0 items-center justify-center overflow-hidden", className)}>
      {url ? (
        <img src={url} alt={folder.name} className="h-full w-full object-cover" loading="lazy" />
      ) : (
        <Folder className={cn("text-text-muted", iconClassName)} />
      )}
    </span>
  );
}
