// @vitest-environment jsdom

import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { KimaiClient } from "../api/kimaiClient";
import { acquireTimerOperation } from "../hooks/timerOperationLock";
import {
  SLEEP_STOP_MAX_ATTEMPTS,
  SLEEP_STOP_RETRY_DELAY_MS,
  SYSTEM_RESUMED_EVENT,
  stopTimersAtSleep,
  useSleepTimerStop,
} from "./useSleepTimerStop";

const mocks = vi.hoisted(() => ({
  listen: vi.fn(),
  unlisten: vi.fn(),
  getActive: vi.fn(),
  stopAtBoundary: vi.fn(),
  invalidate: vi.fn(),
  notify: vi.fn(),
  queryClient: {},
}));

vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({ listen: mocks.listen }),
}));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => mocks.queryClient }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("@tauri-apps/plugin-notification", () => ({ sendNotification: mocks.notify }));
vi.mock("../api/timesheetApi", () => ({ getActiveTimesheets: mocks.getActive }));
vi.mock("../services/timerService", () => ({ stopTimerAtIdleBoundary: mocks.stopAtBoundary }));
vi.mock("../hooks/invalidateTimesheets", () => ({ invalidateTimesheets: mocks.invalidate }));
vi.mock("../utils/logger", () => ({ logger: { warn: vi.fn() } }));

const client = { cacheScope: "conn" } as KimaiClient;
const SLEPT_AT = Date.parse("2026-12-11T10:00:00Z");
const WOKE_AT = Date.parse("2026-12-11T12:00:00Z");

function entry(id: number, begin: string) {
  return { id, begin, end: null };
}

let emit: (payload: unknown) => void;

beforeEach(() => {
  vi.useFakeTimers();
  mocks.listen.mockImplementation((name: string, handler: (event: { payload: unknown }) => void) => {
    expect(name).toBe(SYSTEM_RESUMED_EVENT);
    emit = (payload) => handler({ payload });
    return Promise.resolve(mocks.unlisten);
  });
  mocks.stopAtBoundary.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

async function flush() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
}

describe("stopTimersAtSleep", () => {
  it("ends timers that ran during the sleep at the sleep time", async () => {
    mocks.getActive.mockResolvedValue([
      entry(1, "2026-12-11T09:00:00+0000"),
      entry(2, "2026-12-11T11:30:00+0000"),
    ]);
    const sleptAt = new Date(SLEPT_AT);
    await expect(stopTimersAtSleep(client, sleptAt)).resolves.toBe(1);
    expect(mocks.stopAtBoundary).toHaveBeenCalledOnce();
    expect(mocks.stopAtBoundary).toHaveBeenCalledWith(client, 1, sleptAt, true);
  });
});

describe("useSleepTimerStop", () => {
  it("stops timers after a wake and notifies the user", async () => {
    mocks.getActive.mockResolvedValue([entry(1, "2026-12-11T09:00:00+0000")]);
    const { unmount } = renderHook(() => useSleepTimerStop({ client, enabled: true }));
    emit({ sleptAt: SLEPT_AT, wokeAt: WOKE_AT });
    await flush();
    expect(mocks.stopAtBoundary).toHaveBeenCalledWith(client, 1, new Date(SLEPT_AT), true);
    expect(mocks.invalidate).toHaveBeenCalledWith(mocks.queryClient);
    expect(mocks.notify).toHaveBeenCalledOnce();
    unmount();
    await flush();
    expect(mocks.unlisten).toHaveBeenCalledOnce();
  });

  it("does nothing when the setting is off or the payload is invalid", async () => {
    const { rerender } = renderHook((props) => useSleepTimerStop(props), {
      initialProps: { client, enabled: false },
    });
    emit({ sleptAt: SLEPT_AT, wokeAt: WOKE_AT });
    rerender({ client, enabled: true });
    emit({ sleptAt: "x", wokeAt: WOKE_AT });
    emit({ sleptAt: WOKE_AT, wokeAt: SLEPT_AT });
    await flush();
    expect(mocks.getActive).not.toHaveBeenCalled();
  });

  it("does not notify when no timer was running", async () => {
    mocks.getActive.mockResolvedValue([]);
    renderHook(() => useSleepTimerStop({ client, enabled: true }));
    emit({ sleptAt: SLEPT_AT, wokeAt: WOKE_AT });
    await flush();
    expect(mocks.notify).not.toHaveBeenCalled();
    expect(mocks.invalidate).not.toHaveBeenCalled();
  });

  it("retries while the network is down and stops after the attempt limit", async () => {
    mocks.getActive.mockRejectedValue(new Error("offline"));
    renderHook(() => useSleepTimerStop({ client, enabled: true }));
    emit({ sleptAt: SLEPT_AT, wokeAt: WOKE_AT });
    await flush();
    expect(mocks.getActive).toHaveBeenCalledTimes(1);

    mocks.getActive.mockResolvedValueOnce([entry(1, "2026-12-11T09:00:00+0000")]);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(SLEEP_STOP_RETRY_DELAY_MS);
    });
    expect(mocks.stopAtBoundary).toHaveBeenCalledOnce();

    mocks.getActive.mockClear();
    emit({ sleptAt: SLEPT_AT, wokeAt: WOKE_AT });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(SLEEP_STOP_RETRY_DELAY_MS * (SLEEP_STOP_MAX_ATTEMPTS + 5));
    });
    expect(mocks.getActive).toHaveBeenCalledTimes(SLEEP_STOP_MAX_ATTEMPTS);
  });

  it("waits for another timer operation to finish", async () => {
    mocks.getActive.mockResolvedValue([entry(1, "2026-12-11T09:00:00+0000")]);
    const release = acquireTimerOperation(mocks.queryClient, client.cacheScope)!;
    renderHook(() => useSleepTimerStop({ client, enabled: true }));
    emit({ sleptAt: SLEPT_AT, wokeAt: WOKE_AT });
    await flush();
    expect(mocks.getActive).not.toHaveBeenCalled();

    release();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(SLEEP_STOP_RETRY_DELAY_MS);
    });
    expect(mocks.stopAtBoundary).toHaveBeenCalledOnce();
  });
});

