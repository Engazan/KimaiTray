// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import TrayPopup from "./TrayPopup";
import { acquireTimerOperation } from "../hooks/timerOperationLock";

const mocks = vi.hoisted(() => ({
  syncJobs: [] as import("../integrations/issues/issueTimeSyncQueue").TimeSyncJob[],
  kimai: {} as any,
  active: {} as any,
  activeLimit: 1,
  pause: {} as any,
  recent: {} as any,
  today: {} as any,
  hidden: {} as any,
  favorite: {} as any,
  idle: {} as any,
  updater: {} as any,
  startTask: vi.fn(),
  startSuccess: null as null | ((entry: any, payload: any) => void),
  startError: null as null | ((error: any, payload: any) => void),
  editTimer: vi.fn(),
  editTimesheet: vi.fn(),
  deleteEntry: vi.fn(),
  events: new Map<string, (event?: any) => void>(),
  deepLinkHandler: null as null | ((url: string) => void),
  deepRequest: {} as any,
  resolveConnection: null as string | null,
  windowHide: vi.fn(),
  windowListen: vi.fn(),
  settingsShow: vi.fn(),
  settingsFocus: vi.fn(),
  settingsGet: vi.fn(),
  queryClient: {},
  invalidate: vi.fn(),
  tray: {
    open: vi.fn(), register: vi.fn(), always: vi.fn(), icon: vi.fn(), title: vi.fn(), tooltip: vi.fn(),
    tickerStart: vi.fn(), tickerStop: vi.fn(), menu: vi.fn(),
  },
  reminder: { show: vi.fn(), update: vi.fn(), hide: vi.fn() },
  timesheet: { create: vi.fn(), meta: vi.fn(), get: vi.fn(), update: vi.fn(), stop: vi.fn() },
  changelog: { claim: vi.fn(), remember: vi.fn(), show: vi.fn() },
  getVersion: vi.fn(),
  loggerError: vi.fn(),
  invoke: vi.fn(),
  platform: vi.fn(),
  issueProvider: {} as any,
  activeProps: null as any,
  formIssue: null as any,
  resizeCallback: null as null | (() => void),
  linked: { readSelection: vi.fn(), readMap: vi.fn(), storeTask: vi.fn(), storeTimer: vi.fn() },
  notification: vi.fn(),
}));

vi.mock("../integrations/issues/issueTimeSyncStore", () => ({
  issueTimeSyncRepository: {
    read: async () => structuredClone(mocks.syncJobs),
    write: async (_connectionId: string, jobs: typeof mocks.syncJobs) => { mocks.syncJobs = structuredClone(jobs); },
  },
}));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }) }));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => mocks.queryClient }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.invoke }));
vi.mock("../platform", () => ({ currentPlatform: mocks.platform }));
vi.mock("@tauri-apps/api/app", () => ({ getVersion: mocks.getVersion }));
vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({
    listen: (name: string, cb: (event?: any) => void) => {
      mocks.events.set(name, cb);
      mocks.windowListen(name);
      return Promise.resolve(vi.fn());
    },
    hide: mocks.windowHide,
  }),
  Window: { getByLabel: mocks.settingsGet },
}));
vi.mock("@tauri-apps/plugin-notification", () => ({ sendNotification: mocks.notification }));

vi.mock("../hooks/useKimaiClient", () => ({ useKimaiClient: () => mocks.kimai }));
vi.mock("../hooks/useActiveTimer", () => ({
  useActiveTimer: () => ({ timers: mocks.active.timer ? [mocks.active.timer] : [], ...mocks.active }),
}));
vi.mock("../hooks/useActiveEntriesLimit", () => ({ useActiveEntriesLimit: () => mocks.activeLimit }));
vi.mock("../hooks/usePauseTimer", () => ({ usePauseTimer: () => mocks.pause }));
vi.mock("../hooks/useRecentTasks", () => ({ useRecentTasks: () => mocks.recent }));
vi.mock("../hooks/useTodayTimesheets", () => ({ useTodayTimesheets: () => mocks.today }));
vi.mock("../hooks/useStartTask", () => ({
  useStartTask: (_client: any, success: any, error: any) => {
    mocks.startSuccess = success;
    mocks.startError = error;
    return { startTask: mocks.startTask, startingKey: null, switchError: mocks.kimai.switchError ?? null, dismissError: mocks.kimai.dismissSwitchError, isStarting: mocks.kimai.isStarting ?? false, pendingPreview: mocks.kimai.pendingPreview ?? null, handoffTimerId: mocks.kimai.handoffTimerId ?? null };
  },
}));
vi.mock("../hooks/useEditTimer", () => ({ useEditTimer: () => ({ editTimer: mocks.editTimer, isSaving: false, saveError: null }) }));
vi.mock("../hooks/useEditTimesheet", () => ({ useEditTimesheet: () => ({ editTimesheet: mocks.editTimesheet }) }));
vi.mock("../hooks/useHiddenTasks", () => ({ useHiddenTasks: () => mocks.hidden }));
vi.mock("../hooks/useFavorites", () => ({ useFavorites: () => mocks.favorite }));
vi.mock("../hooks/useKimaiTags", () => ({ useKimaiTags: () => ["tag"] }));
vi.mock("../hooks/useDeleteTimesheet", () => ({ useDeleteTimesheet: () => ({ deleteEntry: mocks.deleteEntry, deletingId: null, deleteError: mocks.kimai.deleteError ?? null, dismissError: mocks.kimai.dismissDeleteError }) }));
vi.mock("../hooks/useIdleDetection", () => ({ useIdleDetection: () => mocks.idle }));
vi.mock("../hooks/useNoTimerReminder", () => ({ useNoTimerReminder: vi.fn() }));
vi.mock("../hooks/useAppearance", () => ({ useAppearance: vi.fn() }));
vi.mock("../hooks/useLanguageSync", () => ({ useLanguageSync: vi.fn() }));
vi.mock("../hooks/useUpdater", () => ({ useUpdater: () => mocks.updater }));
vi.mock("../hooks/invalidateTimesheets", () => ({ invalidateTimesheets: (...args: any[]) => mocks.invalidate(...args) }));

vi.mock("../api/trayApi", () => ({
  openKimaiInBrowser: mocks.tray.open,
  registerShortcuts: mocks.tray.register,
  setAlwaysOnTop: mocks.tray.always,
  setTrayIcon: mocks.tray.icon,
  setTrayTitle: mocks.tray.title,
  setTrayTooltip: mocks.tray.tooltip,
  startTrayTicker: mocks.tray.tickerStart,
  stopTrayTicker: mocks.tray.tickerStop,
  updateTrayMenu: mocks.tray.menu,
}));
vi.mock("../api/timesheetApi", () => ({ startTimesheet: mocks.timesheet.create, updateTimesheetMeta: mocks.timesheet.meta, getTimesheet: mocks.timesheet.get, updateTimesheet: mocks.timesheet.update, stopTimesheet: mocks.timesheet.stop }));
vi.mock("../api/reminderWindow", () => ({
  hideFullscreenReminder: mocks.reminder.hide,
  showFullscreenReminder: mocks.reminder.show,
  updateFullscreenReminder: mocks.reminder.update,
  IDLE_REMINDER_ACTION_EVENT: "idle-action",
}));
vi.mock("../api/changelog", () => ({ claimInstalledChangelog: mocks.changelog.claim, rememberPendingChangelog: mocks.changelog.remember }));
vi.mock("../api/changelogWindow", () => ({ showChangelogWindow: mocks.changelog.show }));
vi.mock("../api/deepLink", () => ({ subscribeToDeepLinks: (cb: (url: string) => void) => { mocks.deepLinkHandler = cb; return vi.fn(); } }));
vi.mock("../api/deepLinkPayload", () => ({
  parseKimaiTrayDeepLink: (url: string) => {
    if (url === "bad") throw new Error("invalid deep link");
    if (url === "bad-string") throw "invalid string";
    return mocks.deepRequest;
  },
  resolveDeepLinkConnectionId: () => mocks.resolveConnection,
}));
vi.mock("../integrations/issues/issueProvider", () => ({ createIssueProvider: () => mocks.issueProvider }));
vi.mock("../integrations/issues/linkedIssueStore", () => ({
  readLinkedIssueSelectionForTimer: mocks.linked.readSelection,
  readLinkedIssueMap: mocks.linked.readMap,
  storeLinkedIssueForTask: mocks.linked.storeTask,
  storeLinkedIssueForTimer: mocks.linked.storeTimer,
  taskKeyOf: (p: number, a: number) => `${p}-${a}`,
}));
vi.mock("../plugins/customInputs", () => ({
  DESCRIPTION_INPUT_TARGET: "description",
  CREATIVE_ISSUE_LINK_INPUT_ID: "plugin:creative-issue-link:issue-link",
  getEnabledPluginCustomInputs: (flags: any) => flags.inputs ?? [],
  pickPluginMetadata: (metadata: any) => metadata,
}));
vi.mock("../utils/logger", () => ({ logger: { error: mocks.loggerError } }));
vi.mock("../utils/timesheetDuration", () => ({ getRecordedDurationSeconds: (entry: any) => entry.duration }));
vi.mock("../utils/time", () => ({ toKimaiLocal: () => "2026-01-01T10:00:00" }));
vi.mock("../settings/Controls", () => ({ formatAcceleratorForDisplay: (value: string) => `display:${value}` }));

