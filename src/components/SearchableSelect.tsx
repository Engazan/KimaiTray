import { Fragment, useState, useRef, useEffect, useMemo, useCallback, useId } from "react";
import { useTranslation } from "react-i18next";
import { normalizeSearchText } from "../utils/searchText";

type OptionValue = string | number;

interface Option<T extends OptionValue> {
  value: T;
  label: string;
  /** Optional swatch shown as a leading dot (e.g. Kimai project/activity color). */
  color?: string | null;
  /** Options in adjacent sections are separated by a horizontal divider. */
  section?: string;
  /** Visual heading shown above the first option in this section. */
  sectionLabel?: string;
}

/** Leading color swatch. Renders a faint ring placeholder to keep labels aligned
 *  when the option carries no color but its siblings do. */
function Dot({ color }: { color?: string | null }) {
  return (
    <span
      className="h-2 w-2 shrink-0 rounded-full"
      style={
        color
          ? { backgroundColor: color }
          : { boxShadow: "inset 0 0 0 1px rgba(128,128,128,0.3)" }
      }
    />
  );
}

interface SearchableSelectProps<T extends OptionValue> {
  id?: string;
  options: Option<T>[];
  value: T | null;
  onChange: (value: T | null) => void;
  placeholder: string;
  disabled?: boolean;
  allowEmpty?: boolean;
  emptyLabel?: string;
  wrapOptions?: boolean;
  /** Opens the search input whenever this value changes to a positive number. */
  focusRequest?: number;
}

