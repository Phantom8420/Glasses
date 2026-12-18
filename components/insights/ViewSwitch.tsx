"use client";

import { useData } from "../DataProvider";
import { cx } from "../ui";

const VIEWS = [
  { id: "classic", label: "Classic" },
  { id: "insights", label: "Insights" },
] as const;

export function ViewSwitch() {
  const { db, mutate } = useData();
  const cur = db.settings.homeView ?? "classic";
  return (
    <div role="radiogroup" aria-label="Home view" className="flex gap-1 rounded-lg border border-border bg-surface p-1">
      {VIEWS.map((v) => (
        <button
          key={v.id}
          type="button"
          role="radio"
          aria-checked={cur === v.id}
          onClick={() => mutate((d) => void (d.settings.homeView = v.id))}
          className={cx(
            "flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
            cur === v.id ? "bg-accent text-white" : "text-text-secondary hover:text-text-primary",
          )}
        >
          {v.label}
        </button>
      ))}
    </div>
  );
}
