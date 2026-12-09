"use client";

import { useActionState, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2, Copy, Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { addClosureAction, removeClosureAction, setWeeklyHoursAction, type KitchenFormState } from "../actions";

type Window = { opens: string; closes: string };
type Week = Record<number, Window[]>;

const toWeek = (hours: { weekday: number; opens: string; closes: string }[]): Week => {
  const w: Week = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 7: [] };
  for (const h of hours) w[h.weekday]?.push({ opens: h.opens, closes: h.closes });
  return w;
};

/** Local validation mirrors set_weekly_hours (which re-checks): open < close, no overlaps, ≤ 3 a day. */
function dayProblem(windows: Window[]): "order" | "overlap" | null {
  if (windows.some((w) => !w.opens || !w.closes || w.opens >= w.closes)) return "order";
  const sorted = [...windows].sort((a, b) => a.opens.localeCompare(b.opens));
  return sorted.some((w, i) => i > 0 && w.opens < sorted[i - 1].closes) ? "overlap" : null;
}

export function HoursEditor({ businessId, hours, dayNames, canEdit }: { businessId: string; hours: { weekday: number; opens: string; closes: string }[]; dayNames: string[]; canEdit: boolean }) {
  const t = useTranslations("dashboard.hours");
  const te = useTranslations("dashboard.errors");
  const [week, setWeek] = useState<Week>(() => toWeek(hours));
  const [pending, start] = useTransition();
  const [result, setResult] = useState<KitchenFormState | null>(null);
  const problems = Object.fromEntries(Object.entries(week).map(([d, w]) => [d, dayProblem(w)]));
  const hasProblem = Object.values(problems).some(Boolean);

  const update = (day: number, fn: (w: Window[]) => Window[]) => {
    setResult(null);
    setWeek((prev) => ({ ...prev, [day]: fn(prev[day]) }));
  };
  const save = () =>
    start(async () => {
      const rows = Object.entries(week).flatMap(([d, ws]) => ws.map((w) => ({ weekday: Number(d), opens: w.opens, closes: w.closes })));
      setResult(await setWeeklyHoursAction(businessId, rows));
    });

  return (
    <section aria-labelledby="hours-h" className="space-y-4 rounded-3xl bg-card p-6 ring-1 ring-border">
      <div>
        <h2 id="hours-h" className="font-display text-xl text-primary">{t("title")}</h2>
        <p className="text-sm text-muted-foreground">{t("intro")}</p>
      </div>
      <ul className="divide-y divide-border">
        {[1, 2, 3, 4, 5, 6, 7].map((day) => (
          <li key={day} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start">
            <p className="w-32 shrink-0 pt-2 font-semibold">{dayNames[day - 1]}</p>
            <div className="flex-1 space-y-2">
              {week[day].length === 0 ? <p className="pt-2 text-sm text-muted-foreground">{t("closed")}</p> : null}
              {week[day].map((w, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2">
                  <label className="sr-only" htmlFor={`o-${day}-${i}`}>{t("opensLabel", { day: dayNames[day - 1], n: i + 1 })}</label>
                  <Input id={`o-${day}-${i}`} type="time" value={w.opens} disabled={!canEdit} onChange={(e) => update(day, (ws) => ws.map((x, k) => (k === i ? { ...x, opens: e.target.value } : x)))} className="h-10 w-32 rounded-xl" />
                  <span aria-hidden>–</span>
                  <label className="sr-only" htmlFor={`c-${day}-${i}`}>{t("closesLabel", { day: dayNames[day - 1], n: i + 1 })}</label>
                  <Input id={`c-${day}-${i}`} type="time" value={w.closes} disabled={!canEdit} onChange={(e) => update(day, (ws) => ws.map((x, k) => (k === i ? { ...x, closes: e.target.value } : x)))} className="h-10 w-32 rounded-xl" />
                  {canEdit ? (
                    <Button type="button" variant="ghost" size="icon-sm" className="rounded-full" onClick={() => update(day, (ws) => ws.filter((_, k) => k !== i))} aria-label={t("removeWindow", { day: dayNames[day - 1], n: i + 1 })}>
                      <Trash2 aria-hidden className="size-4" />
                    </Button>
                  ) : null}
                </div>
              ))}
              {problems[day] ? <p className="text-sm font-medium text-destructive">{t(problems[day] === "order" ? "errOrder" : "errOverlap")}</p> : null}
            </div>
            {canEdit ? (
              <div className="flex gap-1">
                <Button type="button" variant="outline" size="sm" className="rounded-full" disabled={week[day].length >= 3} onClick={() => update(day, (ws) => [...ws, { opens: "11:00", closes: "21:00" }])}>
                  <Plus aria-hidden className="size-4" /> {t("addWindow")}<span className="sr-only"> — {dayNames[day - 1]}</span>
                </Button>
                <Button type="button" variant="ghost" size="sm" className="rounded-full" onClick={() => setWeek((prev) => Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((d) => [d, prev[day].map((x) => ({ ...x }))])) as Week)}>
                  <Copy aria-hidden className="size-4" /> {t("copyAll")}<span className="sr-only"> — {dayNames[day - 1]}</span>
                </Button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      {canEdit ? (
        <div className="flex flex-wrap items-center gap-4">
          <Button type="button" size="lg" onClick={save} disabled={pending || hasProblem} aria-busy={pending} className="h-11 rounded-full px-6">
            {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
            {t("save")}
          </Button>
          <p role="status" className="text-sm font-medium">
            {result?.done ? <span className="inline-flex items-center gap-1.5 text-success"><CheckCircle2 aria-hidden className="size-4" />{t("saved")}</span> : result?.error ? <span className="text-destructive">{te(result.error)}</span> : null}
          </p>
        </div>
      ) : null}
    </section>
  );
}

export function ClosuresManager({
  businessId,
  closures,
  canEdit,
}: {
  businessId: string;
  closures: { id: string; label: string; reason: string | null }[];
  canEdit: boolean;
}) {
  const t = useTranslations("dashboard.closures");
  const te = useTranslations("dashboard.errors");
  const [state, action, pending] = useActionState<KitchenFormState, FormData>(addClosureAction, { error: null });
  return (
    <section aria-labelledby="closures-h" className="space-y-4 rounded-3xl bg-card p-6 ring-1 ring-border">
      <div>
        <h2 id="closures-h" className="font-display text-xl text-primary">{t("title")}</h2>
        <p className="text-sm text-muted-foreground">{t("intro")}</p>
      </div>
      {closures.length ? (
        <ul className="divide-y divide-border">
          {closures.map((c) => (
            <ClosureRow key={c.id} id={c.id} label={c.label} reason={c.reason} canEdit={canEdit} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{t("none")}</p>
      )}
      {canEdit ? (
        <form action={action} className="grid gap-3 border-t border-border pt-4 sm:grid-cols-[auto_auto_1fr_auto] sm:items-end">
          <input type="hidden" name="businessId" value={businessId} />
          <label className="space-y-1 text-sm font-semibold">{t("from")}<Input name="startsOn" type="date" required className="h-10 rounded-xl" /></label>
          <label className="space-y-1 text-sm font-semibold">{t("to")}<Input name="endsOn" type="date" required className="h-10 rounded-xl" /></label>
          <label className="space-y-1 text-sm font-semibold">{t("reason")} <span className="font-normal text-muted-foreground">({t("private")})</span><Input name="reason" maxLength={200} className="h-10 rounded-xl" /></label>
          <Button type="submit" disabled={pending} aria-busy={pending} className="h-10 rounded-full">{t("add")}</Button>
          <p role="status" className="text-sm font-medium sm:col-span-4">
            {state.done && !pending ? <span className="text-success">{t("added")}</span> : state.error ? <span className="text-destructive">{te(state.error)}</span> : null}
          </p>
        </form>
      ) : null}
    </section>
  );
}

function ClosureRow({ id, label, reason, canEdit }: { id: string; label: string; reason: string | null; canEdit: boolean }) {
  const t = useTranslations("dashboard.closures");
  const te = useTranslations("dashboard.errors");
  const [state, action, pending] = useActionState<KitchenFormState, FormData>(removeClosureAction, { error: null });
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div>
        <p className="font-semibold">{label}</p>
        {reason ? <p className="text-sm text-muted-foreground">{t("reasonLine", { reason })}</p> : null}
        {state.error ? <p role="status" className="text-sm font-medium text-destructive">{te(state.error)}</p> : null}
      </div>
      {canEdit ? (
        <form action={action}>
          <input type="hidden" name="closureId" value={id} />
          <Button type="submit" variant="ghost" size="sm" disabled={pending} className="rounded-full">
            <Trash2 aria-hidden className="size-4" /> {t("remove")}<span className="sr-only"> {label}</span>
          </Button>
        </form>
      ) : null}
    </li>
  );
}