describe("sleep stop retries", () => {
  const wake = () => emit({ sleptAt: SLEPT_AT, wokeAt: WOKE_AT });

  it("drops a pending stop when the setting is disabled", async () => {
    mocks.getActive.mockRejectedValueOnce(new Error("offline"));
    const { rerender } = renderHook(({ enabled }) => useSleepTimerStop({ client, enabled }), {
      initialProps: { enabled: true },
    });
    wake();
    await flush();
    rerender({ enabled: false });
    await act(async () => { await vi.advanceTimersByTimeAsync(SLEEP_STOP_RETRY_DELAY_MS); });
    expect(mocks.getActive).toHaveBeenCalledTimes(1);
  });

  it("uses the earliest sleep time after a second wake and handles a notification failure", async () => {
    mocks.getActive.mockRejectedValueOnce("offline").mockResolvedValueOnce([entry(1, "2026-12-11T09:00:00+0000")]);
    mocks.notify.mockImplementationOnce(() => { throw new Error("unavailable"); });
    renderHook(() => useSleepTimerStop({ client, enabled: true }));
    wake();
    await flush();
    emit({ sleptAt: WOKE_AT, wokeAt: WOKE_AT + 1000 });
    await flush();
    expect(mocks.stopAtBoundary).toHaveBeenCalledWith(client, 1, new Date(SLEPT_AT), true);
    expect(mocks.notify).toHaveBeenCalledOnce();
  });

  it("cancels the retry and ignores queued events after unmount", async () => {
    mocks.getActive.mockRejectedValueOnce(new Error("offline"));
    const { unmount } = renderHook(() => useSleepTimerStop({ client, enabled: true }));
    emit(null);
    wake();
    await flush();
    unmount();
    wake();
    await act(async () => { await vi.advanceTimersByTimeAsync(SLEEP_STOP_RETRY_DELAY_MS); });
    expect(mocks.getActive).toHaveBeenCalledTimes(1);
  });

  it("does not schedule a retry when a request fails after unmount", async () => {
    mocks.getActive.mockRejectedValueOnce(new Error("offline"));
    const { unmount } = renderHook(() => useSleepTimerStop({ client, enabled: true }));
    wake();
    unmount();
    await flush();
    expect(vi.getTimerCount()).toBe(0);
  });
});
