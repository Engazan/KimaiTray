import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { KimaiClient } from "../api/kimaiClient";
import { getActiveTimesheets } from "../api/timesheetApi";
import { acquireTimerOperation } from "../hooks/timerOperationLock";
import { invalidateTimesheets } from "../hooks/invalidateTimesheets";
import { stopTimerAtIdleBoundary } from "../services/timerService";
import { parseKimaiDate } from "../utils/time";
import { logger } from "../utils/logger";

/** Emitted by the native side after the system wakes from sleep or hibernation. */
export const SYSTEM_RESUMED_EVENT = "kimai://system-resumed";

/** The network is often not ready right after a wake, so retry for ~2 minutes. */
export const SLEEP_STOP_RETRY_DELAY_MS = 5_000;
export const SLEEP_STOP_MAX_ATTEMPTS = 24;

interface SystemResumedPayload {
  sleptAt: number;
  wokeAt: number;
}

function isSystemResumedPayload(value: unknown): value is SystemResumedPayload {
  if (typeof value !== "object" || value === null) return false;
  const { sleptAt, wokeAt } = value as Record<string, unknown>;
  return (
    typeof sleptAt === "number" && Number.isFinite(sleptAt) && sleptAt > 0 &&
    typeof wokeAt === "number" && Number.isFinite(wokeAt) && wokeAt >= sleptAt
  );
}

/**
 * Ends every timer that was running when the system went to sleep at the
 * moment it went to sleep. Reads the active timers from the server, so timers
 * that something else already stopped stay unchanged. Returns how many timers
 * it stopped.
 */
export async function stopTimersAtSleep(client: KimaiClient, sleptAt: Date): Promise<number> {
  const active = await getActiveTimesheets(client);
  let stopped = 0;
  for (const entry of active) {
    // A timer that started after the sleep began was not running during it.
    if (parseKimaiDate(entry.begin).getTime() >= sleptAt.getTime()) continue;
    await stopTimerAtIdleBoundary(client, entry.id, sleptAt, true);
    stopped++;
  }
  return stopped;
}

interface Options {
  client: KimaiClient | null;
  enabled: boolean;
}

/** Stops running timers at the sleep time after the system wakes. */
export function useSleepTimerStop({ client, enabled }: Options) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const latest = useRef({ client, enabled, t });
  latest.current = { client, enabled, t };

  useEffect(() => {
    let disposed = false;
    let retryId: ReturnType<typeof setTimeout> | undefined;
    // The earliest sleep start that still waits for a successful stop.
    let pendingSleptAt: number | null = null;

    const attempt = async (count: number) => {
      retryId = undefined;
      const { client: current, enabled: active } = latest.current;
      if (disposed || pendingSleptAt === null) return;
      if (!active || !current) {
        pendingSleptAt = null;
        return;
      }
      const sleptAt = new Date(pendingSleptAt);
      const release = acquireTimerOperation(qc, current.cacheScope);
      if (release) {
        try {
          const stopped = await stopTimersAtSleep(current, sleptAt);
          pendingSleptAt = null;
          if (stopped > 0) {
            invalidateTimesheets(qc);
            const time = sleptAt.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
            void import("@tauri-apps/plugin-notification")
              .then(({ sendNotification }) => sendNotification({
                title: "KimaiTray",
                body: latest.current.t("notifications.stoppedAfterSleep", { time }),
              }))
              .catch(() => { });
          }
          return;
        } catch (error) {
          logger.warn(
            `Could not stop timers after the system woke: ${error instanceof Error ? error.message : String(error)}`,
          );
          // Some timers may already be stopped.
          invalidateTimesheets(qc);
        } finally {
          release();
        }
      }
      if (disposed) return;
      if (count >= SLEEP_STOP_MAX_ATTEMPTS) {
        pendingSleptAt = null;
        return;
      }
      retryId = setTimeout(() => void attempt(count + 1), SLEEP_STOP_RETRY_DELAY_MS);
    };

    const listener = getCurrentWindow().listen<unknown>(SYSTEM_RESUMED_EVENT, ({ payload }) => {
      if (!isSystemResumedPayload(payload) || !latest.current.enabled) return;
      pendingSleptAt = pendingSleptAt === null
        ? payload.sleptAt
        : Math.min(pendingSleptAt, payload.sleptAt);
      if (retryId !== undefined) clearTimeout(retryId);
      void attempt(1);
    });

    return () => {
      disposed = true;
      if (retryId !== undefined) clearTimeout(retryId);
      void listener.then((unlisten) => unlisten());
    };
  }, [qc]);
}
