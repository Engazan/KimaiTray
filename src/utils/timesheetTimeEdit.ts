import type { KimaiTimesheetUpdate } from "../api/kimaiTypes";
import type { TodayEntry } from "../types";
import {
  parseKimaiDate,
  toDateTimeLocalInput,
  toKimaiLocal,
} from "./time";

export type TimesheetTimeEditError = "invalid" | "endBeforeBegin";

export type TimesheetTimeEditResult =
  | { ok: true; payload: KimaiTimesheetUpdate }
  | { ok: false; error: TimesheetTimeEditError };

export function initialTimesheetTimeDraft(entry: TodayEntry): {
  begin: string;
  end: string;
} {
  return {
    begin: toDateTimeLocalInput(entry.beginIso),
    end: entry.endIso ? toDateTimeLocalInput(entry.endIso) : "",
  };
}

// The date pickers show minutes. Keep the original seconds until a picker changes.
export function effectiveTime(value: string, original: string | null): Date {
  return original && value === toDateTimeLocalInput(original)
    ? parseKimaiDate(original)
    : new Date(value);
}

export function formatDurationInput(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const rest = seconds % 60;
  return `${hours}:${pad(minutes)}${rest ? ":" + pad(rest) : ""}`;
}

export function endFromDuration(begin: Date, input: string): string | null {
  const value = input.trim();
  const clock = /^(\d+):([0-5]\d)(?::([0-5]\d))?$/.exec(value);
  const hours = /^(\d+(?:[.,]\d+)?)\s*h$/i.exec(value);
  const seconds = hours
    ? Math.round(Number(hours[1].replace(",", ".")) * 3600)
    : clock
      ? Number(clock[1]) * 3600 + Number(clock[2]) * 60 + Number(clock[3] ?? 0)
      : /^\d+$/.test(value) ? Number(value) * 60 : NaN;
  const end = new Date(begin.getTime() + seconds * 1000);
  if (!Number.isFinite(end.getTime()) || end.getFullYear() > 9999) return null;
  return toKimaiLocal(end);
}

export function buildTimesheetTimeUpdate(
  entry: TodayEntry,
  beginValue: string,
  endValue: string,
): TimesheetTimeEditResult {
  if (!entry.endIso) return { ok: false, error: "invalid" };

  const initial = initialTimesheetTimeDraft(entry);
  const beginChanged = beginValue !== initial.begin;
  const endChanged = endValue !== initial.end;
  const editedBegin = effectiveTime(beginValue, entry.beginIso);
  const editedEnd = effectiveTime(endValue, entry.endIso);

  if (
    !Number.isFinite(editedBegin.getTime()) ||
    !Number.isFinite(editedEnd.getTime())
  ) {
    return { ok: false, error: "invalid" };
  }

  if (editedEnd.getTime() < editedBegin.getTime()) {
    return { ok: false, error: "endBeforeBegin" };
  }

  return {
    ok: true,
    payload: {
      ...(beginChanged ? { begin: toKimaiLocal(editedBegin) } : {}),
      ...(endChanged ? { end: toKimaiLocal(editedEnd) } : {}),
    },
  };
}
