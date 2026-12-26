import type { DragEvent } from "react";
import type { Track } from "@/lib/db/db";

const type = "application/x-easeify-track";
let active: Track | undefined;

export function trackDragProps(track: Track) {
  return {
    draggable: true,
    onDragStart(event: DragEvent) {
      active = track;
      event.dataTransfer.clearData();
      event.dataTransfer.setData(type, track.id);
      event.dataTransfer.effectAllowed = "copy";
    },
    onDragEnd() {
      active = undefined;
    },
  };
}

export function isTrackDrag(data: DataTransfer) {
  return !!active && data.types.includes(type);
}

export function takeDraggedTrack(data: DataTransfer) {
  const track = active;
  active = undefined;
  return track?.id === data.getData(type) ? track : undefined;
}
