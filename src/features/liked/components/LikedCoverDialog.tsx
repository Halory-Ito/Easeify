import { Heart, ImagePlus, Move } from "lucide-react";
import { type ChangeEvent, type PointerEvent, useEffect, useMemo, useRef, useState } from "react";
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
import { LoadingIndicator } from "@/components/ui/LoadingIndicator";
import {
  applyCoverDragDelta,
  computeCoverOverflow,
  cropSquareCoverBlob,
  DEFAULT_IMAGE_POSITION,
  type ImageDimensions,
  type ImagePosition,
} from "@/lib/image-position";
import { cn } from "@/lib/utils";

const PREVIEW_SIZE = 208;

export interface LikedCoverDialogProps {
  open: boolean;
  currentCoverUrl: string | null;
  hasCustomCover: boolean;
  busy: boolean;
  onSave: (blob: Blob, name?: string) => Promise<boolean>;
  onReset: () => Promise<boolean>;
  onClose: () => void;
}

export function LikedCoverDialog({
  open,
  currentCoverUrl,
  hasCustomCover,
  busy,
  onSave,
  onReset,
  onClose,
}: LikedCoverDialogProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [position, setPosition] = useState<ImagePosition>(DEFAULT_IMAGE_POSITION);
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

  useEffect(() => {
    if (!open) return;
    setSelectedFile(null);
    setPreviewUrl(null);
    setPosition(DEFAULT_IMAGE_POSITION);
    setPositionDirty(false);
    setNaturalSize(null);
    setDragging(false);
    dragStateRef.current = null;
  }, [open]);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [selectedFile]);

  const displayedUrl = previewUrl ?? currentCoverUrl;

  const canReposition = useMemo(() => {
    if (!displayedUrl || !naturalSize) return false;
    const overflow = computeCoverOverflow(
      { width: PREVIEW_SIZE, height: PREVIEW_SIZE },
      naturalSize,
    );
    return overflow.x > 0.5 || overflow.y > 0.5;
  }, [displayedUrl, naturalSize]);

  const isOffsetFromCenter =
    position.x !== DEFAULT_IMAGE_POSITION.x || position.y !== DEFAULT_IMAGE_POSITION.y;

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file && file.type.startsWith("image/")) {
      setSelectedFile(file);
      setPosition(DEFAULT_IMAGE_POSITION);
      setPositionDirty(false);
      setNaturalSize(null);
    }
    event.target.value = "";
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!displayedUrl || !canReposition) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origin: position,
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
    setPosition(next);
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

  const canSave = Boolean(selectedFile) || (positionDirty && Boolean(displayedUrl));

  const handleSave = async () => {
    if (!canSave || saving || busy) return;
    setSaving(true);
    try {
      let blob: Blob;
      if (selectedFile && previewUrl) {
        blob =
          selectedFile.type === "image/gif" && !isOffsetFromCenter
            ? selectedFile
            : await cropSquareCoverBlob(previewUrl, position, { mimeType: selectedFile.type });
      } else if (displayedUrl) {
        blob = await cropSquareCoverBlob(displayedUrl, position);
      } else {
        return;
      }

      const ok = await onSave(blob, selectedFile?.name);
      if (ok) onClose();
    } catch {
      toast.error("裁剪封面失败，请检查图片格式");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (saving || busy) return;
    const ok = await onReset();
    if (ok) onClose();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !saving && !busy) onClose();
      }}
    >
      <DialogContent aria-describedby={undefined} className="max-w-[380px]">
        <DialogHeader>
          <DialogTitle>自定义「我喜欢」封面</DialogTitle>
        </DialogHeader>

        <div className="flex flex-col items-center gap-3.5 py-2">
          {displayedUrl ? (
            <div
              ref={coverBoxRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerEnd}
              onPointerCancel={handlePointerEnd}
              className={cn(
                "group relative h-52 w-52 overflow-hidden rounded-[var(--radius-media)] bg-bg-card-mid shadow-[var(--shadow-heavy)]",
                canReposition && "touch-none select-none",
                canReposition && (dragging ? "cursor-grabbing" : "cursor-grab"),
              )}
            >
              <img
                src={displayedUrl}
                alt="我喜欢封面预览"
                draggable={false}
                onLoad={(event) => {
                  setNaturalSize({
                    width: event.currentTarget.naturalWidth,
                    height: event.currentTarget.naturalHeight,
                  });
                }}
                style={{ objectPosition: `${position.x}% ${position.y}%` }}
                className="pointer-events-none h-full w-full object-cover select-none"
              />
              {canReposition ? (
                <span
                  className={cn(
                    "pointer-events-none absolute inset-x-2 bottom-2 flex items-center justify-center gap-1 rounded-[var(--radius-control)] bg-bg-surface/85 px-2.5 py-1 text-[0.75rem] font-medium text-text-base backdrop-blur-sm transition-opacity",
                    dragging ? "opacity-100" : "opacity-0 group-hover:opacity-100",
                  )}
                >
                  <Move className="h-3.5 w-3.5 text-brand" />
                  拖动调整位置
                </span>
              ) : null}
            </div>
          ) : (
            <Button
              variant="icon"
              aria-label="选择封面图片"
              onClick={() => fileInputRef.current?.click()}
              className="group relative h-52 w-52 overflow-hidden rounded-[var(--radius-media)] bg-bg-card-mid shadow-[var(--shadow-heavy)]"
            >
              <Heart className="h-14 w-14 fill-brand/30 text-brand" />
              <span className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-bg-card-mid text-text-base opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                <ImagePlus className="h-6 w-6" />
                <span className="text-[0.8125rem] font-bold">选择图片</span>
              </span>
            </Button>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button
              variant="darkPill"
              disabled={saving || busy}
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-1.5 text-[0.8125rem]"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              {displayedUrl ? "更换图片" : "选择图片"}
            </Button>

            {canReposition && isOffsetFromCenter ? (
              <Button
                variant="darkPill"
                disabled={saving || busy}
                onClick={() => {
                  setPosition(DEFAULT_IMAGE_POSITION);
                  setPositionDirty(true);
                }}
                className="px-3.5 py-1.5 text-[0.8125rem]"
              >
                居中
              </Button>
            ) : null}

            {hasCustomCover ? (
              <Button
                variant="darkPill"
                disabled={saving || busy}
                onClick={() => void handleReset()}
                className="px-3.5 py-1.5 text-[0.8125rem] text-negative hover:text-negative"
              >
                恢复默认
              </Button>
            ) : null}
          </div>

          <Input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>

        <DialogFooter>
          <Button
            variant="darkPill"
            disabled={saving || busy}
            onClick={onClose}
            className="px-5 py-2 text-[0.8125rem]"
          >
            取消
          </Button>
          <Button
            variant="brandPill"
            disabled={!canSave || saving || busy}
            onClick={() => void handleSave()}
            className="px-5 py-2 text-[0.8125rem] normal-case tracking-normal"
          >
            {saving || busy ? <LoadingIndicator label="保存中" /> : "保存封面"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
