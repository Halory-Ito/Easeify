import { describe, expect, it } from "vite-plus/test";
import {
  applyCoverDragDelta,
  clampImagePosition,
  computeCoverOverflow,
  computeSquareCropRect,
  DEFAULT_IMAGE_POSITION,
  parseImagePosition,
} from "@/lib/image-position";

describe("image-position", () => {
  it("parses and clamps stored image position safely", () => {
    expect(parseImagePosition(null)).toEqual(DEFAULT_IMAGE_POSITION);
    expect(parseImagePosition("broken")).toEqual(DEFAULT_IMAGE_POSITION);
    expect(parseImagePosition('{"x":25,"y":80}')).toEqual({ x: 25, y: 80 });
    expect(parseImagePosition('{"x":-10,"y":150}')).toEqual({ x: 0, y: 100 });
    expect(clampImagePosition({ x: 33.6, y: Number.NaN })).toEqual({ x: 34, y: 50 });
  });

  it("computes cover overflow and tracks pointer drag 1:1 along overflow axis", () => {
    // 1920x1080 landscape in a 100x100 square -> scales to ~177.78x100, x overflow ~77.78, y overflow 0
    const overflow = computeCoverOverflow({ width: 100, height: 100 }, { width: 200, height: 100 });
    expect(overflow).toEqual({ x: 100, y: 0 });

    // Dragging right by 25px on 100px overflow shifts x% from 50 -> 25 and locks y at 50
    expect(
      applyCoverDragDelta(
        { x: 50, y: 50 },
        { dx: 25, dy: 40 },
        { width: 100, height: 100 },
        { width: 200, height: 100 },
      ),
    ).toEqual({ x: 25, y: 50 });

    // Without natural dimensions, falls back to container bounds
    expect(
      applyCoverDragDelta({ x: 50, y: 50 }, { dx: 0, dy: 50 }, { width: 400, height: 200 }),
    ).toEqual({ x: 50, y: 25 });
  });

  it("computes square crop rectangle matching object-position percentages", () => {
    expect(computeSquareCropRect({ width: 1600, height: 900 }, { x: 0, y: 50 })).toEqual({
      sx: 0,
      sy: 0,
      size: 900,
    });
    expect(computeSquareCropRect({ width: 1600, height: 900 }, { x: 50, y: 50 })).toEqual({
      sx: 350,
      sy: 0,
      size: 900,
    });
    expect(computeSquareCropRect({ width: 1600, height: 900 }, { x: 100, y: 50 })).toEqual({
      sx: 700,
      sy: 0,
      size: 900,
    });
    expect(computeSquareCropRect({ width: 800, height: 1200 }, { x: 50, y: 25 })).toEqual({
      sx: 0,
      sy: 100,
      size: 800,
    });
  });
});
