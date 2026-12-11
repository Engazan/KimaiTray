import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { createKimaiClient, type KimaiClient } from "../api/kimaiClient";
import { getConnectionToken } from "../api/connectionTokenStore";
import {
  loadSettings,
  onSettingsChange,
  patchSettings,
  defaultFeatureSettings,
  defaultPluginSettings,
} from "../settings/service";
import type {
  SavedConnection,
  ColorMode,
  FeatureSettings,
  PluginSettings,
  TimesheetCustomFieldDefinition,
} from "../types";
import type { IssueIntegrationSettings } from "../integrations/issues/types";
import { getIssueToken } from "../integrations/issues/issueTokenStore";
import { LatestRequest } from "../utils/latestRequest";
import { DESCRIPTION_INPUT_TARGET } from "../plugins/customInputs";

interface IdleSettings {
  enableIdleDetection: boolean;
  idleThresholdMinutes: number;
  idleAction: "ask" | "stop" | "discard" | "continue";
  showIdleNotification: boolean;
  stopTimerOnScreensaver: boolean;
  stopTimerOnScreenLock: boolean;
  stopTimerOnSleep: boolean;
}

interface TimerReminderSettings {
  enabled: boolean;
  thresholdMinutes: number;
}

interface TraySettings {
  showElapsedInTray: boolean;
  showTaskNameInTray: boolean;
  menuBarLabelStyle: "timer" | "project" | "activity" | "hidden";
  showSecondsInTimer: boolean;
}

interface ShortcutSettings {
  shortcutTogglePopup: string;
  shortcutStartStopTimer: string;
  shortcutNewTask: string;
  shortcutPauseResume: string;
  shortcutContinueLastTask: string;
  shortcutEditNote: string;
  shortcutOpenKimai: string;
  shortcutOpenSettings: string;
}

type PopupLayout = "classic" | "focus" | "taskbar" | "timeline";

interface UseKimaiClientResult {
  client: KimaiClient | null;
  settingsReady: boolean;
  isConfigured: boolean;
  refreshInterval: number;
  baseUrl: string;
  openKimaiInBrowser: boolean;
  idleSettings: IdleSettings;
  timerReminderSettings: TimerReminderSettings;
  traySettings: TraySettings;
  shortcutSettings: ShortcutSettings;
  featureFlags: FeatureSettings;
  pluginFlags: PluginSettings;
  timesheetCustomFields: TimesheetCustomFieldDefinition[];
  autoUpdate: boolean;
  popupLayout: PopupLayout;
  colorMode: ColorMode;
  displayMode: "tray" | "detached";
  connections: SavedConnection[];
  activeConnectionId: string;
  switchConnection: (id: string) => Promise<void>;
  issueIntegration: IssueIntegrationSettings;
  issueToken: string | null;
}

const defaultIdleSettings: IdleSettings = {
  enableIdleDetection: false,
  idleThresholdMinutes: 5,
  idleAction: "ask",
  showIdleNotification: true,
  stopTimerOnScreensaver: false,
  stopTimerOnScreenLock: false,
  stopTimerOnSleep: false,
};

const defaultTimerReminderSettings: TimerReminderSettings = {
  enabled: false,
  thresholdMinutes: 15,
};

const defaultTraySettings: TraySettings = {
  showElapsedInTray: true,
  showTaskNameInTray: false,
  menuBarLabelStyle: "timer",
  showSecondsInTimer: true,
};

const defaultShortcutSettings: ShortcutSettings = {
  shortcutTogglePopup: "",
  shortcutStartStopTimer: "",
  shortcutNewTask: "",
  shortcutPauseResume: "",
  shortcutContinueLastTask: "",
  shortcutEditNote: "",
  shortcutOpenKimai: "",
  shortcutOpenSettings: "",
};

