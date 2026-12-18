"use client";

import { useId, useState, useTransition, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2, Loader2, Plus, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FormAlert } from "@/features/auth/components/form-bits";
import { suggestAllergens, type AllergenKey } from "../allergen-hints";
import { suggestAllergensAction, type AllergenSuggestResult, type SuggestedAllergen } from "../allergen-actions";
import { saveMenuItemAction, type MenuFormState, type MenuItemInput } from "../actions";
import { cn } from "@/lib/utils";

export interface Option {
  key: string;
  label: string;
}
type Variant = MenuItemInput["variants"][number];

function Field({ label, hint, children, className }: { label: string; hint?: string; children: (id: string, describedBy?: string) => ReactNode; className?: string }) {
  const id = useId();
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={id} className="text-sm font-semibold">{label}</Label>
      {children(id, hint ? `${id}-h` : undefined)}
      {hint ? <p id={`${id}-h`} className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

const input = "h-11 rounded-xl bg-card text-base";
const select = "h-11 w-full rounded-xl border border-input bg-card px-3 text-base focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

function Chips({ legend, options, value, onChange }: { legend: string; options: Option[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold">{legend}</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((o) => {
          const on = value.includes(o.key);
          return (
            <label key={o.key} className={cn("flex cursor-pointer items-center rounded-full px-3 py-1.5 text-sm ring-1 ring-border has-[input:focus-visible]:ring-3 has-[input:focus-visible]:ring-ring", on ? "bg-primary text-primary-foreground" : "bg-background")}>
              <input type="checkbox" className="sr-only" checked={on} onChange={() => onChange(on ? value.filter((k) => k !== o.key) : [...value, o.key])} />
              {o.label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/**
 * Create / edit one dish. Client checks are for quick feedback only: the Server
 * Action re-validates (Zod) and save_menu_item() validates again in the database.
 * Prices are typed in the kitchen's currency (major units) and stored as minor units.
 */
export function MenuItemForm({
  businessId,
  itemId,
  currency,
  initial,
  categories,
  cuisines,
  allergens,
  dietary,
  weekdays,
}: {
  businessId: string;
  itemId: string | null;
  currency: string;
  initial: MenuItemInput;
  categories: Option[];
  cuisines: Option[];
  allergens: Option[];
  dietary: Option[];
  weekdays: Option[];
}) {
  const t = useTranslations("dashboard.menu.form");
  const te = useTranslations("dashboard.menu.errors");
  const [v, setV] = useState<MenuItemInput>(initial);
  const [ingredientsText, setIngredientsText] = useState(initial.ingredients.join(", "));
  const [pending, start] = useTransition();
  const [state, setState] = useState<MenuFormState | null>(null);
  const [hints, setHints] = useState<SuggestedAllergen[] | null>(null);
  const allergenLabel = (key: string) => allergens.find((a) => a.key === key)?.label ?? key;
  const [suggesting, startSuggest] = useTransition();
  const [aiState, setAiState] = useState<AllergenSuggestResult["ai"] | null>(null);
  const suggest = () => {
    const known = new Set(allergens.map((a) => a.key));
    const fields = { name: v.name, nameBn: v.nameBn, description: v.description, descriptionBn: v.descriptionBn, ingredients: ingredientsText.slice(0, 4000) };
    const already = v.allergens.filter((k) => known.has(k)) as AllergenKey[];
    startSuggest(async () => {
      const res = await suggestAllergensAction({ ...fields, already }).catch(() => null);
      if (res?.ok) {
        setHints(res.hints.filter((h) => known.has(h.key)));
        setAiState(res.ai);
      } else {
        // Offline / server error: the keyword check still works in the browser.
        const text = Object.values(fields).join("\n");
        setHints(suggestAllergens(text, [...known], v.allergens).map((h) => ({ ...h, source: "words" as const })));
        setAiState("failed");
      }
    });
  };
  const set = <K extends keyof MenuItemInput>(k: K, val: MenuItemInput[K]) => {
    setState(null);
    setV((p) => ({ ...p, [k]: val }));
  };
  const setVariant = (i: number, patch: Partial<Variant>) => set("variants", v.variants.map((x, k) => (k === i ? { ...x, ...patch } : patch.isDefault ? { ...x, isDefault: false } : x)));
  const pre = v.preorder;
  const priceOk = v.variants.every((x) => /^\d{1,9}(\.\d{1,3})?$/.test(String(x.price).trim()) && String(x.name).trim().length > 0);
  const canSubmit = String(v.name).trim().length >= 2 && priceOk && (v.offersPickup || v.offersDelivery) && v.variants.length > 0;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const ingredients = ingredientsText.split(/[,\n]/).map((s) => s.trim()).filter(Boolean).slice(0, 40);
      const res = await saveMenuItemAction(businessId, itemId, { ...v, ingredients });
      setState(res);
    });
  };

  return (
    <form onSubmit={submit} className="space-y-8" noValidate>
      {state?.error ? <FormAlert>{te(state.error)}</FormAlert> : null}

      <section aria-labelledby="mi-basics" className="space-y-4 rounded-3xl bg-card p-6 ring-1 ring-border">
        <h2 id="mi-basics" className="font-display text-xl text-primary">{t("basics")}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("name")}>{(id) => <Input id={id} value={v.name} maxLength={120} required onChange={(e) => set("name", e.target.value)} className={input} />}</Field>
          <Field label={t("nameBn")}>{(id) => <Input id={id} lang="bn" value={v.nameBn} maxLength={120} onChange={(e) => set("nameBn", e.target.value)} className={input} />}</Field>
        </div>
        <Field label={t("description")}>{(id) => <Textarea id={id} value={v.description} maxLength={2000} rows={3} onChange={(e) => set("description", e.target.value)} className="rounded-xl bg-card text-base" />}</Field>
        <Field label={t("descriptionBn")}>{(id) => <Textarea id={id} lang="bn" value={v.descriptionBn} maxLength={2000} rows={3} onChange={(e) => set("descriptionBn", e.target.value)} className="rounded-xl bg-card text-base" />}</Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("category")}>
            {(id) => (
              <select id={id} value={v.categoryId} onChange={(e) => set("categoryId", e.target.value)} className={select}>
                <option value="">{t("noCategory")}</option>
                {categories.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
              </select>
            )}
          </Field>
          <Field label={t("cuisine")}>
            {(id) => (
              <select id={id} value={v.cuisineKey} onChange={(e) => set("cuisineKey", e.target.value)} className={select}>
                <option value="">{t("noCuisine")}</option>
                {cuisines.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
              </select>
            )}
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-4">
          <Field label={t("portion")} hint={t("portionHint")}>{(id, d) => <Input id={id} aria-describedby={d} value={v.portionSize} maxLength={60} onChange={(e) => set("portionSize", e.target.value)} className={input} />}</Field>
          <Field label={t("serves")}>{(id) => <Input id={id} type="number" min={1} max={500} value={String(v.serves)} onChange={(e) => set("serves", e.target.value)} className={input} />}</Field>
          <Field label={t("prep")}>{(id) => <Input id={id} type="number" min={0} max={10080} value={String(v.prepTimeMinutes)} onChange={(e) => set("prepTimeMinutes", e.target.value)} className={input} />}</Field>
          <Field label={t("minQty")}>{(id) => <Input id={id} type="number" min={1} max={1000} value={String(v.minQuantity)} onChange={(e) => set("minQuantity", e.target.value)} className={input} />}</Field>
        </div>
        <div className="flex flex-wrap gap-6">
          <label className="flex items-center gap-3 text-sm font-medium"><input type="checkbox" checked={v.offersPickup} onChange={(e) => set("offersPickup", e.target.checked)} className="size-5 accent-primary" />{t("pickup")}</label>
          <label className="flex items-center gap-3 text-sm font-medium"><input type="checkbox" checked={v.offersDelivery} onChange={(e) => set("offersDelivery", e.target.checked)} className="size-5 accent-primary" />{t("delivery")}</label>
        </div>
        {!v.offersPickup && !v.offersDelivery ? <p className="text-sm font-medium text-destructive">{t("fulfilmentRequired")}</p> : null}
      </section>

      <section aria-labelledby="mi-variants" className="space-y-4 rounded-3xl bg-card p-6 ring-1 ring-border">
        <div>
          <h2 id="mi-variants" className="font-display text-xl text-primary">{t("variants")}</h2>
          <p className="text-sm text-muted-foreground">{t("variantsHint", { currency })}</p>
        </div>
        <ul className="space-y-3">
          {v.variants.map((x, i) => (
            <li key={i} className="grid gap-3 rounded-2xl bg-background p-4 ring-1 ring-border sm:grid-cols-[1fr_1fr_9rem_auto] sm:items-end">
              <Field label={t("variantName", { n: i + 1 })}>{(id) => <Input id={id} value={x.name} maxLength={60} onChange={(e) => setVariant(i, { name: e.target.value })} className={input} />}</Field>
              <Field label={t("variantNameBn", { n: i + 1 })}>{(id) => <Input id={id} lang="bn" value={x.nameBn} maxLength={60} onChange={(e) => setVariant(i, { nameBn: e.target.value })} className={input} />}</Field>
              <Field label={t("price", { currency })}>{(id) => <Input id={id} inputMode="decimal" value={x.price} onChange={(e) => setVariant(i, { price: e.target.value })} aria-invalid={!/^\d{1,9}(\.\d{1,3})?$/.test(String(x.price).trim()) || undefined} className={input} />}</Field>
              <div className="flex items-center gap-2 pb-1">
                <Button type="button" variant="ghost" size="icon-sm" disabled={v.variants.length === 1} onClick={() => set("variants", v.variants.filter((_, k) => k !== i))} aria-label={t("removeVariant", { n: i + 1 })} className="rounded-full">
                  <Trash2 aria-hidden className="size-4" />
                </Button>
              </div>
              <div className="flex flex-wrap gap-5 sm:col-span-4">
                <label className="flex items-center gap-2 text-sm"><input type="radio" name="defaultVariant" checked={x.isDefault} onChange={() => setVariant(i, { isDefault: true })} className="accent-primary" />{t("default")}</label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={x.isAvailable} onChange={(e) => setVariant(i, { isAvailable: e.target.checked })} className="accent-primary" />{t("available")}</label>
              </div>
            </li>
          ))}
        </ul>
        <Button type="button" variant="outline" size="sm" disabled={v.variants.length >= 10} onClick={() => set("variants", [...v.variants, { id: "", name: "", nameBn: "", price: "", isDefault: false, isAvailable: true }])} className="rounded-full">
          <Plus aria-hidden className="size-4" /> {t("addVariant")}
        </Button>
      </section>

      <section aria-labelledby="mi-tags" className="space-y-5 rounded-3xl bg-card p-6 ring-1 ring-border">
        <h2 id="mi-tags" className="font-display text-xl text-primary">{t("contents")}</h2>
        <Chips legend={t("allergens")} options={allergens} value={v.allergens} onChange={(x) => set("allergens", x)} />
        <Chips legend={t("dietary")} options={dietary} value={v.dietary} onChange={(x) => set("dietary", x)} />
        <p className="text-xs text-muted-foreground">{t("declaredNote")}</p>
        <Field label={t("ingredients")} hint={t("ingredientsHint")}>{(id, d) => <Textarea id={id} aria-describedby={d} value={ingredientsText} rows={2} onChange={(e) => { setState(null); setIngredientsText(e.target.value); }} className="rounded-xl bg-card text-base" />}</Field>
        <div className="space-y-3 rounded-2xl bg-background p-4 ring-1 ring-border">
          <Button type="button" variant="outline" size="sm" onClick={suggest} disabled={suggesting} aria-busy={suggesting} className="rounded-full">
            {suggesting ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Sparkles aria-hidden className="size-4" />} {t("suggestAllergens")}
          </Button>
          <div role="status" className="space-y-2 text-sm">
            {hints === null ? null : hints.length === 0 ? (
              <p>{t("suggestNone")}</p>
            ) : (
              <>
                <p className="font-semibold">{t("suggestFound")}</p>
                <ul className="flex flex-wrap gap-2">
                  {hints.map((h) => (
                    <li key={h.key} className="rounded-full bg-accent px-3 py-1 text-accent-foreground">
                      {allergenLabel(h.key)} <span className="text-muted-foreground">· {h.source === "ai" ? `${t("suggestByAi")}: ${h.because}` : `“${h.because}”`}</span>
                    </li>
                  ))}
                </ul>
                <Button
                  type="button"
                  size="sm"
                  className="rounded-full"
                  onClick={() => {
                    set("allergens", [...new Set([...v.allergens, ...hints.map((h) => h.key)])]);
                    setHints([]);
                  }}
                >
                  <Plus aria-hidden className="size-4" /> {t("suggestAdd")}
                </Button>
              </>
            )}
          </div>
          {aiState && aiState !== "used" ? <p className="text-xs text-muted-foreground">{t(`suggestAi.${aiState}`)}</p> : null}
          <p className="text-xs text-muted-foreground">{t("suggestNote")}</p>
        </div>
      </section>

      <section aria-labelledby="mi-pre" className="space-y-4 rounded-3xl bg-card p-6 ring-1 ring-border">
        <h2 id="mi-pre" className="font-display text-xl text-primary">{t("preorder")}</h2>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" checked={pre !== null} onChange={(e) => set("preorder", e.target.checked ? { leadTimeMinutes: 240, cutoffTime: "", cutoffDaysBefore: 0, allowedWeekdays: [], maxPerDay: "" } : null)} className="mt-0.5 size-5 accent-primary" />
          <span><span className="font-semibold">{t("preorderOn")}</span><span className="block text-muted-foreground">{t("preorderHint")}</span></span>
        </label>
        {pre ? (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-4">
              <Field label={t("leadMinutes")}>{(id) => <Input id={id} type="number" min={0} max={20160} value={String(pre.leadTimeMinutes)} onChange={(e) => set("preorder", { ...pre, leadTimeMinutes: e.target.value })} className={input} />}</Field>
              <Field label={t("cutoffTime")}>{(id) => <Input id={id} type="time" value={pre.cutoffTime} onChange={(e) => set("preorder", { ...pre, cutoffTime: e.target.value })} className={input} />}</Field>
              <Field label={t("cutoffDays")}>{(id) => <Input id={id} type="number" min={0} max={14} value={String(pre.cutoffDaysBefore)} onChange={(e) => set("preorder", { ...pre, cutoffDaysBefore: e.target.value })} className={input} />}</Field>
              <Field label={t("maxPerDay")} hint={t("maxPerDayHint")}>{(id, d) => <Input id={id} aria-describedby={d} type="number" min={1} value={String(pre.maxPerDay)} onChange={(e) => set("preorder", { ...pre, maxPerDay: e.target.value })} className={input} />}</Field>
            </div>
            <Chips legend={t("weekdays")} options={weekdays} value={pre.allowedWeekdays.map(String)} onChange={(x) => set("preorder", { ...pre, allowedWeekdays: x.map(Number).sort() })} />
            <p className="text-xs text-muted-foreground">{t("weekdaysHint")}</p>
          </div>
        ) : null}
      </section>

      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" size="lg" disabled={pending || !canSubmit} aria-busy={pending} className="h-11 rounded-full px-6">
          {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
          {itemId ? t("save") : t("create")}
        </Button>
        <p role="status" className="text-sm font-medium">
          {state?.done && !pending ? <span className="inline-flex items-center gap-1.5 text-success"><CheckCircle2 aria-hidden className="size-4" />{t("saved")}</span> : null}
        </p>
      </div>
    </form>
  );
}
