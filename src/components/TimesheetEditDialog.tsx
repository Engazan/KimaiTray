import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { KimaiApiError, type KimaiClient } from "../api/kimaiClient";
import { getProjects } from "../api/projectApi";
import { getActivities } from "../api/activityApi";
import type { TodayEntry } from "../types";
import type { EditTimesheetPayload } from "../hooks/useEditTimesheet";
import {
  customInputLabel,
  customInputPlaceholder,
  isValidCustomInputValue,
  type PluginCustomInputDefinition,
} from "../plugins/customInputs";
import { parseKimaiDate, toKimaiLocal } from "../utils/time";
import {
  buildTimesheetTimeUpdate,
  effectiveTime,
  endFromDuration,
  formatDurationInput,
  initialTimesheetTimeDraft,
  type TimesheetTimeEditError,
} from "../utils/timesheetTimeEdit";
import DateTimePicker from "./DateTimePicker";
import SearchableSelect from "./SearchableSelect";

interface Assignment {
  projectId: number;
  activityId: number | null;
}

function AssignmentFields({ client, entry, assignment, onChange, disabled }: {
  client: KimaiClient;
  entry: TodayEntry;
  assignment: Assignment;
  onChange: (assignment: Assignment) => void;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const id = useId();
  const projects = useQuery({
    queryKey: ["projects", client.cacheScope],
    queryFn: () => getProjects(client),
    staleTime: 5 * 60 * 1000,
  });
  const activities = useQuery({
    queryKey: ["activities", client.cacheScope],
    queryFn: () => getActivities(client),
    staleTime: 5 * 60 * 1000,
  });
  const allowsGlobalActivities = (projectId: number) =>
    projects.data?.find((project) => project.id === projectId)?.globalActivities !== false;
  const projectOptions = (projects.data ?? [])
    .filter((project) => project.visible !== false || project.id === entry.projectId)
    .map((project) => ({ value: project.id, label: project.name, color: project["color-safe"] || project.color }));
  if (!projectOptions.some((option) => option.value === entry.projectId)) {
    projectOptions.unshift({ value: entry.projectId, label: entry.project, color: entry.projectColor });
  }
  const activityOptions = (activities.data ?? [])
    .filter((activity) =>
      (activity.visible !== false || activity.id === entry.activityId && assignment.projectId === entry.projectId) &&
      (activity.project === assignment.projectId ||
        activity.project === null && allowsGlobalActivities(assignment.projectId)))
    .map((activity) => ({ value: activity.id, label: activity.name, color: activity["color-safe"] || activity.color }));
  if (assignment.projectId === entry.projectId && !activityOptions.some((option) => option.value === entry.activityId)) {
    activityOptions.unshift({ value: entry.activityId, label: entry.activity, color: entry.activityColor });
  }

  const changeProject = (projectId: number | null) => {
    if (projectId !== null && projectId !== assignment.projectId) {
      const activity = activities.data?.find(({ id }) => id === assignment.activityId);
      onChange({
        projectId,
        activityId: activity && activity.visible !== false && (activity.project === projectId ||
          activity.project === null && allowsGlobalActivities(projectId))
          ? activity.id
          : null,
      });
    }
  };
  const labelClass = "mb-1 block text-[10px] font-medium uppercase tracking-wide text-gray-400 dark:text-gray-500";

  return (
    <>
      <div>
        <label htmlFor={`${id}-project`} className={labelClass}>{t("newTask.project")}</label>
        <SearchableSelect
          id={`${id}-project`}
          options={projectOptions}
          value={assignment.projectId}
          onChange={changeProject}
          placeholder={t("newTask.selectProject")}
          disabled={disabled || projects.isLoading || activities.isLoading}
          wrapOptions
        />
      </div>
      <div>
        <label htmlFor={`${id}-activity`} className={labelClass}>{t("newTask.activity")}</label>
        <SearchableSelect
          id={`${id}-activity`}
          options={activityOptions}
          value={assignment.activityId}
          onChange={(activityId) => onChange({ ...assignment, activityId })}
          placeholder={t("newTask.selectActivity")}
          disabled={disabled || activities.isLoading}
          wrapOptions
        />
      </div>
      {(projects.isError || activities.isError) && (
        <div role="status" className="flex items-center justify-between gap-2 text-[10px] text-gray-500 dark:text-gray-400">
          <span>{t("today.assignmentLoadError")}</span>
          <button
            type="button"
            className="focus-ring rounded text-[var(--accent)] hover:underline"
            onClick={() => {
              if (projects.isError) void projects.refetch();
              if (activities.isError) void activities.refetch();
            }}
          >
            {t("common.retry")}
          </button>
        </div>
      )}
    </>
  );
}

interface TimesheetEditDialogProps {
  client?: KimaiClient | null;
  entry: TodayEntry;
  customInputs?: readonly PluginCustomInputDefinition[];
  onSave: (id: number, payload: EditTimesheetPayload) => Promise<unknown>;
  onClose: () => void;
}

const EMPTY_CUSTOM_INPUTS: readonly PluginCustomInputDefinition[] = [];

function validationMessage(
  error: TimesheetTimeEditError,
  t: ReturnType<typeof useTranslation>["t"],
): string {
  return error === "endBeforeBegin"
    ? t("today.endBeforeBegin")
    : t("timer.invalidTime");
}

function apiErrorMessage(
  error: unknown,
  t: ReturnType<typeof useTranslation>["t"],
): string {
  if (error instanceof KimaiApiError && error.code === "forbidden") {
    return t("today.editForbidden");
  }
  if (error instanceof KimaiApiError && error.code === "unauthorized") {
    return t("errors.unauthorized");
  }
  return error instanceof Error && error.message
    ? error.message
    : t("today.editFailed");
}

export default function TimesheetEditDialog({
  client,
  entry,
  customInputs = EMPTY_CUSTOM_INPUTS,
  onSave,
  onClose,
}: TimesheetEditDialogProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const beginId = useId();
  const endId = useId();
  const durationId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const isSavingRef = useRef(false);
  const initial = useMemo(() => initialTimesheetTimeDraft(entry), [entry]);
  const [begin, setBegin] = useState(initial.begin);
  const [manualEnd, setEnd] = useState(initial.end);
  const [durationDraft, setDurationDraft] = useState<string | null>(null);
  const [description, setDescription] = useState(entry.description);
  const [assignment, setAssignment] = useState<Assignment>({
    projectId: entry.projectId,
    activityId: entry.activityId,
  });
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const initialMetadata = useMemo(
    () => Object.fromEntries(customInputs.map((input) => [input.metadataName, entry.metadata?.[input.metadataName] ?? ""])),
    [customInputs, entry.metadata],
  );
  const [metadata, setMetadata] = useState<Record<string, string>>(initialMetadata);

  useEffect(() => {
    isSavingRef.current = isSaving;
  }, [isSaving]);

  useEffect(() => {
    setBegin(initial.begin);
    setEnd(initial.end);
    setDurationDraft(null);
    setDescription(entry.description);
    setAssignment({ projectId: entry.projectId, activityId: entry.activityId });
    setError(null);
    setIsSaving(false);
    setMetadata(initialMetadata);
  }, [entry.id, entry.description, entry.projectId, entry.activityId, initial.begin, initial.end, initialMetadata]);

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.key === "Escape") {
        event.preventDefault();
        if (!isSavingRef.current) onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = Array.from(
        dialogRef.current?.querySelectorAll<HTMLElement>(
          "button:not(:disabled), input:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex='-1'])",
        ) ?? [],
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      window.requestAnimationFrame(() => previouslyFocused?.focus());
    };
  }, [onClose]);

  const changedMetadata = Object.fromEntries(
    customInputs.flatMap((input) => {
      const before = initialMetadata[input.metadataName] ?? "";
      const after = metadata[input.metadataName] ?? "";
      return before === after ? [] : [[input.metadataName, after]];
    }),
  );
  const metadataValid = customInputs.every((input) =>
    isValidCustomInputValue(input, metadata[input.metadataName] ?? ""),
  );
  const projectChanged = assignment.projectId !== entry.projectId;
  const { activityId } = assignment;
  const beginDate = effectiveTime(begin, entry.beginIso);
  const calculatedEnd = durationDraft === null ? null : endFromDuration(beginDate, durationDraft);
  const durationInvalid = durationDraft !== null && calculatedEnd === null;
  const end = calculatedEnd && entry.endIso && calculatedEnd === toKimaiLocal(parseKimaiDate(entry.endIso))
    ? initial.end
    : calculatedEnd ?? manualEnd;
  const endDate = effectiveTime(end, entry.endIso);
  const duration = formatDurationInput(Math.floor((endDate.getTime() - beginDate.getTime()) / 1000));
  const changed =
    begin !== initial.begin ||
    end !== initial.end ||
    description !== entry.description ||
    projectChanged ||
    activityId !== entry.activityId ||
    Object.keys(changedMetadata).length > 0;
  const updateBegin = (value: string) => {
    setEnd(end);
    setDurationDraft(null);
    setBegin(value);
    setError(null);
  };
  const updateEnd = (value: string) => {
    setDurationDraft(null);
    setEnd(value);
    setError(null);
  };

  const submit = async (activityId: number) => {
    const result = buildTimesheetTimeUpdate(entry, begin, end);
    if (!result.ok) {
      setError(validationMessage(result.error, t));
      return;
    }

    setError(null);
    setIsSaving(true);
    try {
      await onSave(entry.id, {
        ...result.payload,
        ...(projectChanged ? { project: assignment.projectId } : {}),
        ...(projectChanged || activityId !== entry.activityId ? { activity: activityId } : {}),
        ...(description !== entry.description ? { description } : {}),
        ...(Object.keys(changedMetadata).length > 0
          ? { metadata: changedMetadata }
          : {}),
      });
      onClose();
    } catch (saveError) {
      setError(apiErrorMessage(saveError, t));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/45 p-3 backdrop-blur-sm">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex max-h-full w-full max-w-[330px] flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-2xl dark:border-gray-700 dark:bg-[#202020]"
      >
        <header className="flex shrink-0 items-start gap-3 border-b border-gray-100 px-4 py-3 dark:border-gray-800">
          <div className="min-w-0 flex-1">
            <h2
              id={titleId}
              className="text-[14px] font-semibold text-gray-900 dark:text-gray-100"
            >
              {t("today.editEntry")}
            </h2>
            <p className="mt-0.5 truncate text-[11px] text-gray-500 dark:text-gray-400">
              {entry.project} · {entry.activity}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            aria-label={t("common.cancel")}
            className="rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)] disabled:opacity-40 dark:hover:bg-gray-800 dark:hover:text-gray-200"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </header>

        <div className="min-h-0 space-y-3 overflow-y-auto px-4 py-3">
          {client && !entry.isRunning && (
            <AssignmentFields
              client={client}
              entry={entry}
              assignment={assignment}
              onChange={(nextAssignment) => {
                setAssignment(nextAssignment);
                setError(null);
              }}
              disabled={isSaving}
            />
          )}
          <div>
            <label
              htmlFor={beginId}
              className="mb-1 block text-[10px] font-medium uppercase tracking-wide text-gray-400 dark:text-gray-500"
            >
              {t("today.startTime")}
            </label>
            <DateTimePicker
              id={beginId}
              value={begin}
              onChange={updateBegin}
              disabled={isSaving}
            />
          </div>

          {customInputs.map((input) => {
            const label = customInputLabel(input, t);
            const placeholder = customInputPlaceholder(input, t);
            const value = metadata[input.metadataName] ?? "";
            const valid = isValidCustomInputValue(input, value);
            return (
              <div key={input.id}>
                <label
                  htmlFor={`${titleId}-${input.id}`}
                  className="mb-1 block text-[10px] font-medium uppercase tracking-wide text-gray-400 dark:text-gray-500"
                >
                  {label}{input.required ? " *" : ""}
                </label>
                <input
                  id={`${titleId}-${input.id}`}
                  type={input.type === "url" ? "url" : "text"}
                  value={value}
                  required={input.required}
                  aria-invalid={!valid || undefined}
                  disabled={isSaving}
                  placeholder={placeholder}
                  onChange={(event) =>
                    setMetadata((current) => ({
                      ...current,
                      [input.metadataName]: event.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-[12px] text-gray-700 focus:border-[var(--accent)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)] dark:border-white/20 dark:bg-white/[0.08] dark:text-gray-300"
                />
                {!valid && (
                  <p className="mt-1 text-[10px] text-red-500">
                    {value === "" ? t("customFields.requiredError") : t("customFields.invalidUrl")}
                  </p>
                )}
              </div>
            );
          })}
          <div>
            <label
              htmlFor={endId}
              className="mb-1 block text-[10px] font-medium uppercase tracking-wide text-gray-400 dark:text-gray-500"
            >
              {t("today.endTime")}
            </label>
            <DateTimePicker
              id={endId}
              value={end}
              onChange={updateEnd}
              disabled={isSaving}
            />
          </div>

          <div className="flex items-center justify-between gap-2 rounded-lg bg-gray-50 px-3 py-2 dark:bg-gray-800/60">
            <label htmlFor={durationId} className="text-[11px] text-gray-500 dark:text-gray-400">
              {t("today.duration")}
            </label>
            <span id={`${durationId}-hint`} className={durationInvalid ? "text-[11px] text-red-500" : "text-[11px] text-gray-500 dark:text-gray-400"}>
              1:30 = 90 min
            </span>
            <input
              id={durationId}
              aria-describedby={`${durationId}-hint`}
              aria-invalid={durationInvalid}
              disabled={isSaving || !entry.endIso || !Number.isFinite(beginDate.getTime())}
              value={durationDraft ?? duration}
              placeholder="H:MM"
              onFocus={(event) => event.target.select()}
              onChange={(event) => {
                setDurationDraft(event.target.value);
                setError(null);
              }}
              onBlur={() => {
                if (calculatedEnd) updateEnd(end);
              }}
              className="focus-ring w-24 rounded-md border border-gray-300 bg-white px-2 py-1 text-right text-[12px] font-medium tabular-nums text-gray-700 dark:border-white/20 dark:bg-white/[0.08] dark:text-gray-200 aria-invalid:border-red-500"
            />
          </div>

          <div>
            <label
              htmlFor={descriptionId}
              className="mb-1 block text-[10px] font-medium uppercase tracking-wide text-gray-400 dark:text-gray-500"
            >
              {t("newTask.description")}
            </label>
            <textarea
              id={descriptionId}
              value={description}
              onChange={(event) => {
                setDescription(event.target.value);
                setError(null);
              }}
              disabled={isSaving}
              placeholder={t("newTask.optionalNote")}
              rows={3}
              className="w-full resize-y rounded-lg border border-gray-300 bg-white px-3 py-2 text-[12px] leading-snug text-gray-700 focus:border-[var(--accent)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)] dark:border-white/20 dark:bg-white/[0.08] dark:text-gray-300"
            />
          </div>

          <p className="text-[10px] leading-4 text-gray-400 dark:text-gray-500">
            {t("today.editRestrictionsHint")}
          </p>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] leading-4 text-red-600 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400"
            >
              {error}
            </div>
          )}
        </div>

        <footer className="flex shrink-0 justify-end gap-2 border-t border-gray-100 px-4 py-3 dark:border-gray-800">
          <button
            ref={cancelRef}
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="rounded-md px-3 py-1.5 text-[11px] font-medium text-gray-500 hover:bg-gray-100 focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)] disabled:opacity-40 dark:text-gray-400 dark:hover:bg-gray-800"
          >
            {t("common.cancel")}
          </button>
          <button
            type="button"
            onClick={activityId === null ? undefined : () => void submit(activityId)}
            disabled={!changed || durationInvalid || !metadataValid || activityId === null || isSaving}
            className="rounded-md bg-[var(--accent)] px-3.5 py-1.5 text-[11px] font-medium text-white hover:bg-[var(--accent-hover)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 disabled:opacity-40 dark:ring-offset-[#202020]"
          >
            {isSaving ? t("common.saving") : t("common.save")}
          </button>
        </footer>
      </div>
    </div>
  );
}
