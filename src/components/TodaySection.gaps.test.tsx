// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { TodayEntry } from "../types";
import TodaySection from "./TodaySection";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, values?: Record<string, unknown>) =>
      values ? `${key}:${JSON.stringify(values)}` : key,
    i18n: { resolvedLanguage: "en" },
  }),
}));
vi.mock("./contextMenu", () => ({ showContextMenu: vi.fn(), separator: () => ({ kind: "separator" }) }));

afterEach(() => cleanup());

function entry(id: number, begin: string, end: string): TodayEntry {
  return {
    id, projectId: 1, activityId: 1, project: `Project ${id}`, projectColor: "", activityColor: "",
    customerColor: "", customer: "", activity: "A", description: "", tags: [], billable: false,
    beginIso: `2026-09-23T${begin}:00`, endIso: `2026-09-23T${end}:00`, duration: 3600, isRunning: false,
  };
}

const later = entry(2, "11:00", "12:00");
const earlier = entry(1, "09:00", "10:00");

function renderSection(props: Partial<Parameters<typeof TodaySection>[0]>) {
  return render(
    <TodaySection
      entries={[later, earlier]}
      totalCount={2}
      totalDuration={7200}
      hasMore={false}
      expanded={false}
      onToggleExpand={vi.fn()}
      sortAsc={false}
      onToggleSort={vi.fn()}
      isLoading={false}
      isError={false}
      onRetry={vi.fn()}
      {...props}
    />,
  );
}

describe("TodaySection gaps and timeline", () => {
  it("renders a fill-gap row between entries in newest-first order", () => {
    const onFillGap = vi.fn();
    renderSection({ onFillGap, timelineEntries: [later, earlier] });

    const gap = screen.getByRole("button", { name: /today.untracked/ });
    const rows = screen.getAllByText(/Project \d|today.untracked/).map((node) => node.textContent);
    expect(rows[0]).toBe("Project 2");
    expect(rows[1]).toContain("today.untracked");
    expect(rows[2]).toBe("Project 1");

    fireEvent.click(gap);
    expect(onFillGap).toHaveBeenCalledWith("2026-09-23T10:00:00");
    expect(screen.getByRole("img", { name: "today.timeline" })).toBeTruthy();
  });

  it("places the gap before the later entry in oldest-first order", () => {
    renderSection({ entries: [earlier, later], sortAsc: true, onFillGap: vi.fn() });

    const rows = screen.getAllByText(/Project \d|today.untracked/).map((node) => node.textContent);
    expect(rows[1]).toContain("today.untracked");
  });

  it("hides gaps when filling is unavailable", () => {
    renderSection({});

    expect(screen.queryByRole("button", { name: /today.untracked/ })).toBeNull();
    expect(screen.queryByRole("img", { name: "today.timeline" })).toBeNull();
  });

  it("can edit a prior day's entries and return to today without showing today's goal or gaps", () => {
    const onSelectDay = vi.fn();
    const onEditEntry = vi.fn();
    renderSection({
      day: "2026-09-23",
      today: "2026-09-24",
      onSelectDay,
      onEditEntry,
      onFillGap: vi.fn(),
      dailyGoal: { requiredMinutes: 60, fullMinutes: 120, isTimerRunning: false },
    });

    fireEvent.click(screen.getByRole("button", { name: "today.previousDay" }));
    expect(onSelectDay).toHaveBeenLastCalledWith("2026-09-22");
    fireEvent.click(screen.getByRole("button", { name: "today.nextDay" }));
    expect(onSelectDay).toHaveBeenLastCalledWith("2026-09-24");
    fireEvent.click(screen.getByRole("button", { name: "today.title" }));
    expect(onSelectDay).toHaveBeenLastCalledWith("2026-09-24");

    fireEvent.click(screen.getAllByRole("button", { name: /today.editEntryLabel/ })[1]);
    expect(onEditEntry).toHaveBeenCalledWith(earlier);
    expect(screen.queryByText("today.dailyGoal")).toBeNull();
    expect(screen.queryByRole("button", { name: /today.untracked/ })).toBeNull();

    fireEvent.click(screen.getByTitle("today.selectDay"));
    const calendar = screen.getByRole("dialog");
    expect((screen.getByRole("button", { name: "25" }) as HTMLButtonElement).disabled).toBe(true);
    expect(calendar.querySelector("input")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "20" }));
    expect(onSelectDay).toHaveBeenLastCalledWith("2026-09-20");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows a retry or empty state for the selected day", () => {
    const props = { day: "2026-09-23", today: "2026-09-24", onSelectDay: vi.fn(), entries: [] };
    const { unmount } = renderSection({ ...props, isError: true });
    expect(screen.getByText("today.dayLoadError")).toBeTruthy();
    unmount();
    renderSection(props);
    expect(screen.getByText("today.dayEmpty")).toBeTruthy();
  });
});
