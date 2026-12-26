import { hourlyPlays, summarizeHistory } from "../utils/history-summary";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useRef, useState } from "react";
import { getEaseifyDb } from "@/lib/db/db";
import { calendarDays, monthStart, nextDay, summarizeMonth } from "../utils/history-calendar";

const pageSize = 50;

export function usePlaybackHistory() {
  const [month, setMonth] = useState(() => monthStart(new Date()));
  const [selected, setSelected] = useState<number | null>(null);
  const [preview, setPreview] = useState<number | null>(null);
  const [limit, setLimit] = useState(pageSize);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const cancelPrefetch = () => clearTimeout(timer.current);
  useEffect(() => () => clearTimeout(timer.current), []);

  const earliest = useLiveQuery(async () => {
    const keys = await getEaseifyDb()?.playHistory.orderBy("playedAt").limit(1).keys();
    return Number(keys?.[0] ?? Date.now());
  }, []);

  const calendar = useLiveQuery(async () => {
    const db = getEaseifyDb();
    const keys = await db?.playHistory
      .where("playedAt")
      .between(month, monthStart(new Date(month), 1), true, false)
      .keys();
    const days = calendarDays(month, (keys ?? []).map(Number));
    return { month, days, stats: summarizeMonth(days) };
  }, [month]);

  // Keep a single live subscription. Selecting the prefetched day reuses its in-flight read.
  const target = selected ?? preview;
  useEffect(() => {
    if (target !== null) void import("../components/HistorySummary").catch(() => undefined);
  }, [target]);
  const result = useLiveQuery(async () => {
    const db = getEaseifyDb();
    if (target === null || !db) return null;
    const entries = await db.playHistory
      .where("playedAt")
      .between(target, nextDay(target), true, false)
      .reverse()
      .limit(limit + 1)
      .toArray();
    const page = entries.slice(0, limit);
    const ids = [...new Set(page.map((item) => item.trackId))];
    const tracks = await db.tracks.bulkGet(ids);
    const byId = new Map(ids.map((id, index) => [id, tracks[index]]));
    const rows = page.flatMap((entry) => {
      const track = byId.get(entry.trackId) ?? entry.onlineTrack;
      return track ? [{ entry, track }] : [];
    });
    return { target, rows, more: entries.length > limit };
  }, [target, limit]);

  function prefetch(day: number, immediate = false) {
    cancelPrefetch();
    if (immediate) return setPreview(day);
    timer.current = setTimeout(() => setPreview(day), 100);
  }

  function choose(day: number | null) {
    cancelPrefetch();
    setPreview(null);
    setSelected(day);
    setLimit(pageSize);
  }

  function navigate(next: number) {
    choose(null);
    setMonth(next);
  }

  return {
    month,
    selected,
    earliest: earliest ?? month,
    stats: calendar?.month === month ? calendar.stats : undefined,
    days: calendar?.month === month ? calendar.days : undefined,
    page: result?.target === selected ? result : undefined,
    choose,
    navigate,
    prefetch,
    cancelPrefetch,
    loadMore: () => setLimit((value) => value + pageSize),
  };
}

export function useHistorySummary(day: number) {
  const result = useLiveQuery(async () => {
    const db = getEaseifyDb();
    if (!db) return null;
    const entries = await db.playHistory
      .where("playedAt")
      .between(day, nextDay(day), true, false)
      .toArray();
    return { ...summarizeHistory(entries), ...hourlyPlays(entries) };
  }, [day]);
  return result;
}