vi.mock("../components/HeaderStatus", () => ({ default: ({ onSwitchConnection, onOpenKimai }: any) => <div data-testid="header"><button onClick={() => onSwitchConnection("other")}>switch</button><button onClick={onOpenKimai}>open-kimai</button></div> }));
vi.mock("../components/ActiveTimerCard", () => ({ default: (props: any) => { mocks.activeProps = props; return <div data-testid="active"><button onClick={props.onStop}>active-stop</button><button onClick={props.onPause}>active-pause</button><button onClick={props.onEdit}>active-edit</button><button onClick={props.onEditDescriptionRequestHandled}>note-handled</button></div>; } }));
vi.mock("../components/PausedTimerCard", () => ({ default: ({ paused, onResume, onStop, onDismissError }: any) => <div><button onClick={onResume}>resume-{paused.id}</button><button onClick={onStop}>discard-{paused.id}</button><button onClick={onDismissError}>pause-dismiss</button></div> }));
vi.mock("../components/EmptyTimerState", () => ({ default: ({ variant = "empty" }: any) => <div>empty-{variant}</div> }));
vi.mock("../components/RecentTasksList", () => ({ default: ({ tasks, onStart, onHide, onDelete, onToggleFavorite, onShowAll }: any) => <div data-testid="recent">{tasks[0] && <><button onClick={() => onStart(tasks[0])}>recent-start</button><button onClick={() => onHide(tasks[0])}>recent-hide</button><button onClick={() => onDelete(tasks[0])}>recent-delete</button><button onClick={() => onToggleFavorite(tasks[0])}>recent-favorite</button></>}<button onClick={onShowAll}>show-all</button></div> }));
vi.mock("../components/FavoriteTasksList", () => ({ default: ({ tasks, onStart, onRemove }: any) => <div data-testid="favorites">{tasks[0] && <><button onClick={() => onStart(tasks[0])}>favorite-start</button><button onClick={() => onRemove(tasks[0])}>favorite-remove</button></>}</div> }));
vi.mock("../components/PopupFooterActions", () => ({ default: ({ onNewTask, onSettings }: any) => <footer><button onClick={onNewTask}>new-task</button><button onClick={onSettings}>settings</button></footer> }));
vi.mock("../components/TrayFeedback", () => ({
  ErrorBanner: ({ message, onDismiss }: any) => <div data-testid="error">{message}<button onClick={onDismiss}>error-dismiss</button></div>,
  UpdateBanner: ({ onInstall }: any) => <button onClick={onInstall}>install-update</button>,
}));
vi.mock("../components/TrayLayoutControls", () => ({
  CollapsibleTraySection: ({ title, onToggle, children }: any) => <section><button onClick={onToggle}>{title}</button>{children}</section>,
  FocusTabs: ({ onChange }: any) => <button onClick={() => onChange("today")}>focus-today</button>,
}));
vi.mock("../components/NewTaskForm", () => ({ default: ({ onSubmit, onLogTime, onCancel, initialValues }: any) => <div data-testid="new-form">{JSON.stringify(initialValues)}<button onClick={() => onSubmit({ projectId: 10, activityId: 20, label: "New" }, mocks.formIssue)}>submit-new</button>
  <button onClick={() => onLogTime({ projectId: 10, activityId: 20, begin: "2020-05-04T09:00:00", end: "2020-05-04T10:30:00", tags: ["one", "two"], metadata: { ticket: "42" } }).catch(() => {})}>log-time</button><button onClick={onCancel}>cancel-new</button></div> }));
vi.mock("../categorymode/CategoryModePanel", () => ({ default: () => <div>category-panel</div> }));
vi.mock("../components/TodaySection", () => ({ default: ({ entries, onToggleExpand, onToggleSort, onRetry, onEditEntry }: any) => <div data-testid="today"><button onClick={onToggleExpand}>today-expand</button><button onClick={onToggleSort}>today-sort</button><button onClick={onRetry}>today-retry</button>{entries[0] && <button onClick={() => onEditEntry(entries[0])}>today-edit</button>}</div> }));
vi.mock("../components/TimesheetEditDialog", () => ({ default: ({ onSave, onClose }: any) => <div data-testid="edit-dialog"><button onClick={() => onSave({})}>edit-save</button><button onClick={onClose}>edit-close</button></div> }));
vi.mock("../components/DetachedTitleBar", () => ({ default: ({ onTogglePin, pinLabel }: any) => <button onClick={onTogglePin}>{pinLabel}</button> }));
vi.mock("../components/ApiErrorDialog", () => ({ default: () => <div>api-dialog</div> }));

const task = { key: "10-20", projectId: 10, activityId: 20, project: "Project", activity: "Activity", description: "desc", tags: ["tag"], timesheetId: 50, metadata: { field: "value" } };
const timer = { id: 7, projectId: 10, activityId: 20, project: "Project", activity: "Activity", description: "https://git.test/issues/1", beginSeconds: 100 };

