import React, { useState } from "react";

interface Props {
  value: string[]; // array of location strings
  onChange: (locations: string[]) => void;
  placeholder?: string;
  label?: string;
  hint?: string;
}

export function PreferredLocationsInput({
  value,
  onChange,
  placeholder = "e.g. Ongole, Mumbai, Delhi",
  label = "Add a Location",
  hint,
}: Props) {
  const [input, setInput] = useState("");
  const [error, setError] = useState("");

  function add() {
    const loc = input.trim();
    if (!loc) return;
    if (value.includes(loc)) {
      setError("Already added.");
      return;
    }
    onChange([...value, loc]);
    setInput("");
    setError("");
  }

  function remove(loc: string) {
    onChange(value.filter((l) => l !== loc));
  }

  return (
    <div className="space-y-3">
      {label && <label className="block text-sm font-medium">{label}</label>}
      <div className="flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            setError("");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          placeholder={placeholder}
          className="input-field flex-1"
        />
        <button
          type="button"
          onClick={add}
          className="btn-primary px-4 text-lg font-bold shrink-0"
          title="Add location"
        >
          +
        </button>
      </div>
      {hint && <p className="text-xs text-[rgb(var(--muted))]">{hint}</p>}
      {error && <p className="text-xs text-red-500">⚠️ {error}</p>}

      {value.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1">
          {value.map((loc) => (
            <span
              key={loc}
              className="inline-flex items-center gap-1.5 bg-brand-100 dark:bg-brand-900/40 text-brand-700 dark:text-brand-300 text-sm font-medium px-3 py-1.5 rounded-full"
            >
              📍 {loc}
              <button
                type="button"
                onClick={() => remove(loc)}
                className="ml-0.5 text-brand-500 hover:text-red-500 font-bold text-base leading-none"
                title="Remove"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      {value.length === 0 && (
        <p className="text-xs text-[rgb(var(--muted))] italic">
          No locations added yet.
        </p>
      )}
    </div>
  );
}
