"use client";

import { useMemo } from "react";
import { useData } from "../DataProvider";
import { Card, SectionTitle, cx } from "../ui";
import {
  getCourses,
  getHabits,
  habitLogIndex,
  getTransactions,
  getCategories,
  isTaskOverdue,
} from "@/lib/store";
import { computeCourseAttendance } from "@/lib/attendance";
import { budgetStatuses, categoryTotals } from "@/lib/money";
import { addDays, dayInMonth, daysInMonth, fromISODate, todayISO, DAY_NAMES_SHORT } from "@/lib/time";

// Colour rules: blue = magnitude, green = on track, red = off track. Nothing
// else, matching the rest of the app.

const whole = (minor: number, cur: string) => `${cur}${Math.round(minor / 100).toLocaleString("en-IN")}`;

function Tile({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "good" | "bad" }) {
  return (
    <Card className="px-3.5 py-3">
      <div className="text-[11px] font-medium uppercase tracking-wide text-text-secondary">{label}</div>
      <div
        className={cx(
          "mt-1 font-mono text-2xl font-semibold",
          tone === "good" && "text-green",
          tone === "bad" && "text-red",
        )}
      >
        {value}
      </div>
      {sub && <div className="mt-0.5 text-xs text-text-secondary">{sub}</div>}
    </Card>
  );
}

function Panel({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-baseline justify-between gap-2">
        <SectionTitle>{title}</SectionTitle>
        {note && <span className="text-xs text-text-secondary">{note}</span>}
      </div>
      {children}
    </Card>
  );
}

const Empty = ({ children }: { children: React.ReactNode }) => (
  <p className="py-4 text-center text-sm text-text-secondary">{children}</p>
);

