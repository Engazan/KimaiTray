import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { KimaiClient } from "../api/kimaiClient";
import { getTimesheets } from "../api/timesheetApi";
import type { TodayEntry } from "../types";
import { extractId, type KimaiTimesheetEntry } from "../api/kimaiTypes";
import { normalizeKimaiTags } from "../api/tagUtils";
import { getLocalDayRange, parseKimaiDate, toKimaiLocal } from "../utils/time";
import { useEntityLookup } from "./useEntityLookup";
import { getStringTimesheetMetadata } from "../api/timesheetMeta";
import { resolveEntityColors } from "../utils/colorMode";

const DEFAULT_VISIBLE = 5;
const PAGE_SIZE = 50;

export function useTodayTimesheets(
  client: KimaiClient | null,
  isConfigured: boolean,
  refreshIntervalSec: number,
) {
  const enabled = !!client && isConfigured;
  const [sortAsc, setSortAsc] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [today, setToday] = useState(() => toKimaiLocal(new Date()).slice(0, 10));
  const day = selectedDay ?? today;
  const isToday = day === today;

  useEffect(() => {
    let timeout: number;
    const syncToday = () => {
      window.clearTimeout(timeout);
      const now = new Date();
      setToday(toKimaiLocal(now).slice(0, 10));

      const midnight = new Date(now);
      midnight.setHours(24, 0, 0, 0);
      timeout = window.setTimeout(syncToday, midnight.getTime() - now.getTime());
    };

    syncToday();
    window.addEventListener("focus", syncToday);
    document.addEventListener("visibilitychange", syncToday);
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener("focus", syncToday);
      document.removeEventListener("visibilitychange", syncToday);
    };
  }, []);

  useEffect(() => {
    setSelectedDay(null);
    setExpanded(false);
  }, [client?.cacheScope]);

  function selectDay(nextDay: string) {
    if (nextDay > today || nextDay === day) return;
    setSelectedDay(nextDay === today ? null : nextDay);
    setExpanded(false);
  }

  const timesheetsQ = useQuery({
    queryKey: ["today-timesheets", client?.cacheScope, day],
    queryFn: async () => {
      const { begin, end } = getLocalDayRange(day);
      const entries = new Map<number, KimaiTimesheetEntry>();
      for (let page = 1; ; page += 1) {
        const batch = await getTimesheets(client!, {
          begin, end, page, orderBy: "begin", order: "DESC", size: PAGE_SIZE,
        });
        const previousCount = entries.size;
        for (const entry of batch) entries.set(entry.id, entry);
        if (batch.length < PAGE_SIZE || entries.size === previousCount) break;
      }
      return [...entries.values()];
    },
    enabled,
    refetchInterval: isToday ? refreshIntervalSec * 1000 : false,
    staleTime: 15_000,
  });

  const hasRunningEntry = (timesheetsQ.data ?? []).some(
    (entry) => entry.end === null,
  );
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!hasRunningEntry) return;
    const tick = () => setNowMs(Date.now());
    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [hasRunningEntry]);

  const neededIds = useMemo(() => {
    const raw = timesheetsQ.data ?? [];
    const projectIds = [...new Set(raw.map((e) => extractId(e.project)))];
    const activityIds = [...new Set(raw.map((e) => extractId(e.activity)))];
    return { projectIds, activityIds };
  }, [timesheetsQ.data]);

  const { projects, activities, customers } = useEntityLookup(
    client,
    enabled,
    neededIds.projectIds,
    neededIds.activityIds,
  );

  const { entries, totalDuration } = useMemo(() => {
    const raw = timesheetsQ.data ?? [];

    const mapped: TodayEntry[] = raw.map((entry) => {
      const projectId = extractId(entry.project);
      const activityId = extractId(entry.activity);
      const proj = projects.find((p) => p.id === projectId);
      const act = activities.find((a) => a.id === activityId);
      const cust = proj
        ? customers.find((c) => c.id === proj.customer)
        : undefined;

      const isRunning = entry.end === null;
      let duration = entry.duration;
      if (isRunning) {
        duration = Math.floor(
          (nowMs - parseKimaiDate(entry.begin).getTime()) / 1000,
        );
      }

      return {
        id: entry.id,
        projectId,
        activityId,
        project: proj?.name ?? `Project #${projectId}`,
        ...resolveEntityColors(proj, act, cust),
        customer: cust?.name ?? "",
        activity: act?.name ?? `Activity #${activityId}`,
        description: entry.description ?? "",
        tags: normalizeKimaiTags(entry.tags),
        metadata: getStringTimesheetMetadata(entry),
        billable: entry.billable,
        beginIso: entry.begin,
        endIso: entry.end,
        duration,
        isRunning,
      };
    });

    const sorted = [...mapped].sort((a, b) => {
      const diff =
        parseKimaiDate(a.beginIso).getTime() - parseKimaiDate(b.beginIso).getTime();
      return sortAsc ? diff : -diff;
    });

    let total = 0;
    for (const e of mapped) {
      total += e.duration ?? 0;
    }

    return { entries: sorted, totalDuration: total };
  }, [timesheetsQ.data, projects, activities, customers, sortAsc, nowMs]);

  const visibleEntries = expanded
    ? entries
    : entries.slice(0, DEFAULT_VISIBLE);
  const hasMore = entries.length > DEFAULT_VISIBLE;

  return {
    day,
    today,
    isToday,
    selectDay,
    entries: visibleEntries,
    allEntries: entries,
    totalCount: entries.length,
    totalDuration,
    hasMore,
    expanded,
    setExpanded,
    sortAsc,
    setSortAsc,
    isLoading: timesheetsQ.isLoading,
    isError: timesheetsQ.isError,
    refetch: timesheetsQ.refetch,
  };
}
