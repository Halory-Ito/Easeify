import { Folder, ImagePlus, ListMusic, Move } from "lucide-react";
import {
  type ChangeEvent,
  type FormEvent,
  type PointerEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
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
import { LoadingIndicator } from "@/components/ui/LoadingIndicator";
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
import {
  applyCoverDragDelta,
  computeCoverOverflow,
  cropSquareCoverBlob,
  DEFAULT_IMAGE_POSITION,
  type ImageDimensions,
  type ImagePosition,
} from "@/lib/image-position";
import { cn } from "@/lib/utils";

const ROOT_FOLDER_VALUE = "__root__";
const COVER_PREVIEW_SIZE = 144;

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
  const [coverPosition, setCoverPosition] = useState<ImagePosition>(DEFAULT_IMAGE_POSITION);
  const [positionDirty, setPositionDirty] = useState(false);
  const [naturalSize, setNaturalSize] = useState<ImageDimensions | null>(null);
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const coverBoxRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origin: ImagePosition;
  } | null>(null);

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
    setCoverPosition(DEFAULT_IMAGE_POSITION);
    setPositionDirty(false);
    setNaturalSize(null);
    setDragging(false);
    dragStateRef.current = null;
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

  const canReposition = useMemo(() => {
    if (!displayedCoverUrl || !naturalSize) return false;
    const overflow = computeCoverOverflow(
      { width: COVER_PREVIEW_SIZE, height: COVER_PREVIEW_SIZE },
      naturalSize,
    );
    return overflow.x > 0.5 || overflow.y > 0.5;
  }, [displayedCoverUrl, naturalSize]);

  const isOffsetFromCenter =
    coverPosition.x !== DEFAULT_IMAGE_POSITION.x || coverPosition.y !== DEFAULT_IMAGE_POSITION.y;

  const handleCoverChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file && file.type.startsWith("image/")) {
      setCoverBlob(file);
      setCoverPosition(DEFAULT_IMAGE_POSITION);
      setPositionDirty(false);
      setNaturalSize(null);
    }
    event.target.value = "";
  };

  const handleClearCover = () => {
    setCoverBlob(null);
    setCoverPosition(DEFAULT_IMAGE_POSITION);
    setPositionDirty(false);
    setNaturalSize(null);
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!displayedCoverUrl || !canReposition) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origin: coverPosition,
    };
    setDragging(true);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    const container = coverBoxRef.current;
    if (!drag || !container || drag.pointerId !== event.pointerId) return;
    const rect = container.getBoundingClientRect();
    const next = applyCoverDragDelta(
      drag.origin,
      { dx: event.clientX - drag.startX, dy: event.clientY - drag.startY },
      { width: rect.width, height: rect.height },
      naturalSize,
    );
    setCoverPosition(next);
    setPositionDirty(true);
  };

  const handlePointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    dragStateRef.current = null;
    setDragging(false);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    try {
      let nextCoverBlob = coverBlob;
      const shouldCropNewCover =
        coverBlob instanceof Blob &&
        Boolean(previewUrl) &&
        !(coverBlob.type === "image/gif" && !isOffsetFromCenter);
      const shouldCropExistingCover =
        coverBlob === undefined && positionDirty && Boolean(existingCoverUrl);

      if (shouldCropNewCover && previewUrl && coverBlob instanceof Blob) {
        nextCoverBlob = await cropSquareCoverBlob(previewUrl, coverPosition, {
          mimeType: coverBlob.type,
        });
      } else if (shouldCropExistingCover && existingCoverUrl) {
        nextCoverBlob = await cropSquareCoverBlob(existingCoverUrl, coverPosition);
      }

      await onSubmit({
        name: name.trim(),
        description: description.trim() || undefined,
        parentFolderId: parentFolderId === ROOT_FOLDER_VALUE ? undefined : parentFolderId,
        coverBlob: nextCoverBlob,
      });
      onClose();
    } catch {
      toast.error("保存封面失败，请重试");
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
          {/* Custom Cover Upload & Position Adjuster */}
          <div className="flex flex-col items-center justify-center gap-2 sm:row-span-2">
            {displayedCoverUrl ? (
              <div
                ref={coverBoxRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerEnd}
                onPointerCancel={handlePointerEnd}
                className={cn(
                  "group relative h-36 w-36 overflow-hidden rounded-[var(--radius-media)] bg-bg-card-mid shadow-[var(--shadow-medium)]",
                  canReposition && "touch-none select-none",
                  canReposition && (dragging ? "cursor-grabbing" : "cursor-grab"),
                )}
              >
                <img
                  src={displayedCoverUrl}
                  alt="自定义封面预览"
                  draggable={false}
                  onLoad={(event) => {
                    setNaturalSize({
                      width: event.currentTarget.naturalWidth,
                      height: event.currentTarget.naturalHeight,
                    });
                  }}
                  style={{ objectPosition: `${coverPosition.x}% ${coverPosition.y}%` }}
                  className="pointer-events-none h-full w-full object-cover select-none"
                />
                {canReposition ? (
                  <span
                    className={cn(
                      "pointer-events-none absolute inset-x-1.5 bottom-1.5 flex items-center justify-center gap-1 rounded-[var(--radius-control)] bg-bg-surface/85 px-2 py-0.5 text-[0.6875rem] font-medium text-text-base backdrop-blur-sm transition-opacity",
                      dragging ? "opacity-100" : "opacity-0 group-hover:opacity-100",
                    )}
                  >
                    <Move className="h-3 w-3 text-brand" />
                    拖动调整位置
                  </span>
                ) : null}
              </div>
            ) : (
              <Button
                variant="icon"
                aria-label="选择封面"
                onClick={() => fileInputRef.current?.click()}
                className="group relative h-36 w-36 overflow-hidden rounded-[var(--radius-media)] bg-bg-card-mid shadow-[var(--shadow-medium)]"
              >
                {kind === "folder" ? (
                  <Folder className="h-12 w-12 text-text-muted" />
                ) : (
                  <ListMusic className="h-12 w-12 text-text-muted" />
                )}
                <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-bg-card-mid text-text-base opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                  <ImagePlus className="h-6 w-6" />
                  <span className="text-[0.75rem] font-bold">选择封面</span>
                </span>
              </Button>
            )}

            {displayedCoverUrl ? (
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <Button
                  variant="icon"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-auto w-auto text-[0.75rem] hover:bg-transparent hover:text-text-base"
                >
                  更换封面
                </Button>
                {canReposition && isOffsetFromCenter ? (
                  <Button
                    variant="icon"
                    onClick={() => {
                      setCoverPosition(DEFAULT_IMAGE_POSITION);
                      setPositionDirty(true);
                    }}
                    className="h-auto w-auto text-[0.75rem] hover:bg-transparent hover:text-text-base"
                  >
                    居中
                  </Button>
                ) : null}
                <Button
                  variant="icon"
                  onClick={handleClearCover}
                  className="h-auto w-auto text-[0.75rem] hover:bg-transparent hover:text-negative"
                >
                  清除封面
                </Button>
              </div>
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
