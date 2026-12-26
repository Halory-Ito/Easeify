import { LoadingIndicator } from "@/components/ui/LoadingIndicator";
import { Folder, ImagePlus, ListMusic } from "lucide-react";
import { type ChangeEvent, type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  buildFolderSelectOptions,
  getDescendantFolderIds,
} from "@/features/library/utils/folder-tree";
import { useTrackCoverUrl } from "@/features/local-music/hooks/use-local-music";
import type { PlaylistFolder } from "@/lib/db/db";

const ROOT_FOLDER_VALUE = "__root__";

export interface EditorInitialValues {
  id?: string;
  name: string;
  description?: string;
  parentFolderId?: string;
  hasCover?: boolean;
}

export interface EditorSubmitPayload {
  name: string;
  description?: string;
  parentFolderId?: string;
  /** `Blob` = replace cover, `null` = remove cover, `undefined` = keep existing */
  coverBlob?: Blob | null;
}

export interface FolderPlaylistEditorModalProps {
  open: boolean;
  kind: "folder" | "playlist";
  mode: "create" | "edit";
  initialValues: EditorInitialValues;
  allFolders: PlaylistFolder[];
  onSubmit: (payload: EditorSubmitPayload) => Promise<void>;
  onClose: () => void;
}

export function FolderPlaylistEditorModal({
  open,
  kind,
  mode,
  initialValues,
  allFolders,
  onSubmit,
  onClose,
}: FolderPlaylistEditorModalProps) {
  const [name, setName] = useState(initialValues.name);
  const [description, setDescription] = useState(initialValues.description ?? "");
  const [parentFolderId, setParentFolderId] = useState(
    initialValues.parentFolderId ?? ROOT_FOLDER_VALUE,
  );
  const [coverBlob, setCoverBlob] = useState<Blob | null | undefined>(undefined);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const existingCoverUrl = useTrackCoverUrl(
    mode === "edit" && initialValues.hasCover ? initialValues.id : undefined,
  );

  // Reset form state whenever modal opens or target changes
  useEffect(() => {
    if (!open) return;
    setName(initialValues.name);
    setDescription(initialValues.description ?? "");
    setParentFolderId(initialValues.parentFolderId || ROOT_FOLDER_VALUE);
    setCoverBlob(undefined);
    setPreviewUrl(null);
  }, [open, initialValues]);

  // Manage preview Object URL lifecycle
  useEffect(() => {
    if (!(coverBlob instanceof Blob)) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(coverBlob);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [coverBlob]);

  const folderOptions = useMemo(() => {
    const excludeIds =
      kind === "folder" && mode === "edit" && initialValues.id
        ? getDescendantFolderIds(allFolders, initialValues.id)
        : undefined;
    return buildFolderSelectOptions(allFolders, excludeIds);
  }, [allFolders, kind, mode, initialValues.id]);

  const displayedCoverUrl = coverBlob === null ? null : (previewUrl ?? existingCoverUrl);

  const handleCoverChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file && file.type.startsWith("image/")) {
      setCoverBlob(file);
    }
    event.target.value = "";
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    try {
      await onSubmit({
        name: name.trim(),
        description: description.trim() || undefined,
        parentFolderId: parentFolderId === ROOT_FOLDER_VALUE ? undefined : parentFolderId,
        coverBlob,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const entityLabel = kind === "folder" ? "文件夹" : "歌单";
  const modalTitle = mode === "create" ? `新建${entityLabel}` : `编辑${entityLabel}信息`;

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => (!nextOpen ? onClose() : undefined)}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{modalTitle}</DialogTitle>
        </DialogHeader>

        <form
          onSubmit={handleSubmit}
          className="grid grid-cols-1 gap-5 sm:grid-cols-[auto_minmax(0,1fr)]"
        >
          {/* Custom Cover Upload */}
          <div className="flex flex-col items-center justify-center gap-2 sm:row-span-2">
            <Button
              variant="icon"
              aria-label="选择封面"
              onClick={() => fileInputRef.current?.click()}
              className="group relative h-36 w-36 overflow-hidden rounded-[var(--radius-media)] bg-bg-card-mid shadow-[var(--shadow-medium)]"
            >
              {displayedCoverUrl ? (
                <img
                  src={displayedCoverUrl}
                  alt="自定义封面预览"
                  className="h-full w-full object-cover"
                />
              ) : kind === "folder" ? (
                <Folder className="h-12 w-12 text-text-muted" />
              ) : (
                <ListMusic className="h-12 w-12 text-text-muted" />
              )}
              <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-bg-card-mid text-text-base opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                <ImagePlus className="h-6 w-6" />
                <span className="text-[0.75rem] font-bold">选择封面</span>
              </span>
            </Button>

            {displayedCoverUrl ? (
              <Button
                variant="icon"
                onClick={() => setCoverBlob(null)}
                className="h-auto w-auto text-[0.75rem] hover:bg-transparent hover:text-negative"
              >
                清除封面
              </Button>
            ) : (
              <span className="text-[0.6875rem] text-text-muted">封面</span>
            )}

            <Input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleCoverChange}
              className="hidden"
            />
          </div>

          {/* Name, Description & Parent Folder using shadcn/ui components */}
          <div className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="entity-name-input">{entityLabel}名称</Label>
              <Input
                id="entity-name-input"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={`输入${entityLabel}名称`}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="entity-desc-input">简介（可选）</Label>
              <Textarea
                id="entity-desc-input"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={`添加${entityLabel}介绍、心情或备注...`}
                className="resize-none"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="entity-parent-select">所属文件夹</Label>
              <Select value={parentFolderId} onValueChange={setParentFolderId}>
                <SelectTrigger id="entity-parent-select">
                  <SelectValue placeholder="选择所属文件夹" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ROOT_FOLDER_VALUE}>根目录（不归属文件夹）</SelectItem>
                  {folderOptions.map((option) => (
                    <SelectItem key={option.id} value={option.id}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="darkPill" onClick={onClose}>
              取消
            </Button>
            <Button type="submit" variant="brandPill" disabled={!name.trim() || saving}>
              {saving ? <LoadingIndicator label="保存中" /> : "保存"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