export default function SearchableSelect<T extends OptionValue>({
  id: controlId,
  options,
  value,
  onChange,
  placeholder,
  disabled,
  allowEmpty,
  emptyLabel,
  wrapOptions,
  focusRequest = 0,
}: SearchableSelectProps<T>) {
  const { t } = useTranslation();
  const generatedId = useId();
  const id = controlId ?? generatedId;
  const listId = `${id}-listbox`;
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [highlightIndex, setHighlightIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const handledFocusRequestRef = useRef(0);

  const selected = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value],
  );
  const selectedLabel = selected?.label ?? null;
  const hasColors = useMemo(
    () => options.some((o) => o.color != null),
    [options],
  );

  const filtered = useMemo(() => {
    if (!search) return options;
    const q = normalizeSearchText(search);
    return options.filter((o) => normalizeSearchText(o.label).includes(q));
  }, [options, search]);
  const totalItems = filtered.length + (allowEmpty ? 1 : 0);

  useEffect(() => {
    setHighlightIndex(0);
  }, [search]);

  useEffect(() => {
    setHighlightIndex((index) =>
      totalItems === 0 ? 0 : Math.min(index, totalItems - 1),
    );
  }, [totalItems]);

  useEffect(() => {
    if (!open) return;
    const handle = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
        setSearch("");
      }
    };
    document.addEventListener("mousedown", handle);
    return () => document.removeEventListener("mousedown", handle);
  }, [open]);

  useEffect(() => {
    if (open && inputRef.current) {
      inputRef.current.focus();
    }
  }, [open]);

  useEffect(() => {
    if (
      disabled ||
      focusRequest <= 0 ||
      handledFocusRequestRef.current === focusRequest
    ) {
      return;
    }
    handledFocusRequestRef.current = focusRequest;
    setOpen(true);
  }, [disabled, focusRequest]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const el = document.getElementById(`${id}-option-${highlightIndex}`);
    el?.scrollIntoView({ block: "nearest" });
  }, [highlightIndex, id, open]);

  const select = useCallback(
    (val: T | null) => {
      onChange(val);
      setOpen(false);
      setSearch("");
      triggerRef.current?.focus();
    },
    [onChange],
  );

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (totalItems === 0 && e.key !== "Escape") return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightIndex((i) => (i + 1) % totalItems);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightIndex((i) => (i - 1 + totalItems) % totalItems);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (allowEmpty && highlightIndex === 0) {
        select(null);
      } else {
        const idx = allowEmpty ? highlightIndex - 1 : highlightIndex;
        if (filtered[idx]) select(filtered[idx].value);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      // Keep Escape from bubbling to the parent's global handler (which would
      // cancel the whole new-timer form). While the dropdown is open, Escape
      // should only close the dropdown.
      e.stopPropagation();
      setOpen(false);
      setSearch("");
      triggerRef.current?.focus();
    }
  };

  const displayText = selectedLabel ?? placeholder;
  const hasValue = value !== null;

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        onClick={() => {
          if (!disabled) setOpen(!open);
        }}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        className="w-full rounded-lg border border-gray-300 dark:border-white/20 bg-white dark:bg-white/[0.08] px-3 py-2 text-[13px] text-left focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)] focus:outline-none disabled:opacity-40 transition-colors flex items-center justify-between gap-2"
      >
        <span className="flex items-center gap-2 min-w-0">
          {hasValue && selected?.color && <Dot color={selected.color} />}
          <span
            title={selectedLabel ?? undefined}
            className={`truncate ${
              hasValue
                ? "text-gray-700 dark:text-gray-300"
                : "text-gray-400 dark:text-gray-500"
            }`}
          >
            {displayText}
          </span>
        </span>
        <svg
          className={`h-3 w-3 shrink-0 text-gray-400 dark:text-gray-500 transition-transform ${open ? "rotate-180" : ""}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2.5}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M19.5 8.25l-7.5 7.5-7.5-7.5"
          />
        </svg>
      </button>

      {open && (
        <div className="absolute z-50 mt-1 w-full rounded-lg border border-gray-200 dark:border-white/15 bg-white dark:bg-[#2a2a2e] shadow-lg overflow-hidden">
          <div className="p-1.5 border-b border-gray-100 dark:border-white/[0.06]">
            <input
              ref={inputRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={handleKeyDown}
              role="combobox"
              aria-expanded={open}
              aria-controls={listId}
              aria-activedescendant={
                filtered.length || allowEmpty
                  ? `${id}-option-${highlightIndex}`
                  : undefined
              }
              placeholder={t("common.search")}
              className="w-full rounded-md bg-gray-50 dark:bg-white/[0.06] px-2.5 py-1.5 text-[12px] text-gray-700 dark:text-gray-300 placeholder:text-gray-400 dark:placeholder:text-gray-500 outline-none"
            />
          </div>
          <div
            ref={listRef}
            id={listId}
            role="listbox"
            className="max-h-[180px] overflow-y-auto overscroll-contain py-0.5"
          >
            {allowEmpty && (
              <button
                id={`${id}-option-0`}
                role="option"
                aria-selected={value === null}
                type="button"
                onClick={() => select(null)}
                className={`flex w-full items-center gap-2 text-left px-3 py-1.5 text-[12px] transition-colors ${
                  highlightIndex === 0
                    ? "bg-[var(--accent)]/10 text-[var(--accent)]"
                    : "text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-white/[0.08]"
                } ${value === null ? "font-medium" : ""}`}
              >
                {hasColors && <Dot />}
                <span className="truncate">{emptyLabel ?? "—"}</span>
              </button>
            )}
            {filtered.map((opt, i) => {
              const idx = allowEmpty ? i + 1 : i;
              const startsSection =
                i === 0 || opt.section !== filtered[i - 1].section;
              const endsSection =
                i < filtered.length - 1 &&
                opt.section !== filtered[i + 1].section;
              return (
                <Fragment key={opt.value}>
                  {startsSection && opt.sectionLabel && (
                    <div
                      role="presentation"
                      className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500"
                    >
                      {opt.sectionLabel}
                    </div>
                  )}
                  <button
                    id={`${id}-option-${idx}`}
                    role="option"
                    aria-selected={opt.value === value}
                    type="button"
                    onClick={() => select(opt.value)}
                    className={`flex w-full items-center gap-2 text-left px-3 py-1.5 text-[12px] transition-colors ${
                      endsSection
                        ? "border-b border-gray-200 dark:border-white/15"
                        : ""
                    } ${
                      highlightIndex === idx
                        ? "bg-[var(--accent)]/10 text-[var(--accent)]"
                        : "text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/[0.08]"
                    } ${opt.value === value ? "font-medium" : ""}`}
                  >
                    {hasColors && <Dot color={opt.color} />}
                    <span className={wrapOptions ? "wrap-anywhere" : "truncate"}>
                      {opt.label}
                    </span>
                  </button>
                </Fragment>
              );
            })}
            {filtered.length === 0 && (
              <div className="px-3 py-2 text-[11px] text-gray-400 dark:text-gray-500 text-center">
                {t("common.noResults")}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