beforeEach(() => {
  mocks.platform.mockReturnValue({ os: "unknown" });
  vi.clearAllMocks();
  mocks.events.clear();
  mocks.syncJobs = [];
  mocks.deepLinkHandler = null;
  mocks.resolveConnection = null;
  mocks.activeProps = null;
  mocks.formIssue = null;
  mocks.resizeCallback = null;
  mocks.kimai = {
    client: { connectionId: "conn", cacheScope: "conn", baseUrl: "https://kimai.test" }, settingsReady: true, isConfigured: true,
    refreshInterval: 60, baseUrl: "https://kimai.test", openKimaiInBrowser: true,
    idleSettings: { enableIdleDetection: true, idleThresholdMinutes: 5, idleAction: "ask", showIdleNotification: false, stopTimerOnScreensaver: false, stopTimerOnScreenLock: false },
    timerReminderSettings: { enabled: false, thresholdMinutes: 15 },
    traySettings: { menuBarLabelStyle: "timer", showSecondsInTimer: true },
    shortcutSettings: { shortcutTogglePopup: "Ctrl+K", shortcutStartStopTimer: "", shortcutNewTask: "", shortcutPauseResume: "", shortcutContinueLastTask: "", shortcutEditNote: "", shortcutOpenKimai: "", shortcutOpenSettings: "" },
    featureFlags: { featureNote: true, featureTags: true, featureCustomerSelect: true, featureCustomStartTime: true, featureDailyGoal: true, dailyGoalMinutes: 450, fullDailyGoalMinutes: 480, featureCategoryMode: false, featurePausedTimerDescriptionHover: true },
    pluginFlags: { inputs: [] }, autoUpdate: true, popupLayout: "classic", colorMode: "kimai", displayMode: "tray",
    connections: [{ id: "conn" }, { id: "other" }], activeConnectionId: "conn", switchConnection: vi.fn().mockResolvedValue(undefined),
    issueIntegration: { enabled: false, apiBaseUrl: "", projectPathOrRepo: "group/project", baseUrl: "", provider: "gitlab", autoInsertUrl: false, syncTime: false }, issueToken: "",
    dismissSwitchError: vi.fn(), dismissDeleteError: vi.fn(),
  };
  mocks.active = { timer: null, multipleActive: false, status: "connected", errorMessage: null };
  mocks.activeLimit = 1;
  mocks.pause = { pausedTimers: [], hasPausedTimers: false, pauseTimer: vi.fn(), resumeTimer: vi.fn(), discardPausedTimer: vi.fn(), stopActiveTimer: vi.fn(), stopAllActiveTimers: vi.fn(), isPausing: false, pausingTimerId: null, stoppingTimerIds: [], resumingId: null, discardingId: null, isStoppingActive: false, pauseError: null, dismissPauseError: vi.fn() };
  mocks.recent = { tasks: [task], isLoading: false };
  mocks.today = { entries: [{ id: 1 }], totalCount: 1, totalDuration: 3660, hasMore: false, expanded: false, setExpanded: vi.fn(), sortAsc: false, setSortAsc: vi.fn(), isLoading: false, isError: false, refetch: vi.fn() };
  mocks.hidden = { hiddenKeys: new Set<string>(), hideTask: vi.fn(), clearAll: vi.fn() };
  mocks.favorite = { favorites: [{ ...task, key: "fav" }], addFavorite: vi.fn(), removeFavorite: vi.fn(), isFavorite: vi.fn(() => false) };
  mocks.idle = { idleState: "active", idleStartedAt: null, idleDurationSeconds: 0, dismissIdle: vi.fn() };
  mocks.updater = { available: false, downloading: false, version: null, install: vi.fn() };
  mocks.startTask.mockResolvedValue({ id: 99 });
  mocks.tray.register.mockResolvedValue(undefined);
  mocks.tray.open.mockResolvedValue(undefined);
  mocks.settingsGet.mockResolvedValue({ show: mocks.settingsShow, setFocus: mocks.settingsFocus });
  mocks.getVersion.mockResolvedValue("1.0.0");
  mocks.changelog.claim.mockReturnValue(null);
  mocks.changelog.show.mockResolvedValue(true);
  mocks.reminder.show.mockResolvedValue(true);
  mocks.reminder.update.mockResolvedValue(undefined);
  mocks.reminder.hide.mockResolvedValue(undefined);
  mocks.timesheet.stop.mockResolvedValue(undefined);
  mocks.timesheet.update.mockResolvedValue(undefined);
  mocks.timesheet.get.mockResolvedValue({ duration: 120, end: "2026-09-15T09:00:00Z" });
  mocks.issueProvider = { fetchIssueByUrl: vi.fn().mockResolvedValue(null), addSpentTime: vi.fn().mockResolvedValue(undefined) };
  mocks.linked.readSelection.mockReturnValue(undefined);
  mocks.linked.readMap.mockReturnValue({});
  class ResizeObserverMock { constructor(callback: () => void) { mocks.resizeCallback = callback; } observe() {} disconnect() {} }
  vi.stubGlobal("ResizeObserver", ResizeObserverMock);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("TrayPopup", () => {
  it("renders the classic workflow and wires task, tray and window actions", async () => {
    const user = userEvent.setup();
    render(<TrayPopup />);
    await user.click(screen.getByRole("button", { name: "recent-start" }));
    await user.click(screen.getByRole("button", { name: "recent-hide" }));
    await user.click(screen.getByRole("button", { name: "recent-delete" }));
    await user.click(screen.getByRole("button", { name: "recent-favorite" }));
    await user.click(screen.getByRole("button", { name: "favorite-start" }));
    await user.click(screen.getByRole("button", { name: "favorite-remove" }));
    await user.click(screen.getByRole("button", { name: "show-all" }));
    await user.click(screen.getByRole("button", { name: "open-kimai" }));
    await user.click(screen.getByRole("button", { name: "switch" }));
    await user.click(screen.getByRole("button", { name: "settings" }));
    await waitFor(() => expect(mocks.settingsFocus).toHaveBeenCalled());
    expect(mocks.startTask).toHaveBeenCalledTimes(2);
    expect(mocks.hidden.hideTask).toHaveBeenCalledWith(task.key);
    expect(mocks.deleteEntry).toHaveBeenCalledWith(50);
    expect(mocks.favorite.addFavorite).toHaveBeenCalled();
    expect(mocks.favorite.removeFavorite).toHaveBeenCalledWith("fav");
    expect(mocks.tray.menu).toHaveBeenCalled();
    expect(mocks.tray.icon).toHaveBeenCalledWith("idle");
  });

  it("keeps a rejected entry open and prevents duplicate submissions during a save", async () => {
    const user = userEvent.setup();
    mocks.today.selectDay = vi.fn();
    let finish!: (value: unknown) => void;
    mocks.timesheet.create.mockRejectedValueOnce(new Error("Overlap"))
      .mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    render(<TrayPopup />);
    await user.click(screen.getByRole("button", { name: "new-task" }));
    const log = screen.getByRole("button", { name: "log-time" });
    await user.click(log);
    expect(mocks.today.selectDay).not.toHaveBeenCalled();
    await user.click(log);
    fireEvent.keyDown(document, { key: "Escape" });
    await user.click(log);
    expect(mocks.timesheet.create).toHaveBeenCalledTimes(2);
    await act(async () => finish({ id: 33, end: "2020-05-04T10:30:00" }));
    expect(mocks.today.selectDay).toHaveBeenCalledWith("2020-05-04");
    expect(screen.queryByTestId("new-form")).toBeNull();
    expect(screen.queryByTestId("error")).toBeNull();
  });

  it("warns if the server returns a running entry", async () => {
    const user = userEvent.setup();
    mocks.today.selectDay = vi.fn();
    mocks.timesheet.create.mockResolvedValueOnce({ id: 33, end: null });
    render(<TrayPopup />);
    await user.click(screen.getByRole("button", { name: "new-task" }));
    await user.click(screen.getByRole("button", { name: "log-time" }));
    expect(await screen.findByText("newTask.unexpectedTimer")).toBeTruthy();
    await user.click(screen.getByText("error-dismiss"));
    expect(screen.queryByTestId("error")).toBeNull();
  });

  it("refreshes the saved day even when metadata fails without starting another timer", async () => {
    const user = userEvent.setup();
    mocks.today.selectDay = vi.fn();
    mocks.timesheet.create.mockResolvedValueOnce({ id: 33, end: "2020-05-04T10:30:00" });
    mocks.timesheet.meta.mockRejectedValueOnce(new Error("Forbidden"));
    render(<TrayPopup />);
    await user.click(screen.getByRole("button", { name: "new-task" }));
    await user.click(screen.getByRole("button", { name: "log-time" }));
    await waitFor(() => expect(mocks.today.selectDay).toHaveBeenCalledWith("2020-05-04"));
    expect(mocks.timesheet.create).toHaveBeenCalledOnce();
    expect(mocks.timesheet.create).toHaveBeenCalledWith(expect.anything(), {
      project: 10, activity: 20, tags: "one,two", begin: "2020-05-04T09:00:00", end: "2020-05-04T10:30:00",
    });
    expect(mocks.timesheet.meta).toHaveBeenCalledWith(expect.anything(), 33, { name: "ticket", value: "42" });
    expect(mocks.startTask).not.toHaveBeenCalled();
    expect(mocks.timesheet.stop).not.toHaveBeenCalled();
    expect(mocks.invalidate).toHaveBeenCalled();
    expect(screen.queryByTestId("new-form")).toBeNull();
    expect(screen.getByText("newTask.metadataFailed")).toBeTruthy();
  });

  it("opens, submits, cancels and escapes from the new-task form", async () => {
    const user = userEvent.setup();
    render(<TrayPopup />);
    await user.click(screen.getByRole("button", { name: "new-task" }));
    await user.click(screen.getByRole("button", { name: "submit-new" }));
    expect(mocks.startTask).toHaveBeenCalledWith({ projectId: 10, activityId: 20, label: "New" }, undefined);
    const lastStartCall = mocks.startTask.mock.calls[mocks.startTask.mock.calls.length - 1];
    mocks.startSuccess?.({ id: 99 }, lastStartCall?.[0]);
    await waitFor(() => expect(screen.queryByTestId("new-form")).toBeNull());
    await user.click(screen.getByRole("button", { name: "new-task" }));
    await user.click(screen.getByRole("button", { name: "cancel-new" }));
    await user.click(screen.getByRole("button", { name: "new-task" }));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("new-form")).toBeNull();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(mocks.windowHide).toHaveBeenCalled();
  });

  it("dismisses the native macOS panel on Escape and logs a failed dismissal", async () => {
    mocks.platform.mockReturnValue({ os: "macos" });
    mocks.invoke.mockRejectedValueOnce(new Error("panel unavailable"));
    render(<TrayPopup />);

    fireEvent.keyDown(document, { key: "Escape" });

    expect(mocks.invoke).toHaveBeenCalledWith("dismiss_tray_popup");
    expect(mocks.windowHide).not.toHaveBeenCalled();
    await waitFor(() => expect(mocks.loggerError).toHaveBeenCalledWith(
      "Failed to dismiss tray popup: Error: panel unavailable",
    ));
  });

  it("filters tasks by typing and starts the first match from the keyboard", async () => {
    render(<TrayPopup />);
    fireEvent.keyDown(document.body, { key: "z" });
    const input = screen.getByRole("searchbox") as HTMLInputElement;
    expect(input.value).toBe("z");
    expect(screen.getByRole("status")).toBeTruthy();
    fireEvent.keyDown(input, { key: "Enter" });
    expect(mocks.startTask).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: "proj" } });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(mocks.startTask).toHaveBeenCalledWith(expect.objectContaining({ projectId: 10 }), "fav", expect.objectContaining({ project: "Project" }));
    expect(screen.queryByRole("searchbox")).toBeNull();

    fireEvent.keyDown(document.body, { key: "p" });
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(mocks.windowHide).not.toHaveBeenCalled();

    fireEvent.keyDown(document.body, { key: "p" });
    fireEvent.blur(window);
    expect(screen.queryByRole("searchbox")).toBeNull();
  });

  it("starts the first recent match when no favorite matches", () => {
    mocks.favorite.favorites = [];
    mocks.kimai.popupLayout = "focus";
    render(<TrayPopup />);
    fireEvent.keyDown(document.body, { key: "d" });
    fireEvent.keyDown(screen.getByRole("searchbox"), { key: "Enter" });
    expect(mocks.startTask).toHaveBeenCalledWith(expect.objectContaining({ projectId: 10 }), task.key, expect.objectContaining({ project: "Project" }));
  });

  it("shows a pending start card and hands off to the active card without re-animating", () => {
    mocks.kimai.pendingPreview = { project: "Pending Project", activity: "Work", projectColor: "", activityColor: "", customerColor: "" };
    mocks.active.timer = timer;
    const { rerender } = render(<TrayPopup />);
    expect(screen.getByRole("status", { name: "tray.starting" }).textContent).toContain("Pending Project");
    expect(screen.queryByTestId("active")).toBeNull();

    mocks.kimai.pendingPreview = null;
    mocks.kimai.handoffTimerId = timer.id;
    rerender(<TrayPopup />);
    expect(mocks.activeProps.animateIn).toBe(false);
  });

  it("runs popup keyboard shortcuts for favorites, pause and new task", () => {
    mocks.active.timer = timer;
    render(<TrayPopup />);
    fireEvent.keyDown(document.body, { key: "1", metaKey: true });
    fireEvent.keyDown(document.body, { key: "9", metaKey: true });
    expect(mocks.startTask).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document.body, { key: " " });
    expect(mocks.pause.pauseTimer).toHaveBeenCalledOnce();
    fireEvent.keyDown(document.body, { key: "n", ctrlKey: true });
    expect(screen.getByTestId("new-form")).toBeTruthy();
  });

  it("ignores timer shortcuts while an operation is busy and typing in category mode", () => {
    mocks.pause.isPausing = true;
    mocks.kimai.featureFlags = { ...mocks.kimai.featureFlags, featureCategoryMode: true };
    render(<TrayPopup />);
    fireEvent.keyDown(document.body, { key: "1", metaKey: true });
    fireEvent.keyDown(document.body, { key: " " });
    fireEvent.keyDown(document.body, { key: "a" });
    expect(mocks.startTask).not.toHaveBeenCalled();
    expect(mocks.pause.pauseTimer).not.toHaveBeenCalled();
    expect(screen.queryByRole("searchbox")).toBeNull();
  });

  it("keeps the filter across blur in detached mode and ignores busy filter submits", () => {
    mocks.kimai.displayMode = "detached";
    mocks.pause.isPausing = true;
    render(<TrayPopup />);
    fireEvent.keyDown(document.body, { key: "p" });
    fireEvent.blur(window);
    const input = screen.getByRole("searchbox");
    fireEvent.keyDown(input, { key: "Enter" });
    expect(mocks.startTask).not.toHaveBeenCalled();
  });

  it("handles active, paused and detached timer controls and native shortcuts", async () => {
    const user = userEvent.setup();
    mocks.active.timer = timer;
    mocks.pause.pausedTimers = [{ id: 1, project: "Old", pausedAt: 10 }, { id: 2, project: "New", pausedAt: 20 }];
    mocks.pause.hasPausedTimers = true;
    mocks.kimai.displayMode = "detached";
    mocks.updater = { available: true, downloading: false, version: "2", install: vi.fn() };
    render(<TrayPopup />);
    await user.click(screen.getByRole("button", { name: "active-stop" }));
    await user.click(screen.getByRole("button", { name: "active-pause" }));
    await user.click(screen.getByRole("button", { name: "active-edit" }));
    await user.click(screen.getByRole("button", { name: "resume-1" }));
    await user.click(screen.getByRole("button", { name: "discard-2" }));
    await user.click(screen.getByRole("button", { name: "detached.pin" }));
    await user.click(screen.getByRole("button", { name: "install-update" }));
    mocks.events.get("kimai://toggle-timer")?.();
    mocks.events.get("kimai://pause-resume-timer")?.();
    mocks.events.get("kimai://continue-last-task")?.();
    mocks.events.get("kimai://edit-active-note")?.();
    expect(mocks.pause.stopActiveTimer).toHaveBeenCalledTimes(2);
    expect(mocks.pause.pauseTimer).toHaveBeenCalledTimes(2);
    expect(mocks.pause.resumeTimer).toHaveBeenCalledWith(1);
    expect(mocks.pause.discardPausedTimer).toHaveBeenCalledWith(2);
    expect(mocks.tray.always).toHaveBeenCalledWith(true);
    expect(mocks.tray.tickerStart).toHaveBeenCalled();
  });

  it("lists other running timers and acts on each one individually", async () => {
    const user = userEvent.setup();
    const other = { ...timer, id: 8, project: "Other", beginSeconds: 50 };
    mocks.active.timer = timer;
    mocks.active.timers = [timer, other];
    mocks.activeLimit = 2;
    render(<TrayPopup />);

    const stops = screen.getAllByRole("button", { name: "active-stop" });
    const pauses = screen.getAllByRole("button", { name: "active-pause" });
    expect(stops).toHaveLength(2);
    await user.click(stops[1]);
    await user.click(pauses[1]);
    expect(mocks.pause.stopActiveTimer).toHaveBeenCalledWith(other);
    expect(mocks.pause.pauseTimer).toHaveBeenCalledWith(other);
  });

  it("stops the active timer on a screen saver event only when enabled", () => {
    mocks.active.timer = timer;
    mocks.kimai.idleSettings.stopTimerOnScreensaver = true;
    const { rerender } = render(<TrayPopup />);

    act(() => mocks.events.get("kimai://screensaver-started")?.());
    expect(mocks.pause.stopAllActiveTimers).toHaveBeenCalledTimes(1);

    mocks.kimai.idleSettings.stopTimerOnScreensaver = false;
    rerender(<TrayPopup />);
    act(() => mocks.events.get("kimai://screensaver-started")?.());
    expect(mocks.pause.stopAllActiveTimers).toHaveBeenCalledTimes(1);
  });

  it("stops the active timer on a screen lock event only when enabled", () => {
    mocks.active.timer = timer;
    mocks.kimai.idleSettings.stopTimerOnScreenLock = true;
    const { rerender } = render(<TrayPopup />);

    act(() => mocks.events.get("kimai://screen-locked")?.());
    expect(mocks.pause.stopAllActiveTimers).toHaveBeenCalledTimes(1);

    mocks.kimai.idleSettings.stopTimerOnScreenLock = false;
    rerender(<TrayPopup />);
    act(() => mocks.events.get("kimai://screen-locked")?.());
    expect(mocks.pause.stopAllActiveTimers).toHaveBeenCalledTimes(1);
  });

  it("resumes the newest paused timer and reports the paused tray state", () => {
    mocks.pause.pausedTimers = [{ id: 1, project: "Old", pausedAt: 10 }, { id: 2, project: "New", pausedAt: 20 }];
    mocks.pause.hasPausedTimers = true;
    render(<TrayPopup />);
    mocks.events.get("kimai://pause-resume-timer")?.();
    expect(mocks.pause.resumeTimer).toHaveBeenCalledWith(2);
    expect(mocks.tray.icon).toHaveBeenCalledWith("paused");
    expect(mocks.tray.tooltip).toHaveBeenCalledWith(expect.stringContaining("(+1)"));
  });

  it.each(["focus", "timeline", "taskbar"])("renders and exercises the %s layout", async (layout) => {
    const user = userEvent.setup();
    mocks.kimai.popupLayout = layout;
    render(<TrayPopup />);
    if (layout === "focus") await user.click(screen.getByRole("button", { name: "focus-today" }));
    if (layout === "timeline") await user.click(screen.getByRole("button", { name: "tray.recentTasks" }));
    if (layout === "taskbar") await user.click(screen.getByRole("button", { name: "today.title" }));
    expect(screen.getByTestId("today")).toBeTruthy();
  });

  it("renders loading, unconfigured and category modes", () => {
    mocks.active.status = "loading";
    const { unmount } = render(<TrayPopup />);
    expect(screen.getByText("empty-loading")).toBeTruthy();
    unmount();
    mocks.active.status = "unconfigured";
    const { unmount: unmountUnconfigured } = render(<TrayPopup />);
    expect(screen.getByText("empty-unconfigured")).toBeTruthy();
    unmountUnconfigured();
    mocks.active.status = "connected";
    mocks.kimai.featureFlags.featureCategoryMode = true;
    render(<TrayPopup />);
    expect(screen.getByText("category-panel")).toBeTruthy();
  });

  it("shows and dismisses errors using their priority", async () => {
    const user = userEvent.setup();
    mocks.kimai.switchError = "switch failed";
    const { unmount } = render(<TrayPopup />);
    await user.click(screen.getByRole("button", { name: "error-dismiss" }));
    expect(mocks.kimai.dismissSwitchError).toHaveBeenCalled();
    unmount();
    mocks.kimai.switchError = null;
    mocks.kimai.deleteError = "delete failed";
    render(<TrayPopup />);
    await user.click(screen.getByRole("button", { name: "error-dismiss" }));
    expect(mocks.kimai.dismissDeleteError).toHaveBeenCalled();
  });

  it("processes new and direct-start deep links and surfaces invalid links", async () => {
    render(<TrayPopup />);
    mocks.deepRequest = { action: "new", projectId: 10, activityId: 20, description: "Deep", tags: ["one"], customFields: { unknown: "skip" } };
    mocks.deepLinkHandler?.("new");
    expect(await screen.findByTestId("new-form")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "cancel-new" }));
    mocks.deepRequest = { action: "start", projectId: 10, activityId: 20, description: "Go", tags: [], customFields: {}, label: null };
    mocks.deepLinkHandler?.("start");
    await waitFor(() => expect(mocks.startTask).toHaveBeenCalledWith(expect.objectContaining({ projectId: 10, activityId: 20, label: "Project #10" }), expect.stringContaining("deep-link:")));
    mocks.deepLinkHandler?.("bad");
    expect(await screen.findByText("invalid deep link")).toBeTruthy();
  });

  it("switches deep-link connections and rejects unknown or unconfigured targets", async () => {
    const { unmount } = render(<TrayPopup />);
    mocks.deepRequest = { action: "new", customFields: {} };
    mocks.resolveConnection = "other";
    mocks.deepLinkHandler?.("switch");
    await waitFor(() => expect(mocks.kimai.switchConnection).toHaveBeenCalledWith("other"));
    unmount();

    mocks.resolveConnection = "missing";
    render(<TrayPopup />);
    mocks.deepLinkHandler?.("missing");
    expect(await screen.findByText(/does not exist/)).toBeTruthy();
    cleanup();

    mocks.resolveConnection = null;
    mocks.kimai.client = null;
    mocks.kimai.isConfigured = false;
    render(<TrayPopup />);
    mocks.deepLinkHandler?.("unconfigured");
    expect(await screen.findByText(/Configure the requested/)).toBeTruthy();
  });

  it("blocks all idle stop actions while a timer operation holds the lock", async () => {
    mocks.active.timer = timer;
    mocks.idle = { idleState: "returned", idleStartedAt: new Date(), idleDurationSeconds: 600, dismissIdle: vi.fn() };
    const release = acquireTimerOperation(mocks.queryClient, "conn")!;
    try {
      render(<TrayPopup />);
      act(() => {
        for (const action of ["stop-at-start", "stop-now", "stop-and-new"]) {
          mocks.events.get("idle-action")?.({ payload: { action } });
        }
      });
      await act(async () => Promise.resolve());
      expect(mocks.timesheet.stop).not.toHaveBeenCalled();
      expect(mocks.timesheet.update).not.toHaveBeenCalled();
      expect(mocks.idle.dismissIdle).not.toHaveBeenCalled();
    } finally {
      release();
    }
    act(() => mocks.events.get("idle-action")?.({ payload: { action: "stop-now" } }));
    await waitFor(() => expect(mocks.timesheet.stop).toHaveBeenCalledTimes(1));
  });

  it("defers automatic idle handling until a competing timer operation finishes", async () => {
    mocks.active.timer = timer;
    mocks.idle = { idleState: "returned", idleStartedAt: new Date(), idleDurationSeconds: 600, dismissIdle: vi.fn() };
    mocks.kimai.idleSettings.idleAction = "stop";
    mocks.kimai.isStarting = true;
    const release = acquireTimerOperation(mocks.queryClient, "conn")!;
    const { rerender } = render(<TrayPopup />);
    expect(mocks.timesheet.stop).not.toHaveBeenCalled();
    release();
    mocks.kimai.isStarting = false;
    rerender(<TrayPopup />);
    await waitFor(() => expect(mocks.timesheet.stop).toHaveBeenCalledTimes(1));
  });

  it("runs idle reminder actions and notification behavior", async () => {
    mocks.active.timer = timer;
    mocks.idle = { idleState: "returned", idleStartedAt: new Date("2026-01-01T09:00:00Z"), idleDurationSeconds: 600, dismissIdle: vi.fn() };
    mocks.kimai.idleSettings = { enableIdleDetection: true, idleThresholdMinutes: 5, idleAction: "ask", showIdleNotification: true };
    render(<TrayPopup />);
    await waitFor(() => expect(mocks.reminder.show).toHaveBeenCalledWith(expect.objectContaining({ kind: "idle", project: "Project" })));
    await waitFor(() => expect(mocks.notification).toHaveBeenCalled());
    mocks.events.get("idle-action")?.({ payload: { action: "continue" } });
    mocks.events.get("idle-action")?.({ payload: { action: "stop-at-start" } });
    await waitFor(() => expect(mocks.timesheet.update).toHaveBeenCalled());
    mocks.events.get("idle-action")?.({ payload: { action: "stop-now" } });
    await waitFor(() => expect(mocks.timesheet.stop).toHaveBeenCalled());
    mocks.timesheet.update.mockRejectedValue(new Error("update"));
    mocks.events.get("idle-action")?.({ payload: { action: "stop-and-new" } });
    await waitFor(() => expect(screen.getByTestId("new-form")).toBeTruthy());
    expect(mocks.idle.dismissIdle).toHaveBeenCalled();
  });

  it("completes stop-and-new through the primary idle update path", async () => {
    mocks.active.timer = timer;
    mocks.idle = {
      idleState: "returned",
      idleStartedAt: new Date("2026-01-01T09:00:00Z"),
      idleDurationSeconds: 600,
      dismissIdle: vi.fn(),
    };
    render(<TrayPopup />);

    mocks.events.get("idle-action")?.({ payload: { action: "stop-and-new" } });

    await waitFor(() => expect(mocks.timesheet.update).toHaveBeenCalled());
    expect(mocks.invalidate).toHaveBeenCalled();
    expect(mocks.idle.dismissIdle).toHaveBeenCalled();
    expect(screen.getByTestId("new-form")).toBeTruthy();
  });

  it("auto-handles stop, discard and continue idle policies", async () => {
    mocks.active.timer = timer;
    mocks.idle = { idleState: "returned", idleStartedAt: new Date(), idleDurationSeconds: 10, dismissIdle: vi.fn() };
    mocks.kimai.idleSettings.idleAction = "stop";
    const { unmount } = render(<TrayPopup />);
    await waitFor(() => expect(mocks.timesheet.stop).toHaveBeenCalled());
    unmount();
    mocks.timesheet.stop.mockClear();
    mocks.kimai.idleSettings.idleAction = "discard";
    const { unmount: unmountDiscard } = render(<TrayPopup />);
    await waitFor(() => expect(mocks.timesheet.update).toHaveBeenCalled());
    unmountDiscard();
    mocks.kimai.idleSettings.idleAction = "continue";
    render(<TrayPopup />);
    await waitFor(() => expect(mocks.idle.dismissIdle).toHaveBeenCalled());
  });

  it("opens the changelog and retains it when the window cannot open", async () => {
    mocks.changelog.claim.mockReturnValue({ version: "1.0.0" });
    mocks.changelog.show.mockResolvedValue(false);
    render(<TrayPopup />);
    await waitFor(() => expect(mocks.changelog.remember).toHaveBeenCalled());
  });

  it("handles native refresh/new-task events and a missing settings window", async () => {
    const user = userEvent.setup();
    mocks.settingsGet.mockResolvedValue(null);
    render(<TrayPopup />);
    mocks.events.get("kimai://refresh")?.();
    expect(mocks.invalidate).toHaveBeenCalledWith(mocks.queryClient);
    mocks.events.get("kimai://new-task")?.();
    expect(await screen.findByTestId("new-form")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "cancel-new" }));
    await user.click(screen.getByRole("button", { name: "settings" }));
    expect(mocks.settingsShow).not.toHaveBeenCalled();
  });

  it("runs all today callbacks and edits, saves and closes an entry", async () => {
    const user = userEvent.setup();
    render(<TrayPopup />);
    await user.click(screen.getByRole("button", { name: "today-expand" }));
    await user.click(screen.getByRole("button", { name: "today-sort" }));
    await user.click(screen.getByRole("button", { name: "today-retry" }));
    await user.click(screen.getByRole("button", { name: "today-edit" }));
    expect(screen.getByTestId("edit-dialog")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "edit-save" }));
    await user.click(screen.getByRole("button", { name: "edit-close" }));
    expect(mocks.today.setExpanded).toHaveBeenCalledWith(true);
    expect(mocks.today.setSortAsc).toHaveBeenCalledWith(true);
    expect(mocks.today.refetch).toHaveBeenCalled();
    expect(mocks.editTimesheet).toHaveBeenCalled();
    expect(screen.queryByTestId("edit-dialog")).toBeNull();
  });

  it("covers favorite removal, hidden tasks and empty shortcut guards", async () => {
    const user = userEvent.setup();
    mocks.favorite.isFavorite.mockReturnValue(true);
    mocks.hidden.hiddenKeys = new Set([task.key]);
    render(<TrayPopup />);
    expect(screen.queryByRole("button", { name: "recent-start" })).toBeNull();
    mocks.events.get("kimai://edit-active-note")?.();
    cleanup();

    mocks.hidden.hiddenKeys = new Set();
    mocks.recent.tasks = [];
    render(<TrayPopup />);
    mocks.events.get("kimai://continue-last-task")?.();
    mocks.events.get("kimai://pause-resume-timer")?.();
    expect(mocks.startTask).not.toHaveBeenCalled();
    cleanup();

    mocks.recent.tasks = [task];
    render(<TrayPopup />);
    await user.click(screen.getByRole("button", { name: "recent-favorite" }));
    expect(mocks.favorite.removeFavorite).toHaveBeenCalledWith(task.key);
  });

  it.each(["error", "offline"])("sets the error tray icon for %s status", (status) => {
    mocks.active.status = status;
    render(<TrayPopup />);
    expect(mocks.tray.icon).toHaveBeenCalledWith("error");
  });

  it("uses hidden menu titles for paused timers and handles a scrolling paused list", () => {
    mocks.pause.pausedTimers = [{ id: 1, project: "Only", pausedAt: 1 }];
    mocks.pause.hasPausedTimers = true;
    mocks.kimai.traySettings.menuBarLabelStyle = "hidden";
    const { container } = render(<TrayPopup />);
    expect(mocks.tray.title).toHaveBeenCalledWith("");
    const list = container.querySelector(".overflow-y-auto") as HTMLElement;
    Object.defineProperty(list, "scrollHeight", { value: 500, configurable: true });
    Object.defineProperty(list, "clientHeight", { value: 100, configurable: true });
    act(() => mocks.resizeCallback?.());
    expect(list.getAttribute("data-scroll-fade")).toBe("true");
  });

  it("dismisses deep-link and pause errors with the correct action", async () => {
    const user = userEvent.setup();
    mocks.pause.pauseError = "pause failed";
    const { unmount } = render(<TrayPopup />);
    await user.click(screen.getByRole("button", { name: "error-dismiss" }));
    expect(mocks.pause.dismissPauseError).toHaveBeenCalled();
    unmount();

    mocks.pause.pauseError = null;
    render(<TrayPopup />);
    mocks.deepLinkHandler?.("bad-string");
    expect(await screen.findByText("invalid string")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "error-dismiss" }));
    expect(screen.queryByText("invalid string")).toBeNull();
  });

  it("reports an unsuccessful repeated deep-link connection switch", async () => {
    let resolveSwitch!: () => void;
    mocks.kimai.switchConnection.mockReturnValue(
      new Promise<void>((resolve) => {
        resolveSwitch = resolve;
      }),
    );
    mocks.resolveConnection = "other";
    mocks.deepRequest = { action: "new", customFields: {} };
    render(<TrayPopup />);
    mocks.deepLinkHandler?.("switch-twice");
    await waitFor(() => expect(mocks.kimai.switchConnection).toHaveBeenCalledWith("other"));
    await act(async () => resolveSwitch());
    expect(await screen.findByText(/could not switch/)).toBeTruthy();
  });

  it("waits for settings and start readiness before processing queued deep links", async () => {
    mocks.kimai.settingsReady = false;
    mocks.kimai.isStarting = true;
    mocks.deepRequest = { action: "new", description: "queued", tags: [], customFields: {} };
    const { rerender } = render(<TrayPopup />);
    mocks.deepLinkHandler?.("queued");
    expect(screen.queryByTestId("new-form")).toBeNull();
    mocks.kimai.settingsReady = true;
    rerender(<TrayPopup />);
    expect(screen.queryByTestId("new-form")).toBeNull();
    mocks.kimai.isStarting = false;
    rerender(<TrayPopup />);
    expect(await screen.findByTestId("new-form")).toBeTruthy();
  });

  it("validates deep-link custom fields and issue integration requirements", async () => {
    render(<TrayPopup />);
    mocks.deepRequest = { action: "start", projectId: 1, activityId: 2, tags: [], customFields: { missing: "x" } };
    mocks.deepLinkHandler?.("missing-field");
    expect(await screen.findByText(/Custom plugin field/)).toBeTruthy();

    mocks.deepRequest = { action: "start", projectId: 1, activityId: 2, tags: [], customFields: {}, issueUrl: "https://git.test/1" };
    mocks.deepLinkHandler?.("no-integration");
    expect(await screen.findByText(/Enable and authenticate/)).toBeTruthy();
  });

  it("handles providers that cannot fetch or cannot resolve a deep-linked issue", async () => {
    mocks.kimai.issueIntegration = { ...mocks.kimai.issueIntegration, enabled: true };
    mocks.kimai.issueToken = "token";
    mocks.issueProvider = {};
    render(<TrayPopup />);
    mocks.deepRequest = { action: "start", projectId: 1, activityId: 2, tags: [], customFields: {}, issueUrl: "https://git.test/1" };
    mocks.deepLinkHandler?.("unsupported-provider");
    expect(await screen.findByText(/cannot load issue URLs/)).toBeTruthy();
    cleanup();

    mocks.issueProvider = { fetchIssueByUrl: vi.fn().mockResolvedValue(null) };
    render(<TrayPopup />);
    mocks.deepLinkHandler?.("missing-issue");
    expect(await screen.findByText(/does not match an accessible issue/)).toBeTruthy();
  });

  it("maps deep-link plugin metadata and auto-inserts an issue into a custom target", async () => {
    const issue = { id: 8, title: "Issue", webUrl: "https://git.test/group/project/-/issues/8", state: "opened", labels: [], author: "a" };
    mocks.kimai.pluginFlags.inputs = [{ id: "issue-input", metadataName: "issue_meta" }];
    mocks.kimai.issueIntegration = { ...mocks.kimai.issueIntegration, enabled: true, autoInsertUrl: true, autoInsertUrlTarget: "issue-input" };
    mocks.kimai.issueToken = "token";
    mocks.issueProvider = { fetchIssueByUrl: vi.fn().mockResolvedValue(issue), addSpentTime: vi.fn() };
    render(<TrayPopup />);
    mocks.deepRequest = { action: "start", projectId: 1, activityId: 2, description: "desc", tags: ["tag"], customFields: { issue_meta: "original" }, issueUrl: issue.webUrl, label: "Label" };
    mocks.deepLinkHandler?.("metadata");
    await waitFor(() => expect(mocks.startTask).toHaveBeenCalledWith(expect.objectContaining({ metadata: { issue_meta: "original" }, label: "Label" }), expect.any(String)));
    const payload = mocks.startTask.mock.calls.slice(-1)[0]?.[0];
    mocks.startSuccess?.({ id: 99 }, payload);
    expect(mocks.linked.storeTimer).toHaveBeenCalledWith("conn", 99, issue);
    expect(mocks.linked.storeTask).toHaveBeenCalledWith("conn", "1-2", issue);
  });

  it("auto-inserts issue URLs into empty and existing descriptions for new links", async () => {
    mocks.kimai.issueIntegration = { ...mocks.kimai.issueIntegration, enabled: true, autoInsertUrl: true };
    mocks.kimai.issueToken = "token";
    mocks.issueProvider.fetchIssueByUrl.mockResolvedValue(null);
    const { unmount } = render(<TrayPopup />);
    mocks.deepRequest = { action: "new", description: "", tags: [], customFields: {}, issueUrl: "https://git.test/1" };
    mocks.deepLinkHandler?.("new-empty");
    expect((await screen.findByTestId("new-form")).textContent).toContain("https://git.test/1");
    unmount();

    render(<TrayPopup />);
    mocks.deepRequest = { action: "new", description: "Existing", tags: [], customFields: {}, issueUrl: "https://git.test/2" };
    mocks.deepLinkHandler?.("new-existing");
    expect((await screen.findByTestId("new-form")).textContent).toContain("Existing\\nhttps://git.test/2");
  });

  it.each(["disabled", "no-token", "no-insertion", "missing-field"])(
    "preserves a new-link URL with %s settings", async (scenario) => {
      const url = "https://git.test/group/project/-/work_items/1275";
      mocks.kimai.issueIntegration = {
        ...mocks.kimai.issueIntegration,
        enabled: scenario !== "disabled", autoInsertUrl: false,
      };
      mocks.kimai.issueToken = scenario === "no-token" ? null : "token";
      mocks.issueProvider = { fetchIssueByUrl: vi.fn().mockResolvedValue(null) };
      mocks.deepRequest = {
        action: "new", tags: [], issueUrl: url,
        customFields: scenario === "missing-field" ? { issue_link: url } : {},
      };
      render(<TrayPopup />);
      await act(async () => mocks.deepLinkHandler?.("new-url"));
      expect((await screen.findByTestId("new-form")).textContent).toContain(url);
      expect(mocks.startTask).not.toHaveBeenCalled();
    },
  );

  it("fills the Creative Issue Link field without requiring Git authentication", async () => {
    const url = "https://git.test/group/project/-/work_items/1275";
    const id = "plugin:creative-issue-link:issue-link";
    mocks.kimai.pluginFlags.inputs = [{ id, metadataName: "issue_link" }];
    mocks.kimai.issueIntegration = { ...mocks.kimai.issueIntegration, enabled: false };
    mocks.kimai.issueToken = null;
    mocks.deepRequest = { action: "new", tags: [], customFields: {}, issueUrl: url };
    render(<TrayPopup />);
    await act(async () => mocks.deepLinkHandler?.("creative-field"));
    expect((await screen.findByTestId("new-form")).textContent).toContain(
      JSON.stringify({ customInputValues: { [id]: url } }).slice(1, -1),
    );
  });

  it.each(["rejected", "unsupported", "slow"])(
    "opens a prefilled form when issue enrichment is %s", async (scenario) => {
      mocks.kimai.issueIntegration = { ...mocks.kimai.issueIntegration, enabled: true };
      mocks.kimai.issueToken = "token";
      let resolveIssue: ((value: any) => void) | undefined;
      mocks.issueProvider = scenario === "unsupported" ? {} : {
        fetchIssueByUrl: vi.fn(() => scenario === "rejected"
          ? Promise.reject(new Error("offline"))
          : new Promise((resolve) => { resolveIssue = resolve; })),
      };
      const url = "https://git.test/group/project/-/work_items/1275";
      mocks.deepRequest = { action: "new", tags: [], customFields: {}, issueUrl: url };
      render(<TrayPopup />);
      await act(async () => mocks.deepLinkHandler?.("new-enrichment"));
      expect((await screen.findByTestId("new-form", {}, { timeout: 2_000 })).textContent).toContain(url);
      await act(async () => resolveIssue?.({ webUrl: "https://git.test/late" }));
      expect(screen.getByTestId("new-form").textContent).toContain(url);
      expect(mocks.startTask).not.toHaveBeenCalled();
    },
  );

  it("restores a linked issue, displays its estimate and syncs spent time after stop", async () => {
    const issue = { id: 8, title: "Issue", webUrl: "https://git.test/group/project/-/issues/8", state: "opened", labels: [], author: "a", timeEstimate: 600, timeSpent: 60 };
    const refreshed = { ...issue, timeSpent: 120 };
    mocks.active.timer = { ...timer, description: issue.webUrl };
    mocks.kimai.issueIntegration = { ...mocks.kimai.issueIntegration, enabled: true, provider: "gitlab", showTimeEstimate: true, syncTime: true, baseUrl: "https://git.test" };
    mocks.kimai.issueToken = "token";
    mocks.linked.readSelection.mockReturnValue(issue);
    mocks.issueProvider = { fetchIssueByUrl: vi.fn().mockResolvedValue(refreshed), addSpentTime: vi.fn().mockResolvedValue(undefined) };
    const { rerender } = render(<TrayPopup />);
    await waitFor(() => expect(mocks.activeProps.timeEstimate).toBe(600));
    expect(mocks.linked.storeTimer).toHaveBeenCalled();
    mocks.active.timer = null;
    rerender(<TrayPopup />);
    await waitFor(() => expect(mocks.issueProvider.addSpentTime).toHaveBeenCalledWith(8, 120));
  });

  it("falls back to a stored issue when refresh fails or URL fetching is unavailable", async () => {
    const issue = { id: 9, title: "Stored", webUrl: "https://git.test/9", state: "opened", labels: [], author: "a", timeEstimate: 300 };
    mocks.active.timer = timer;
    mocks.kimai.issueIntegration = { ...mocks.kimai.issueIntegration, enabled: true, provider: "gitlab", showTimeEstimate: true };
    mocks.kimai.issueToken = "token";
    mocks.linked.readSelection.mockReturnValue(issue);
    mocks.issueProvider = { fetchIssueByUrl: vi.fn().mockRejectedValue(new Error("offline")) };
    const { unmount } = render(<TrayPopup />);
    await waitFor(() => expect(mocks.activeProps.timeEstimate).toBe(300));
    unmount();

    mocks.issueProvider = {};
    render(<TrayPopup />);
    await waitFor(() => expect(mocks.activeProps.timeEstimate).toBe(300));
  });

  it("reports idle action failures and reminder show/update/hide failures", async () => {
    mocks.active.timer = timer;
    mocks.idle = { idleState: "returned", idleStartedAt: new Date("2026-01-01T09:00:00Z"), idleDurationSeconds: 60, dismissIdle: vi.fn() };
    mocks.timesheet.update.mockRejectedValue(new Error("update"));
    mocks.timesheet.stop.mockRejectedValue(new Error("stop"));
    mocks.reminder.show.mockRejectedValue(new Error("show"));
    const { rerender } = render(<TrayPopup />);
    await waitFor(() => expect(mocks.loggerError).toHaveBeenCalledWith(expect.stringContaining("Failed to show")));
    mocks.events.get("idle-action")?.({ payload: { action: "stop-at-start" } });
    await waitFor(() => expect(mocks.activeProps).toBeTruthy());
    await waitFor(() => expect(mocks.reminder.show).toHaveBeenCalledTimes(2));

    mocks.reminder.show.mockResolvedValue(true);
    mocks.idle.idleDurationSeconds = 120;
    rerender(<TrayPopup />);
    await waitFor(() => expect(mocks.reminder.show).toHaveBeenCalledTimes(3));
    mocks.reminder.update.mockRejectedValue(new Error("update reminder"));
    mocks.idle.idleDurationSeconds = 180;
    rerender(<TrayPopup />);
    await waitFor(() => expect(mocks.loggerError).toHaveBeenCalledWith(expect.stringContaining("Failed to update")));
    mocks.reminder.hide.mockRejectedValue(new Error("hide"));
    mocks.idle.idleState = "active";
    rerender(<TrayPopup />);
    await waitFor(() => expect(mocks.loggerError).toHaveBeenCalledWith(expect.stringContaining("Failed to hide")));
  });

  it("retains changelog data and logs failures from changelog APIs", async () => {
    mocks.changelog.claim.mockReturnValue({ version: "1" });
    mocks.changelog.show.mockRejectedValue(new Error("window"));
    const { unmount } = render(<TrayPopup />);
    await waitFor(() => expect(mocks.changelog.remember).toHaveBeenCalled());
    await waitFor(() => expect(mocks.loggerError).toHaveBeenCalledWith(expect.stringContaining("Failed to open")));
    unmount();
    mocks.getVersion.mockRejectedValue(new Error("version"));
    render(<TrayPopup />);
    await waitFor(() => expect(mocks.loggerError).toHaveBeenCalledWith(expect.stringContaining("version")));
  });

  it("associates a submitted issue with the started timer and clears failed submissions", async () => {
    const user = userEvent.setup();
    const issue = { id: 4, title: "Issue", webUrl: "https://git.test/4", state: "opened", labels: [], author: "a", timeEstimate: 60 };
    mocks.formIssue = issue;
    mocks.kimai.issueIntegration = { ...mocks.kimai.issueIntegration, enabled: true, provider: "gitlab", showTimeEstimate: true };
    mocks.kimai.issueToken = "token";
    const { rerender } = render(<TrayPopup />);
    await user.click(screen.getByRole("button", { name: "new-task" }));
    await user.click(screen.getByRole("button", { name: "submit-new" }));
    const payload = mocks.startTask.mock.calls.slice(-1)[0]![0];
    act(() => mocks.startSuccess?.({ id: 99 }, payload));
    expect(mocks.linked.storeTimer).toHaveBeenCalledWith("conn", 99, issue);
    mocks.active.timer = { ...timer, id: 99 };
    rerender(<TrayPopup />);
    await waitFor(() => expect(mocks.activeProps.timeEstimate).toBe(60));

    mocks.active.timer = null;
    rerender(<TrayPopup />);
    await user.click(screen.getByRole("button", { name: "new-task" }));
    await user.click(screen.getByRole("button", { name: "submit-new" }));
    act(() => mocks.startError?.(new Error("failed"), mocks.startTask.mock.calls.slice(-1)[0]![0]));
  });

  it("waits specifically for settings readiness before processing a deep link", () => {
    mocks.kimai.settingsReady = false;
    mocks.kimai.isStarting = false;
    mocks.deepRequest = { action: "new", customFields: {} };
    render(<TrayPopup />);
    act(() => mocks.deepLinkHandler?.("settings-pending"));
    expect(screen.queryByTestId("new-form")).toBeNull();
  });

  it.each([
    ["classic", false],
    ["focus", false],
    ["timeline", false],
    ["taskbar", false],
    ["classic", true],
  ] as const)("runs today callbacks in %s layout (category=%s)", async (layout, category) => {
    const user = userEvent.setup();
    mocks.kimai.popupLayout = layout;
    mocks.kimai.featureFlags.featureCategoryMode = category;
    render(<TrayPopup />);
    if (layout === "focus") await user.click(screen.getByRole("button", { name: "focus-today" }));
    await user.click(screen.getByRole("button", { name: "today-expand" }));
    await user.click(screen.getByRole("button", { name: "today-sort" }));
    await user.click(screen.getByRole("button", { name: "today-retry" }));
    expect(mocks.today.setExpanded).toHaveBeenCalled();
    expect(mocks.today.setSortAsc).toHaveBeenCalled();
    expect(mocks.today.refetch).toHaveBeenCalled();
  });

  it("covers idle fallbacks, stop errors and a rejected reminder display", async () => {
    mocks.active.timer = timer;
    mocks.idle = { idleState: "returned", idleStartedAt: new Date("2026-01-01T09:00:00Z"), idleDurationSeconds: 60, dismissIdle: vi.fn() };
    mocks.timesheet.update.mockRejectedValue(new Error("update"));
    mocks.timesheet.stop.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("stop now")).mockResolvedValueOnce(undefined);
    mocks.reminder.show.mockResolvedValue(false);
    const { rerender } = render(<TrayPopup />);
    await waitFor(() => expect(mocks.reminder.show).toHaveBeenCalled());
    mocks.events.get("idle-action")?.({ payload: { action: "stop-at-start" } });
    await waitFor(() => expect(mocks.idle.dismissIdle).toHaveBeenCalled());
    mocks.events.get("idle-action")?.({ payload: { action: "stop-now" } });
    await waitFor(() => expect(mocks.timesheet.stop).toHaveBeenCalledTimes(2));
    mocks.events.get("idle-action")?.({ payload: { action: "stop-and-new" } });
    await waitFor(() => expect(screen.getByTestId("new-form")).toBeTruthy());
    mocks.idle.idleDurationSeconds = 120;
    rerender(<TrayPopup />);
    await waitFor(() => expect(mocks.reminder.show.mock.calls.length).toBeGreaterThan(1));
  });

  it("restores task-level issue associations and respects an explicit null selection", async () => {
    const issue = { id: 6, title: "Mapped", webUrl: "https://git.test/6", state: "opened", labels: [], author: "a", timeEstimate: 90 };
    mocks.active.timer = { ...timer, description: "no url" };
    mocks.kimai.issueIntegration = { ...mocks.kimai.issueIntegration, enabled: true, provider: "gitlab", showTimeEstimate: true };
    mocks.kimai.issueToken = "token";
    mocks.linked.readMap.mockReturnValue({ "10-20": issue });
    mocks.issueProvider.fetchIssueByUrl.mockResolvedValue(null);
    const { unmount } = render(<TrayPopup />);
    await waitFor(() => expect(mocks.activeProps.timeEstimate).toBe(90));
    unmount();

    mocks.linked.readSelection.mockReturnValue(null);
    mocks.linked.readMap.mockClear();
    render(<TrayPopup />);
    await waitFor(() => expect(mocks.activeProps).toBeTruthy());
    expect(mocks.linked.readMap).not.toHaveBeenCalled();
  });

  it("runs the active-note handled callback and auto-idle guard without a timer", async () => {
    const user = userEvent.setup();
    mocks.active.timer = timer;
    render(<TrayPopup />);
    mocks.events.get("kimai://edit-active-note")?.();
    await user.click(screen.getByRole("button", { name: "note-handled" }));
    cleanup();
    mocks.active.timer = null;
    mocks.idle.idleState = "returned";
    mocks.kimai.idleSettings.idleAction = "stop";
    render(<TrayPopup />);
    expect(mocks.timesheet.stop).not.toHaveBeenCalled();
  });

  it("clears pending and visible linked issues when the connection changes", async () => {
    const user = userEvent.setup();
    const issue = { id: 12, title: "Issue", webUrl: "https://git.test/12", state: "opened", labels: [], author: "a", timeEstimate: 60 };
    mocks.formIssue = issue;
    mocks.kimai.issueIntegration = { ...mocks.kimai.issueIntegration, enabled: true, provider: "gitlab", showTimeEstimate: true };
    mocks.kimai.issueToken = "token";
    const { rerender } = render(<TrayPopup />);
    await user.click(screen.getByRole("button", { name: "new-task" }));
    await user.click(screen.getByRole("button", { name: "submit-new" }));
    const payload = mocks.startTask.mock.calls.slice(-1)[0]![0];
    act(() => mocks.startSuccess?.({ id: 99 }, payload));
    mocks.active.timer = { ...timer, id: 99 };
    rerender(<TrayPopup />);
    await waitFor(() => expect(mocks.activeProps.timeEstimate).toBe(60));
    mocks.kimai.activeConnectionId = "other";
    rerender(<TrayPopup />);
    await waitFor(() => expect(mocks.activeProps.timeEstimate).toBeUndefined());
  });

  it("covers idle action guards and automatic failure handling", async () => {
    mocks.events.clear();
  mocks.syncJobs = [];
    const { unmount } = render(<TrayPopup />);
    for (const action of ["stop-at-start", "stop-now", "stop-and-new"]) {
      mocks.events.get("idle-action")?.({ payload: { action } });
    }
    expect(mocks.timesheet.stop).not.toHaveBeenCalled();
    unmount();

    mocks.active.timer = timer;
    mocks.idle = { idleState: "returned", idleStartedAt: new Date(), idleDurationSeconds: 10, dismissIdle: vi.fn() };
    mocks.kimai.idleSettings.idleAction = "stop";
    mocks.timesheet.stop.mockRejectedValue(new Error("stop"));
    render(<TrayPopup />);
    await waitFor(() => expect(mocks.timesheet.stop).toHaveBeenCalled());
    mocks.timesheet.update.mockRejectedValue(new Error("update"));
    mocks.events.get("idle-action")?.({ payload: { action: "stop-and-new" } });
    await waitFor(() => expect(mocks.timesheet.stop.mock.calls.length).toBeGreaterThan(1));
  });

  it("handles missing and failed issue refreshes without a stored fallback", async () => {
    mocks.active.timer = { ...timer, description: "https://git.test/issues/1" };
    mocks.kimai.issueIntegration = { ...mocks.kimai.issueIntegration, enabled: true, provider: "gitlab", showTimeEstimate: true, baseUrl: "https://git.test" };
    mocks.kimai.issueToken = "token";
    mocks.linked.readSelection.mockReturnValue(undefined);
    mocks.issueProvider.fetchIssueByUrl.mockResolvedValueOnce(null);
    const { unmount } = render(<TrayPopup />);
    await waitFor(() => expect(mocks.issueProvider.fetchIssueByUrl).toHaveBeenCalled());
    unmount();

    mocks.issueProvider.fetchIssueByUrl.mockRejectedValueOnce(new Error("offline"));
    render(<TrayPopup />);
    await waitFor(() => expect(mocks.issueProvider.fetchIssueByUrl).toHaveBeenCalledTimes(2));
  });

  it("persists a restored association before optional issue stats resolve, even with estimates disabled", async () => {
    const issue = { id: 8, title: "Issue", webUrl: "https://git.test/group/project/-/issues/8", state: "opened", labels: [], author: "a" };
    mocks.active.timer = { ...timer, description: issue.webUrl };
    mocks.kimai.issueIntegration = { ...mocks.kimai.issueIntegration, enabled: true, showTimeEstimate: false, syncTime: true, baseUrl: "https://git.test" };
    mocks.kimai.issueToken = "token";
    mocks.linked.readSelection.mockReturnValue(issue);
    let finish!: (value: null) => void;
    mocks.issueProvider.fetchIssueByUrl.mockReturnValue(new Promise<null>((resolve) => { finish = resolve; }));
    const { rerender } = render(<TrayPopup />);
    await waitFor(() => expect(mocks.syncJobs).toHaveLength(1));
    expect(mocks.issueProvider.addSpentTime).not.toHaveBeenCalled();
    mocks.active.timer = null;
    rerender(<TrayPopup />);
    await waitFor(() => expect(mocks.issueProvider.addSpentTime).toHaveBeenCalledWith(8, 120));
    await act(async () => finish(null));
  });

  it("does not sync a stopped issue when Kimai reports no recorded duration", async () => {
    const issue = { id: 8, title: "Issue", webUrl: "https://git.test/group/project/-/issues/8", state: "opened", labels: [], author: "a" };
    mocks.active.timer = { ...timer, description: issue.webUrl };
    mocks.kimai.issueIntegration = { ...mocks.kimai.issueIntegration, enabled: true, provider: "gitlab", showTimeEstimate: true, syncTime: true, baseUrl: "https://git.test" };
    mocks.kimai.issueToken = "token";
    mocks.linked.readSelection.mockReturnValue(issue);
    mocks.issueProvider.fetchIssueByUrl.mockResolvedValue(issue);
    mocks.timesheet.get.mockResolvedValue({ duration: 0 });
    const { rerender } = render(<TrayPopup />);
    await waitFor(() => expect(mocks.issueProvider.fetchIssueByUrl).toHaveBeenCalled());
    mocks.active.timer = null;
    rerender(<TrayPopup />);
    await waitFor(() => expect(mocks.timesheet.get).toHaveBeenCalled());
    expect(mocks.issueProvider.addSpentTime).not.toHaveBeenCalled();
  });

  it("keeps an ambiguous issue spent-time sync for user review", async () => {
    const issue = { id: 8, title: "Issue", webUrl: "https://git.test/group/project/-/issues/8", state: "opened", labels: [], author: "a" };
    mocks.active.timer = { ...timer, description: issue.webUrl };
    mocks.kimai.issueIntegration = { ...mocks.kimai.issueIntegration, enabled: true, provider: "gitlab", showTimeEstimate: true, syncTime: true, baseUrl: "https://git.test" };
    mocks.kimai.issueToken = "token";
    mocks.linked.readSelection.mockReturnValue(issue);
    mocks.issueProvider.fetchIssueByUrl.mockResolvedValue(issue);
    mocks.issueProvider.addSpentTime.mockRejectedValue(new Error("sync"));
    const { rerender } = render(<TrayPopup />);
    await waitFor(() => expect(mocks.issueProvider.fetchIssueByUrl).toHaveBeenCalled());
    mocks.active.timer = null;
    rerender(<TrayPopup />);
    await waitFor(() => expect(screen.getByText("timeSync.uncertain")).toBeTruthy());
    expect(mocks.syncJobs[0]?.status).toBe("uncertain");
  });

  it("drops a pending submitted issue when the connection changes first", async () => {
    const user = userEvent.setup();
    const issue = { id: 12, title: "Issue", webUrl: "https://git.test/12", state: "opened", labels: [], author: "a" };
    mocks.formIssue = issue;
    const { rerender } = render(<TrayPopup />);
    await user.click(screen.getByRole("button", { name: "new-task" }));
    await user.click(screen.getByRole("button", { name: "submit-new" }));
    const payload = mocks.startTask.mock.calls.slice(-1)[0]![0];
    act(() => mocks.startSuccess?.({ id: 99 }, payload));
    mocks.kimai.activeConnectionId = "other";
    rerender(<TrayPopup />);
    expect(mocks.linked.storeTask).toHaveBeenCalled();
  });

  it("swallows notification delivery failures after returning from idle", async () => {
    mocks.active.timer = timer;
    mocks.idle = { idleState: "returned", idleStartedAt: new Date(), idleDurationSeconds: 120, dismissIdle: vi.fn() };
    mocks.kimai.idleSettings.showIdleNotification = true;
    mocks.notification.mockRejectedValue(new Error("notifications disabled"));
    render(<TrayPopup />);
    await waitFor(() => expect(mocks.notification).toHaveBeenCalled());
  });

  it("swallows shortcut registration failures", async () => {
    mocks.tray.register.mockRejectedValue(new Error("shortcut unavailable"));
    render(<TrayPopup />);
    await waitFor(() => expect(mocks.tray.register).toHaveBeenCalled());
  });

  it("waits for an issue time sync before refreshing a restarted task", async () => {
    let finishSync!: () => void;
    const sync = new Promise<void>((resolve) => {
      finishSync = resolve;
    });
    const issue = {
      id: 8,
      title: "Issue",
      webUrl: "https://git.test/group/project/-/issues/8",
      state: "opened",
      labels: [],
      author: "a",
    };
    mocks.active.timer = { ...timer, description: issue.webUrl };
    mocks.kimai.issueIntegration = {
      ...mocks.kimai.issueIntegration,
      enabled: true,
      provider: "gitlab",
      showTimeEstimate: true,
      syncTime: true,
      baseUrl: "https://git.test",
    };
    mocks.kimai.issueToken = "token";
    mocks.linked.readSelection.mockReturnValue(issue);
    mocks.issueProvider.fetchIssueByUrl.mockResolvedValue(issue);
    mocks.issueProvider.addSpentTime.mockReturnValue(sync);
    const { rerender } = render(<TrayPopup />);
    await waitFor(() => expect(mocks.issueProvider.fetchIssueByUrl).toHaveBeenCalledTimes(1));

    mocks.active.timer = null;
    rerender(<TrayPopup />);
    await waitFor(() => expect(mocks.issueProvider.addSpentTime).toHaveBeenCalled());

    mocks.active.timer = { ...timer, id: 9, description: issue.webUrl };
    rerender(<TrayPopup />);
    expect(mocks.issueProvider.fetchIssueByUrl).toHaveBeenCalledTimes(1);
    await act(async () => finishSync());
    await waitFor(() => expect(mocks.issueProvider.fetchIssueByUrl).toHaveBeenCalledTimes(2));
  });
});
