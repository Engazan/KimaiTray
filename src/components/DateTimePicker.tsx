import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

interface DateTimePickerProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  onClose?: () => void;
  disabled?: boolean;
  className?: string;
  compact?: boolean;
  dateOnly?: boolean;
  maxDate?: string;
  buttonLabel?: string;
  buttonTitle?: string;
}

const POPUP_WIDTH = 240;
const POPUP_MARGIN = 8;
const POPUP_GAP = 4;

function pad(n: number) {
  return n.toString().padStart(2, "0");
}

export function parseTimePart(
  value: string,
  maximum: number,
): number | null {
  if (!/^\d{1,2}$/.test(value)) return null;
  const parsed = Number(value);
  return parsed >= 0 && parsed <= maximum ? parsed : null;
}

function toLocalISO(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function daysInMonth(year: number, month: number) {
  return new Date(year, month + 1, 0).getDate();
}

function startOfWeek(year: number, month: number) {
  const d = new Date(year, month, 1).getDay();
  return d === 0 ? 6 : d - 1;
}

export default function DateTimePicker({
  id,
  value,
  onChange,
  onClose,
  disabled,
  className,
  compact,
  dateOnly,
  maxDate,
  buttonLabel,
  buttonTitle,
}: DateTimePickerProps) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const [popupPos, setPopupPos] = useState({ top: 0, left: 0 });
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);

  const closePopup = useCallback(() => {
    setOpen(false);
    onClose?.();
    window.requestAnimationFrame(() =>
      (previouslyFocusedRef.current ?? buttonRef.current)?.focus(),
    );
  }, [onClose]);

  const parsed = useMemo(
    () => value ? new Date(dateOnly ? `${value}T00:00` : value) : null,
    [dateOnly, value],
  );
  const [viewYear, setViewYear] = useState(parsed?.getFullYear() ?? new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(parsed?.getMonth() ?? new Date().getMonth());
  const [hour, setHour] = useState(parsed ? pad(parsed.getHours()) : pad(new Date().getHours()));
  const [minute, setMinute] = useState(parsed ? pad(parsed.getMinutes()) : pad(new Date().getMinutes()));

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      const target = e.target as Node;
      if (ref.current?.contains(target) || popupRef.current?.contains(target)) return;
      closePopup();
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open, closePopup]);

  useEffect(() => {
    if (!open) return;
    previouslyFocusedRef.current = document.activeElement as HTMLElement | null;
    const frame = window.requestAnimationFrame(() => {
      const selected = popupRef.current?.querySelector<HTMLElement>(
        '[aria-selected="true"]',
      );
      const first = popupRef.current?.querySelector<HTMLElement>(
        "button, input",
      );
      (selected ?? first)?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  const handleDialogKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      closePopup();
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = Array.from(
      popupRef.current?.querySelectorAll<HTMLElement>(
        "button:not(:disabled), input:not(:disabled)",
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

  useEffect(() => {
    if (open && parsed) {
      setViewYear(parsed.getFullYear());
      setViewMonth(parsed.getMonth());
      setHour(pad(parsed.getHours()));
      setMinute(pad(parsed.getMinutes()));
    }
  }, [open, parsed]);

  useLayoutEffect(() => {
    if (!open) return;

    const updatePosition = () => {
      const rect = buttonRef.current?.getBoundingClientRect();
      if (!rect) return;

      const popupWidth = Math.min(POPUP_WIDTH, window.innerWidth - POPUP_MARGIN * 2);
      const popupHeight = popupRef.current?.offsetHeight ?? 320;
      const maxLeft = window.innerWidth - popupWidth - POPUP_MARGIN;
      const left = Math.min(Math.max(POPUP_MARGIN, rect.left), maxLeft);
      const belowTop = rect.bottom + POPUP_GAP;
      const aboveTop = rect.top - popupHeight - POPUP_GAP;
      const top = belowTop + popupHeight <= window.innerHeight - POPUP_MARGIN || aboveTop < POPUP_MARGIN
        ? Math.min(belowTop, window.innerHeight - popupHeight - POPUP_MARGIN)
        : aboveTop;

      setPopupPos({
        top: Math.max(POPUP_MARGIN, top),
        left,
      });
    };

    updatePosition();
    const frame = window.requestAnimationFrame(updatePosition);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, viewMonth, viewYear]);

  const locale = i18n.language || "en";

  const dayNames = useMemo(() => {
    const fmt = new Intl.DateTimeFormat(locale, { weekday: "narrow" });
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(2024, 0, i + 1); // 2024-01-01 is Monday
      return fmt.format(d);
    });
  }, [locale]);

  const monthName = useMemo(() => {
    const fmt = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" });
    return fmt.format(new Date(viewYear, viewMonth, 1));
  }, [locale, viewYear, viewMonth]);

  const days = daysInMonth(viewYear, viewMonth);
  const offset = startOfWeek(viewYear, viewMonth);

  const today = new Date();
  const todayStr = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;

  const selectedDay = parsed
    ? `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}`
    : null;

  const selectDay = (day: number) => {
    const h = parseInt(hour) || 0;
    const m = parseInt(minute) || 0;
    const d = new Date(viewYear, viewMonth, day, h, m);
    const iso = toLocalISO(d);
    onChange(dateOnly ? iso.slice(0, 10) : iso);
    if (dateOnly) closePopup();
  };

  const updateTime = (newHour: string, newMinute: string) => {
    const h = parseTimePart(newHour, 23);
    const m = parseTimePart(newMinute, 59);
    if (h === null || m === null) {
      setHour(pad(parsed?.getHours() ?? 0));
      setMinute(pad(parsed?.getMinutes() ?? 0));
      return;
    }
    setHour(pad(h));
    setMinute(pad(m));
    if (parsed) {
      const d = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate(), h, m);
      onChange(toLocalISO(d));
    }
  };

  const selectNow = () => {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setHour(pad(now.getHours()));
    setMinute(pad(now.getMinutes()));
    onChange(toLocalISO(now));
  };

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear(viewYear - 1);
    } else {
      setViewMonth(viewMonth - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear(viewYear + 1);
    } else {
      setViewMonth(viewMonth + 1);
    }
  };

  const displayValue = useMemo(() => {
    if (!parsed) return "";
    const fmt = new Intl.DateTimeFormat(locale, {
      day: "numeric",
      month: "short",
      year: "numeric",
      ...(dateOnly ? {} : { hour: "2-digit", minute: "2-digit" }),
    });
    return fmt.format(parsed);
  }, [parsed, locale, dateOnly]);

  const nextMonthStart = toLocalISO(new Date(viewYear, viewMonth + 1, 1)).slice(0, 10);

  const textSize = compact ? "text-[11px]" : "text-[13px]";
  const py = compact ? "py-1" : "py-2";

  return (
    <div ref={ref} className="relative">
      <button
        id={id}
        ref={buttonRef}
        type="button"
        onClick={() => {
          if (open) closePopup();
          else setOpen(true);
        }}
        disabled={disabled}
        title={buttonTitle}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={
          className ??
          `w-full rounded-lg border border-gray-300 dark:border-white/20 bg-white dark:bg-white/[0.08] px-3 ${py} ${textSize} text-left text-gray-700 dark:text-gray-300 disabled:opacity-40 transition-colors focus:outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)] flex items-center justify-between gap-2`
        }
      >
        <span className={parsed ? "" : "text-gray-400 dark:text-gray-500"}>
          {buttonLabel ?? (displayValue || "—")}
        </span>
        <svg className="h-3.5 w-3.5 text-gray-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
        </svg>
      </button>

      {open && createPortal((
        <div
          ref={popupRef}
          role="dialog"
          aria-modal="true"
          aria-label={monthName}
          onKeyDown={handleDialogKeyDown}
          className="fixed z-[9999] w-[15rem] max-w-[calc(100vw-1rem)] rounded-xl border border-gray-200 dark:border-white/15 bg-white dark:bg-gray-800 shadow-xl shadow-black/10 dark:shadow-black/30 overflow-hidden"
          style={{ top: popupPos.top, left: popupPos.left }}
        >
          {/* Month nav */}
          <div className="flex items-center justify-between px-3 py-2 border-b border-gray-100 dark:border-white/10">
            <button
              type="button"
              onClick={prevMonth}
              aria-label={t("common.previousMonth")}
              className="p-1 rounded-md hover:bg-gray-100 dark:hover:bg-white/10 text-gray-500 dark:text-gray-400 transition-colors"
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
              </svg>
            </button>
            <span className="text-[12px] font-semibold text-gray-700 dark:text-gray-200 capitalize">
              {monthName}
            </span>
            <button
              type="button"
              onClick={nextMonth}
              disabled={maxDate !== undefined && nextMonthStart > maxDate}
              aria-label={t("common.nextMonth")}
              className="p-1 rounded-md enabled:hover:bg-gray-100 dark:enabled:hover:bg-white/10 text-gray-500 dark:text-gray-400 transition-colors disabled:opacity-40"
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
              </svg>
            </button>
          </div>

          {/* Day headers */}
          <div className="grid grid-cols-7 gap-y-1 px-2 pt-2">
            {dayNames.map((d, i) => (
              <div key={i} className="text-center text-[9px] font-medium text-gray-400 dark:text-gray-500 pb-1">
                {d}
              </div>
            ))}
          </div>

          {/* Calendar grid */}
          <div className="grid grid-cols-7 gap-y-1 px-2 pb-2">
            {Array.from({ length: offset }, (_, i) => (
              <div key={`e-${i}`} />
            ))}
            {Array.from({ length: days }, (_, i) => {
              const day = i + 1;
              const dateStr = `${viewYear}-${pad(viewMonth + 1)}-${pad(day)}`;
              const isToday = dateStr === todayStr;
              const isSelected = dateStr === selectedDay;
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => selectDay(day)}
                  disabled={maxDate !== undefined && dateStr > maxDate}
                  aria-selected={isSelected}
                  aria-current={isToday ? "date" : undefined}
                  className={`h-7 w-7 mx-auto rounded-full text-[11px] font-medium transition-colors disabled:opacity-40
                    ${isSelected
                      ? "bg-[var(--accent)] text-white"
                      : isToday
                        ? "bg-[var(--accent)]/15 text-[var(--accent)] font-semibold"
                        : "text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/10"
                    }`}
                >
                  {day}
                </button>
              );
            })}
          </div>

          {!dateOnly && (
            <div className="flex items-center gap-2 px-3 py-2 border-t border-gray-100 dark:border-white/10">
              <svg className="h-3.5 w-3.5 text-gray-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <input
                type="text"
                inputMode="numeric"
                maxLength={2}
                value={hour}
                onChange={(e) => {
                  const v = e.target.value.replace(/\D/g, "").slice(0, 2);
                  setHour(v);
                }}
                onBlur={() => updateTime(hour, minute)}
                className="w-8 text-center text-[12px] font-mono rounded-md border border-gray-200 dark:border-white/15 bg-gray-50 dark:bg-white/[0.06] py-1 text-gray-700 dark:text-gray-300 focus:outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)]"
              />
              <span className="text-[12px] font-semibold text-gray-400">:</span>
              <input
                type="text"
                inputMode="numeric"
                maxLength={2}
                value={minute}
                onChange={(e) => {
                  const v = e.target.value.replace(/\D/g, "").slice(0, 2);
                  setMinute(v);
                }}
                onBlur={() => updateTime(hour, minute)}
                className="w-8 text-center text-[12px] font-mono rounded-md border border-gray-200 dark:border-white/15 bg-gray-50 dark:bg-white/[0.06] py-1 text-gray-700 dark:text-gray-300 focus:outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)]"
              />
              <button
                type="button"
                onClick={selectNow}
                className="ml-auto text-[10px] font-semibold text-[var(--accent)] hover:text-[var(--accent-hover)] transition-colors"
              >
                {t("common.now")}
              </button>
            </div>
          )}
        </div>
      ), document.body)}
    </div>
  );
}