export function useKimaiClient(): UseKimaiClientResult {
  const [baseUrl, setBaseUrl] = useState("");
  const [token, setToken] = useState("");
  const [refreshInterval, setRefreshInterval] = useState(60);
  const [openKimaiInBrowser, setOpenKimaiInBrowser] = useState(true);
  const [ready, setReady] = useState(false);
  const [connections, setConnections] = useState<SavedConnection[]>([]);
  const [activeConnectionId, setActiveConnectionId] = useState("");
  const [idleSettings, setIdleSettings] =
    useState<IdleSettings>(defaultIdleSettings);
  const [timerReminderSettings, setTimerReminderSettings] =
    useState<TimerReminderSettings>(defaultTimerReminderSettings);
  const [traySettings, setTraySettings] =
    useState<TraySettings>(defaultTraySettings);
  const [autoUpdate, setAutoUpdate] = useState(true);
  const [popupLayout, setPopupLayout] = useState<PopupLayout>("classic");
  const [colorMode, setColorMode] = useState<ColorMode>("kimai");
  const [displayMode, setDisplayMode] = useState<"tray" | "detached">("tray");
  const [featureFlags, setFeatureFlags] =
    useState<FeatureSettings>(defaultFeatureSettings);
  const [pluginFlags, setPluginFlags] =
    useState<PluginSettings>(defaultPluginSettings);
  const [timesheetCustomFields, setTimesheetCustomFields] = useState<
    TimesheetCustomFieldDefinition[]
  >([]);
  const [shortcutSettings, setShortcutSettings] =
    useState<ShortcutSettings>(defaultShortcutSettings);
  const [issueIntegration, setIssueIntegration] =
    useState<IssueIntegrationSettings>({
      enabled: false,
      provider: "gitlab",
      baseUrl: "",
      apiBaseUrl: "",
      projectPathOrRepo: "",
      defaultState: "opened",
      assigneeOnly: false,
      syncTime: false,
      autoInsertUrl: false,
      autoInsertUrlTarget: DESCRIPTION_INPUT_TARGET,
      showTimeEstimate: true,
      filterLabels: [],
      filterLabelsMode: "include",
    });
  const [issueToken, setIssueToken] = useState<string | null>(null);

  const baseUrlRef = useRef("");
  const activeIdRef = useRef("");
  const readyRef = useRef(false);
  const settingsRequestsRef = useRef(new LatestRequest());

  const applySettings = useCallback(async (s: Awaited<ReturnType<typeof loadSettings>>) => {
    const generation = settingsRequestsRef.current.begin();
    const nextConnId = s.activeConnectionId ?? "";
    const urlChanged = s.kimaiUrl !== baseUrlRef.current;
    const connChanged = nextConnId !== activeIdRef.current;
    const connectionChanged = urlChanged || connChanged;

    // Focus/show events reload settings as a fallback. Keep the current UI
    // usable while that routine refresh is in flight; otherwise opening the
    // tray popup briefly replaces the timer with the loading state.
    // A real connection change still needs the loading state because its
    // credentials and query cache must be isolated from the previous one.
    if (!readyRef.current || connectionChanged) {
      readyRef.current = false;
      setReady(false);
    }
    baseUrlRef.current = s.kimaiUrl;
    activeIdRef.current = nextConnId;

    // Clear the token when switching connection (even to the same server URL)
    // so the client turns null until the new connection's token loads — this
    // avoids a fetch with the previous connection's token under the new key.
    if (connectionChanged) {
      setToken("");
      setIssueToken(null);
    }
    setBaseUrl(s.kimaiUrl);
    setConnections(s.connections ?? []);
    setActiveConnectionId(s.activeConnectionId ?? "");
    setRefreshInterval(s.refreshInterval);
    setOpenKimaiInBrowser(s.openKimaiInBrowser);
    setIdleSettings({
      enableIdleDetection: s.enableIdleDetection,
      idleThresholdMinutes: s.idleThresholdMinutes,
      idleAction: s.idleAction,
      showIdleNotification: s.showIdleNotification,
      stopTimerOnScreensaver: s.stopTimerOnScreensaver,
      stopTimerOnScreenLock: s.stopTimerOnScreenLock,
      stopTimerOnSleep: s.stopTimerOnSleep,
    });
    setTimerReminderSettings({
      enabled: s.enableNoTimerReminder,
      thresholdMinutes: s.noTimerReminderMinutes,
    });
    setTraySettings({
      showElapsedInTray: s.showElapsedInTray,
      showTaskNameInTray: s.showTaskNameInTray,
      menuBarLabelStyle: s.menuBarLabelStyle,
      showSecondsInTimer: s.showSecondsInTimer,
    });
    setShortcutSettings({
      shortcutTogglePopup: s.shortcutTogglePopup,
      shortcutStartStopTimer: s.shortcutStartStopTimer,
      shortcutNewTask: s.shortcutNewTask,
      shortcutPauseResume: s.shortcutPauseResume,
      shortcutContinueLastTask: s.shortcutContinueLastTask,
      shortcutEditNote: s.shortcutEditNote,
      shortcutOpenKimai: s.shortcutOpenKimai,
      shortcutOpenSettings: s.shortcutOpenSettings,
    });
    setAutoUpdate(s.autoUpdate);
    setPopupLayout(s.popupLayout ?? "classic");
    setColorMode(s.colorMode ?? "kimai");
    setDisplayMode(s.displayMode ?? "tray");
    const connId = nextConnId;
    setFeatureFlags({
      ...defaultFeatureSettings,
      ...((s.features ?? {})[connId] ?? {}),
    });
    setPluginFlags({
      ...defaultPluginSettings,
      ...((s.plugins ?? {})[connId] ?? {}),
    });
    setTimesheetCustomFields((s.timesheetCustomFields ?? {})[connId] ?? []);
    const issueConfig = (s.issueIntegrations ?? {})[connId] ?? {
      enabled: false,
      provider: "gitlab" as const,
      baseUrl: "",
      apiBaseUrl: "",
      projectPathOrRepo: "",
      defaultState: "opened" as const,
      assigneeOnly: false,
    };
    setIssueIntegration(issueConfig);
    if (issueConfig.enabled && connId) {
      // Never pair a newly selected integration with the previous connection's
      // credential while the secure lookup is still pending.
      setIssueToken(null);
      try {
        const it = await getIssueToken(connId);
        if (!settingsRequestsRef.current.isCurrent(generation)) return;
        setIssueToken(it);
      } catch {
        if (!settingsRequestsRef.current.isCurrent(generation)) return;
        setIssueToken(null);
      }
    } else {
      setIssueToken(null);
    }
    if (s.kimaiUrl || connId) {
      try {
        const t = await getConnectionToken(connId, s.kimaiUrl);
        if (!settingsRequestsRef.current.isCurrent(generation)) return;
        setToken(t ?? "");
      } catch {
        if (!settingsRequestsRef.current.isCurrent(generation)) return;
        setToken("");
      }
    } else {
      setToken("");
    }
    readyRef.current = true;
    setReady(true);
  }, []);

  const load = useCallback(async () => {
    const s = await loadSettings();
    await applySettings(s);
  }, [applySettings]);

  useEffect(() => {
    load();
  }, [load]);

  // React to cross-window store changes immediately
  useEffect(() => {
    const cleanup = onSettingsChange((s) => { applySettings(s); });
    return () => { cleanup.then((fn) => fn()); };
  }, [applySettings]);

  // Also reload on focus/show as fallback
  useEffect(() => {
    const win = getCurrentWindow();
    const unlistenFocus = win.onFocusChanged(({ payload }) => {
      if (payload) load();
    });
    const unlistenShow = win.listen("tauri://window-show", () => {
      load();
    });
    return () => {
      unlistenFocus.then((fn) => fn());
      unlistenShow.then((fn) => fn());
    };
  }, [load]);

  const switchConnection = useCallback(async (id: string) => {
    const generation = settingsRequestsRef.current.begin();
    try {
      const s = await loadSettings();
      if (!settingsRequestsRef.current.isCurrent(generation)) return;
      const conn = s.connections.find((c) => c.id === id);
      if (!conn || id === s.activeConnectionId) return;

      const persisted = await patchSettings({
        activeConnectionId: id,
        kimaiUrl: conn.url,
      });
      if (!settingsRequestsRef.current.isCurrent(generation)) return;

      await applySettings(persisted);
    } catch {
      // Keep the previously persisted session active when switching fails.
    }
  }, [applySettings]);

  const client = useMemo(() => {
    if (!baseUrl || !token) return null;
    return createKimaiClient(baseUrl, token, activeConnectionId);
  }, [baseUrl, token, activeConnectionId]);

  return {
    client,
    settingsReady: ready,
    isConfigured: ready && !!baseUrl && !!token,
    refreshInterval,
    baseUrl,
    openKimaiInBrowser,
    idleSettings,
    timerReminderSettings,
    traySettings,
    shortcutSettings,
    featureFlags,
    pluginFlags,
    timesheetCustomFields,
    autoUpdate,
    popupLayout,
    colorMode,
    displayMode,
    connections,
    activeConnectionId,
    switchConnection,
    issueIntegration,
    issueToken,
  };
}
