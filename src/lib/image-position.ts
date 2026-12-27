export interface ImagePosition {
  x: number;
  y: number;
}

export interface ImageDimensions {
  width: number;
  height: number;
}

export const DEFAULT_IMAGE_POSITION: ImagePosition = { x: 50, y: 50 };

export function clampImagePosition(pos: ImagePosition): ImagePosition {
  const clamp = (value: number) =>
    Number.isFinite(value) ? Math.min(100, Math.max(0, Math.round(value))) : 50;
  return {
    x: clamp(pos.x),
    y: clamp(pos.y),
  };
}

export function parseImagePosition(raw: string | null): ImagePosition {
  if (!raw) return DEFAULT_IMAGE_POSITION;
  try {
    const parsed = JSON.parse(raw) as Partial<ImagePosition> | null;
    if (typeof parsed?.x === "number" && typeof parsed?.y === "number") {
      return clampImagePosition({ x: parsed.x, y: parsed.y });
    }
  } catch {
    // Fall back to centered default when stored value is malformed.
  }
  return DEFAULT_IMAGE_POSITION;
}

/**
 * Computes how many pixels an `object-cover` image overflows its container on each axis.
 */
export function computeCoverOverflow(
  container: ImageDimensions,
  natural: ImageDimensions,
): { x: number; y: number } {
  if (container.width <= 0 || container.height <= 0 || natural.width <= 0 || natural.height <= 0) {
    return { x: 0, y: 0 };
  }
  const scale = Math.max(container.width / natural.width, container.height / natural.height);
  return {
    x: Math.max(0, natural.width * scale - container.width),
    y: Math.max(0, natural.height * scale - container.height),
  };
}

/**
 * Applies a pointer drag delta to an `object-position` percentage.
 * When `natural` dimensions are known, movement tracks the cursor 1:1 along the overflow axis.
 */
export function applyCoverDragDelta(
  start: ImagePosition,
  delta: { dx: number; dy: number },
  container: ImageDimensions,
  natural?: ImageDimensions | null,
): ImagePosition {
  if (natural && natural.width > 0 && natural.height > 0) {
    const overflow = computeCoverOverflow(container, natural);
    const nextX = overflow.x > 0.5 ? start.x - (delta.dx / overflow.x) * 100 : 50;
    const nextY = overflow.y > 0.5 ? start.y - (delta.dy / overflow.y) * 100 : 50;
    return clampImagePosition({ x: nextX, y: nextY });
  }

  const shiftX = container.width > 0 ? (delta.dx / container.width) * 100 : 0;
  const shiftY = container.height > 0 ? (delta.dy / container.height) * 100 : 0;
  return clampImagePosition({
    x: start.x - shiftX,
    y: start.y - shiftY,
  });
}

/**
 * Computes the exact 1:1 source crop rectangle matching CSS `object-fit: cover`
 * with `object-position: ${position.x}% ${position.y}%`.
 */
export function computeSquareCropRect(
  natural: ImageDimensions,
  position: ImagePosition,
): { sx: number; sy: number; size: number } {
  const clamped = clampImagePosition(position);
  const size = Math.max(1, Math.min(natural.width, natural.height));
  const sx = Math.round(((natural.width - size) * clamped.x) / 100);
  const sy = Math.round(((natural.height - size) * clamped.y) / 100);
  return { sx, sy, size };
}

export async function cropSquareCoverBlob(
  sourceUrl: string,
  position: ImagePosition,
  options?: { mimeType?: string; maxSize?: number },
): Promise<Blob> {
  const image = new Image();
  image.src = sourceUrl;
  await image.decode();

  const { sx, sy, size } = computeSquareCropRect(
    { width: image.naturalWidth, height: image.naturalHeight },
    position,
  );
  const outSize = Math.min(size, options?.maxSize ?? 1024);

  const canvas = document.createElement("canvas");
  canvas.width = outSize;
  canvas.height = outSize;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("无法创建画布上下文");
  }
  ctx.drawImage(image, sx, sy, size, size, 0, 0, outSize, outSize);

  const mimeType =
    options?.mimeType === "image/png" || options?.mimeType === "image/webp"
      ? options.mimeType
      : "image/jpeg";
  const quality = mimeType === "image/jpeg" ? 0.92 : undefined;

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("无法导出裁剪后的封面图片"));
      },
      mimeType,
      quality,
    );
  });
}
