"use client";
import { useEffect, useId, useState } from "react";
import { ChevronDown } from "lucide-react";

export type SelectOption = { value: string; label: string; pinned?: boolean };

export function SearchableSelect({
  label,
  value,
  onChange,
  options,
  disabled,
  required,
  id,
  error,
  inputClass,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly SelectOption[];
  disabled?: boolean;
  required?: boolean;
  id?: string;
  error?: string;
  inputClass: string;
}) {
  const generatedId = useId(),
    controlId = id ?? `select-${generatedId}`,
    listId = `${controlId}-options`;
  const [open, setOpen] = useState(false),
    [search, setSearch] = useState("");
  const [active, setActive] = useState(0);
  const selected = options.find((option) => option.value === value);
  const matches = options.filter(
    (option) =>
      option.pinned ||
      option.label
        .toLocaleLowerCase()
        .includes(search.trim().toLocaleLowerCase()),
  );
  const index = Math.min(active, Math.max(0, matches.length - 1));
  function choose(next: string) {
    onChange(next);
    setOpen(false);
    setSearch("");
    setActive(0);
  }
  useEffect(() => {
    if (open)
      document
        .getElementById(`${listId}-${index}`)
        ?.scrollIntoView?.({ block: "nearest" });
  }, [open, index, listId]);
  return (
    <div
      className="relative"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setOpen(false);
          setSearch("");
        }
      }}
    >
      <label
        htmlFor={controlId}
        className="block text-sm font-medium text-slate-700"
      >
        {label}
      </label>
      <div className="relative">
        <input
          id={controlId}
          role="combobox"
          aria-label={label}
          autoComplete="off"
          required={required}
          aria-autocomplete="list"
          aria-expanded={open && !disabled}
          aria-controls={listId}
          aria-activedescendant={
            open && matches.length ? `${listId}-${index}` : undefined
          }
          aria-invalid={!!error}
          aria-describedby={error ? `${controlId}-error` : undefined}
          disabled={disabled}
          value={open ? search : value ? (selected?.label ?? value) : ""}
          placeholder={
            options.find((option) => !option.value)?.label ??
            "Search product types"
          }
          className={`${inputClass} pr-10`}
          onFocus={() => {
            setOpen(true);
            setSearch("");
            setActive(0);
          }}
          onClick={() => {
            if (!open) {
              setOpen(true);
              setSearch("");
              setActive(0);
            }
          }}
          onChange={(event) => {
            setSearch(event.target.value);
            setActive(0);
            setOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              setOpen(false);
              setSearch("");
              return;
            }
            if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
              event.preventDefault();
              if (!open) {
                setOpen(true);
                setSearch("");
                setActive(
                  event.key === "ArrowUp" || event.key === "End"
                    ? options.length - 1
                    : 0,
                );
              } else
                setActive(
                  event.key === "Home"
                    ? 0
                    : event.key === "End"
                      ? matches.length - 1
                      : Math.max(
                          0,
                          Math.min(
                            matches.length - 1,
                            index + (event.key === "ArrowDown" ? 1 : -1),
                          ),
                        ),
                );
            } else if (event.key === "Enter" && open) {
              event.preventDefault();
              if (matches[index]) choose(matches[index].value);
            }
          }}
        />
        <ChevronDown
          aria-hidden
          className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 text-slate-500"
        />
      </div>
      {open && !disabled && (
        <ul
          id={listId}
          role="listbox"
          aria-label={label}
          className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-white p-1 shadow-lg"
        >
          {!matches.length && (
            <li
              role="presentation"
              className="px-3 py-3 text-sm text-slate-500"
            >
              No matching product types.
            </li>
          )}
          {matches.map((option, optionIndex) => (
            <li
              key={option.value}
              role="option"
              id={`${listId}-${optionIndex}`}
              aria-selected={value === option.value}
              tabIndex={-1}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(option.value)}
              onMouseEnter={() => setActive(optionIndex)}
              className={`min-h-11 w-full cursor-pointer rounded-lg px-3 py-2 text-left text-sm ${option.pinned ? "mt-1 border-t border-slate-100" : ""} ${index === optionIndex ? "bg-purple-50 text-purple-900" : "text-slate-700 hover:bg-slate-50"}`}
            >
              {option.label}
            </li>
          ))}
        </ul>
      )}
      {error && (
        <span
          id={`${controlId}-error`}
          className="mt-1 block text-sm text-rose-700"
        >
          {error}
        </span>
      )}
    </div>
  );
}
