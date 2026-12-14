// @vitest-environment jsdom

import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { KimaiApiError } from "../api/kimaiClient";
import i18n, { initPromise } from "../shared/i18n";
import type { TodayEntry } from "../types";

vi.mock("./DateTimePicker", () => ({
  default: ({ id, value, onChange, disabled }: any) => (
    <input id={id} value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)} />
  ),
}));

import TimesheetEditDialog from "./TimesheetEditDialog";

beforeAll(async () => {
  await initPromise;
  await i18n.changeLanguage("en");
});
afterEach(cleanup);

const entry: TodayEntry = {
  id: 42,
  projectId: 1,
  activityId: 2,
  project: "Forest",
  projectColor: "",
  activityColor: "",
  customerColor: "",
  customer: "Customer",
  activity: "Work",
  description: "",
  tags: [],
  billable: true,
  beginIso: "2026-07-22T09:00:00",
  endIso: "2026-07-22T10:00:00",
  duration: 3_600,
  isRunning: false,
};

function setup(onSave: any = vi.fn().mockResolvedValue(undefined), current = entry) {
  const onClose = vi.fn();
  const result = render(
    <I18nextProvider i18n={i18n}>
      <TimesheetEditDialog entry={current} onSave={onSave} onClose={onClose} />
    </I18nextProvider>,
  );
  return { ...result, onClose, onSave };
}

describe("TimesheetEditDialog extra behavior", () => {
  it("moves only the end across midnight and preserves start seconds", async () => {
    const user = userEvent.setup();
    const { onSave } = setup(undefined, {
      ...entry, beginIso: "2026-07-22T23:30:25", endIso: "2026-07-22T23:45:30",
    });
    const duration = screen.getByLabelText("Duration") as HTMLInputElement;
    expect(duration.value).toBe("0:15:05");
    await user.click(duration);
    await user.keyboard("1:30");
    expect((screen.getByLabelText("End time") as HTMLInputElement).value).toBe("2026-07-23T01:00:25");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith(42, { end: "2026-07-23T01:00:25" });
  });

  it("accepts minutes and recalculates duration after manual time changes", () => {
    setup();
    const duration = screen.getByLabelText("Duration") as HTMLInputElement;
    fireEvent.change(duration, { target: { value: "90" } });
    fireEvent.blur(duration);
    expect(duration.value).toBe("1:30");
    fireEvent.change(screen.getByLabelText("Start time"), { target: { value: "2026-07-22T08:30" } });
    expect(duration.value).toBe("2:00");
    fireEvent.change(screen.getByLabelText("End time"), { target: { value: "2026-07-22T09:00" } });
    expect(duration.value).toBe("0:30");
  });

  it("blocks malformed durations and ignores an unchanged duration", () => {
    setup();
    const duration = screen.getByLabelText("Duration");
    const save = screen.getByRole("button", { name: "Save" }) as HTMLButtonElement;
    fireEvent.change(duration, { target: { value: "60" } });
    expect(save.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Draft" } });
    for (const value of ["", "-10", "1:60", "1:02:60", "1:"]) {
      fireEvent.change(duration, { target: { value } });
      expect(duration.getAttribute("aria-invalid")).toBe("true");
      expect(save.disabled).toBe(true);
    }
    fireEvent.change(duration, { target: { value: "25:00" } });
    expect(save.disabled).toBe(false);
  });

  it("reports invalid date text and clears the error on change", async () => {
    const user = userEvent.setup();
    const { onSave } = setup();
    fireEvent.change(screen.getByLabelText("Start time"), { target: { value: "invalid" } });
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByRole("alert").textContent).toMatch(/Invalid time/i);
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Start time"), { target: { value: "2026-07-22T08:00" } });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it.each([
    [new KimaiApiError(401, "Unauthorized", null, "unauthorized"), /authentication|unauthorized/i],
    [new Error("network down"), /network down/i],
    ["unknown", /Could not update/i],
  ])("maps save failure %s", async (failure, message) => {
    const user = userEvent.setup();
    setup(vi.fn().mockRejectedValue(failure));
    fireEvent.change(screen.getByLabelText("End time"), { target: { value: "2026-07-22T11:00" } });
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(message)).toBeTruthy();
  });

  it("does not close on Escape while saving and ignores a duplicate save", async () => {
    let resolveSave!: () => void;
    const onSave = vi.fn(() => new Promise<void>((resolve) => { resolveSave = resolve; }));
    const { onClose } = setup(onSave);
    fireEvent.change(screen.getByLabelText("End time"), { target: { value: "2026-07-22T11:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("button", { name: "Saving…" });
    expect((screen.getByLabelText("Description") as HTMLTextAreaElement).disabled).toBe(true);
    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Saving…" }));
    expect(onClose).not.toHaveBeenCalled();
    expect(onSave).toHaveBeenCalledOnce();
    resolveSave();
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });

  it("closes on Escape, traps Tab in both directions and restores focus", async () => {
    const outside = document.createElement("button");
    document.body.appendChild(outside);
    outside.focus();
    const { onClose, unmount } = setup();
    const focusable = Array.from(screen.getByRole("dialog").querySelectorAll<HTMLElement>(
      "button:not(:disabled), input:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex='-1'])",
    ));
    focusable[focusable.length - 1].focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(focusable[0]);
    focusable[0].focus();
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(focusable[focusable.length - 1]);
    const prevented = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    prevented.preventDefault();
    document.dispatchEvent(prevented);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(document, { key: "x" });
    screen.getByRole("dialog").querySelectorAll("button, input, textarea").forEach((control) => control.setAttribute("disabled", ""));
    fireEvent.keyDown(document, { key: "Tab" });
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledOnce();
    unmount();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(document.activeElement).toBe(outside);
    outside.remove();
  });

  it("resets draft and errors when the entry changes", async () => {
    const user = userEvent.setup();
    const { rerender } = setup(vi.fn().mockRejectedValue(new Error("failure")));
    fireEvent.change(screen.getByLabelText("End time"), { target: { value: "2026-07-22T11:00" } });
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("failure")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Draft" } });
    rerender(
      <I18nextProvider i18n={i18n}>
        <TimesheetEditDialog entry={{ ...entry, id: 43, description: "Next entry", beginIso: "2026-07-23T08:00:00", endIso: "2026-07-23T09:00:00" }} onSave={vi.fn()} onClose={vi.fn()} />
      </I18nextProvider>,
    );
    expect((screen.getByLabelText("Start time") as HTMLInputElement).value).toContain("2026-07-23T08:00");
    expect(screen.queryByRole("alert")).toBeNull();
    expect((screen.getByLabelText("Duration") as HTMLInputElement).value).toBe("1:00");
    expect((screen.getByLabelText("Description") as HTMLTextAreaElement).value).toBe("Next entry");
  });
});