/** Vertical bars on a shared baseline. Only the peak and the latest bar carry a number. */
function Bars({
  values,
  labels,
  highlight,
  unit = "",
}: {
  values: number[];
  labels: string[];
  highlight: number;
  unit?: string;
}) {
  const W = 300, H = 120, top = 16, base = H - 18;
  const max = Math.max(1, ...values);
  const slot = W / values.length;
  const bw = Math.min(26, slot * 0.62);
  const peak = values.indexOf(Math.max(...values));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" className="w-full" aria-label={labels.map((l, i) => `${l} ${values[i]}${unit}`).join(", ")}>
      <line x1="0" x2={W} y1={base} y2={base} className="stroke-border" />
      {values.map((v, i) => {
        const h = Math.max(v > 0 ? 3 : 0, (v / max) * (base - top));
        const x = i * slot + (slot - bw) / 2;
        const show = v > 0 && (i === peak || i === highlight);
        return (
          <g key={i}>
            <title>{`${labels[i]}: ${v}${unit}`}</title>
            {v > 0 && <path
              d={`M${x} ${base}V${base - h + 4}a4 4 0 0 1 4-4h${bw - 8}a4 4 0 0 1 4 4V${base}Z`}
              className={i === highlight ? "fill-accent" : "fill-accent/45"}
            />}
            {show && (
              <text x={Math.min(Math.max(x + bw / 2, 14), W - 14)} y={base - h - 4} textAnchor="middle" className="fill-text-primary font-mono text-[10px]">
                {v}
                {unit}
              </text>
            )}
            <text x={i * slot + slot / 2} y={H - 4} textAnchor="middle" className="fill-text-secondary text-[10px]">
              {labels[i]}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** 0-100 series as an area + line, with the latest value labelled. */
function Trend({ values, labels }: { values: number[]; labels: string[] }) {
  const W = 300, H = 90, pad = 4;
  const step = (W - pad * 2) / Math.max(1, values.length - 1);
  const pts = values.map((v, i) => [pad + i * step, pad + (1 - v / 100) * (H - pad * 2 - 14)] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
  const last = pts[pts.length - 1];
  const base = H - 14;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" className="w-full" aria-label={`Habit completion, latest ${values[values.length - 1]}%`}>
      <line x1="0" x2={W} y1={base} y2={base} className="stroke-border" />
      <path d={`${line}L${last[0]} ${base}L${pts[0][0]} ${base}Z`} className="fill-accent/15" />
      <path d={line} fill="none" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" className="stroke-accent" />
      {pts.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="8" className="fill-transparent">
          <title>{`${labels[i]}: ${values[i]}%`}</title>
        </circle>
      ))}
      <circle cx={last[0]} cy={last[1]} r="3.5" className="fill-accent stroke-surface" strokeWidth="2" />
      <text x={last[0] - 6} y={Math.max(10, last[1] - 8)} textAnchor="end" className="fill-text-primary font-mono text-[10px]">
        {values[values.length - 1]}%
      </text>
      <text x={pad} y={H - 2} className="fill-text-secondary text-[10px]">{labels[0]}</text>
      <text x={W - pad} y={H - 2} textAnchor="end" className="fill-text-secondary text-[10px]">{labels[labels.length - 1]}</text>
    </svg>
  );
}

/** One horizontal bar with an optional target tick. */
function HBar({
  label,
  value,
  max,
  target,
  tone,
  right,
}: {
  label: string;
  value: number;
  max: number;
  target?: number;
  tone: "blue" | "good" | "bad";
  right: string;
}) {
  const pct = Math.min(100, (value / max) * 100);
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
        <span className="truncate text-text-primary">{label}</span>
        <span className="font-mono text-xs text-text-secondary">{right}</span>
      </div>
      <div className="relative h-2 rounded-full bg-border/60">
        <div
          className={cx("h-2 rounded-full", tone === "good" ? "bg-green" : tone === "bad" ? "bg-red" : "bg-accent")}
          style={{ width: `${pct}%` }}
        />
        {target !== undefined && (
          <div
            className="absolute -top-1 h-4 w-0.5 rounded bg-text-primary"
            style={{ left: `${Math.min(100, (target / max) * 100)}%` }}
            title={`Threshold ${target}%`}
          />
        )}
      </div>
    </div>
  );
}

export function InsightsScreen() {
  const { db } = useData();
  const today = todayISO();

  const m = useMemo(() => {
    // Tasks: open work due over the next 7 days.
    const open = db.tasks.filter((t) => !t.done);
    const days7 = Array.from({ length: 7 }, (_, i) => addDays(today, i));
    const due = days7.map((d) => open.filter((t) => t.due_date === d).length);
    const overdue = open.filter((t) => isTaskOverdue(t)).length;

    // Habits: share of habits done per day, last 14 days.
    const habits = getHabits(db);
    const idx = habitLogIndex(db);
    const days14 = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
    const habitPct = days14.map((d) =>
      habits.length ? Math.round((habits.filter((h) => idx.get(h.id)?.has(d)).length / habits.length) * 100) : 0,
    );
    const week = habitPct.slice(-7);
    const weekAvg = week.length ? Math.round(week.reduce((a, b) => a + b, 0) / week.length) : 0;

    // Attendance per course against its own threshold.
    const att = getCourses(db)
      .map((c) => computeCourseAttendance(c, db.instances, db.slots))
      .filter((a) => !a.noData && a.pct !== null);

    // Money this month.
    const monthKey = today.slice(0, 7);
    const txs = getTransactions(db, monthKey);
    const cats = getCategories(db, "EXPENSE");
    const byCat = categoryTotals(txs, "EXPENSE");
    const spent = [...byCat.values()].reduce((a, b) => a + b, 0);
    const dim = daysInMonth(today);
    const todayNum = Number(today.slice(8));
    const perDay = Array.from({ length: todayNum }, (_, i) => {
      const d = dayInMonth(today, i + 1);
      return txs.filter((t) => t.kind === "EXPENSE" && t.date === d).reduce((a, t) => a + t.amount, 0);
    });
    const slices = cats
      .map((c) => ({ c, amt: byCat.get(c.id) ?? 0 }))
      .filter((s) => s.amt > 0)
      .sort((a, b) => b.amt - a.amt);
    const budgets = budgetStatuses(db.budgets, byCat);

    // Exams ahead, with how settled the topics are.
    const exams = db.exams
      .filter((e) => e.date >= today)
      .sort((a, b) => (a.date < b.date ? -1 : 1))
      .slice(0, 4);

    return { open, due, overdue, habits, days14, habitPct, weekAvg, att, spent, dim, todayNum, perDay, slices, budgets, exams, idx };
  }, [db, today]);

  const cur = db.settings.currency;
  const attAvg = m.att.length ? Math.round(m.att.reduce((a, c) => a + (c.pct ?? 0), 0) / m.att.length) : null;
  const below = m.att.filter((a) => !a.meets).length;
  const weekdayLabel = (iso: string) => DAY_NAMES_SHORT[fromISODate(iso).getDay()].slice(0, 2);
  const dayNum = (iso: string) => String(Number(iso.slice(8)));
  const catName = (id: number) => db.categories.find((c) => c.id === id)?.name ?? "Other";

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2">
        <Tile label="Open tasks" value={String(m.open.length)} sub={m.overdue ? `${m.overdue} overdue` : "none overdue"} tone={m.overdue ? "bad" : undefined} />
        <Tile label="Habits, 7 days" value={m.habits.length ? `${m.weekAvg}%` : "–"} sub={m.habits.length ? "average completion" : "no habits yet"} />
        <Tile
          label="Attendance"
          value={attAvg === null ? "–" : `${attAvg}%`}
          sub={attAvg === null ? "nothing marked yet" : below ? `${below} below threshold` : "all above threshold"}
          tone={attAvg === null ? undefined : below ? "bad" : "good"}
        />
        <Tile label="Spent this month" value={whole(m.spent, cur)} sub={`day ${m.todayNum} of ${m.dim}`} />
      </div>

      <Panel title="Due next 7 days" note="open tasks">
        {m.open.length === 0 ? (
          <Empty>No open tasks.</Empty>
        ) : (
          <Bars
            values={m.due}
            labels={m.due.map((_, i) => (i === 0 ? "Today" : weekdayLabel(addDays(today, i))))}
            highlight={0}
          />
        )}
      </Panel>

      <Panel title="Habits" note="share done, 14 days">
        {m.habits.length === 0 ? (
          <Empty>Add a habit in Tracker to see it here.</Empty>
        ) : (
          <>
            <Trend values={m.habitPct} labels={m.days14.map(dayNum)} />
            <div className="flex flex-col gap-1.5">
              {m.habits.map((h) => (
                <div key={h.id} className="flex items-center gap-2">
                  <span className="w-20 shrink-0 truncate text-xs text-text-secondary">{h.name}</span>
                  <div className="grid flex-1 grid-cols-14 gap-[2px]" style={{ gridTemplateColumns: "repeat(14, minmax(0, 1fr))" }}>
                    {m.days14.map((d) => {
                      const on = m.idx.get(h.id)?.has(d);
                      return (
                        <span
                          key={d}
                          title={`${h.name}, ${d}: ${on ? "done" : "missed"}`}
                          className={cx("aspect-square rounded-[3px]", on ? "bg-accent" : "bg-border/60")}
                        />
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </Panel>

      <Panel title="Attendance" note="tick = your threshold">
        {m.att.length === 0 ? (
          <Empty>Mark a few classes to see attendance.</Empty>
        ) : (
          <div className="flex flex-col gap-3">
            {m.att
              .slice()
              .sort((a, b) => (a.pct ?? 0) - (b.pct ?? 0))
              .map((a) => (
                <HBar
                  key={a.course.id}
                  label={a.course.name}
                  value={a.pct ?? 0}
                  max={100}
                  target={a.threshold}
                  tone={a.meets ? "good" : "bad"}
                  right={`${Math.round(a.pct ?? 0)}% · ${a.attended}/${a.held}`}
                />
              ))}
          </div>
        )}
      </Panel>

      <Panel title="Spending" note="expenses by day">
        {m.spent === 0 ? (
          <Empty>No spending logged this month.</Empty>
        ) : (
          <>
            <Bars
              values={m.perDay.map((v) => Math.round(v / 100))}
              labels={m.perDay.map((_, i) => (i + 1 === m.todayNum || (i + 1) % 5 === 0 ? String(i + 1) : ""))}
              highlight={m.perDay.length - 1}
             
            />
            <div className="flex h-3 overflow-hidden rounded-full bg-border/60" role="img" aria-label="Share of spending by category">
              {m.slices.map((s, i) => (
                <span
                  key={s.c.id}
                  title={`${s.c.name}: ${whole(s.amt, cur)}`}
                  className={cx("h-full", i > 0 && "border-l-2 border-surface")}
                  style={{ width: `${(s.amt / m.spent) * 100}%`, background: s.c.color }}
                />
              ))}
            </div>
            <ul className="flex flex-col gap-1">
              {m.slices.slice(0, 5).map((s) => (
                <li key={s.c.id} className="flex items-center gap-2 text-sm">
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.c.color }} />
                  <span className="flex-1 truncate">{s.c.name}</span>
                  <span className="font-mono text-xs text-text-secondary">{whole(s.amt, cur)}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </Panel>

      {m.budgets.length > 0 && (
        <Panel title="Budgets" note="this month">
          <div className="flex flex-col gap-3">
            {m.budgets.map((b) => (
              <HBar
                key={b.categoryId}
                label={catName(b.categoryId)}
                value={b.spent}
                max={Math.max(b.limit, b.spent)}
                tone={b.over ? "bad" : b.near ? "blue" : "good"}
                right={`${whole(b.spent, cur)} / ${whole(b.limit, cur)}`}
              />
            ))}
          </div>
        </Panel>
      )}

      {m.exams.length > 0 && (
        <Panel title="Exams" note="topic confidence">
          <div className="flex flex-col gap-3">
            {m.exams.map((e) => {
              const days = Math.round((fromISODate(e.date).getTime() - fromISODate(today).getTime()) / 86_400_000);
              const avg = e.topics.length ? e.topics.reduce((a, t) => a + t.confidence, 0) / e.topics.length : 0;
              return (
                <HBar
                  key={e.id}
                  label={e.title}
                  value={avg}
                  max={3}
                  tone={avg >= 2.25 ? "good" : avg < 1.25 && days <= 14 ? "bad" : "blue"}
                  right={`${days === 0 ? "today" : `in ${days}d`} · ${e.topics.length} topics`}
                />
              );
            })}
          </div>
        </Panel>
      )}
    </div>
  );
}
