"use client";

import { useActionState, useId, useState } from "react";
import { useTranslations } from "next-intl";
import { Eye, EyeOff, ImagePlus, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  deleteCategoryAction,
  deleteItemAction,
  removePhotoAction,
  saveCategoryAction,
  setPublishedAction,
  setStockAction,
  uploadPhotoAction,
  type MenuFormState,
} from "../actions";

const INIT: MenuFormState = { error: null };

function Err({ state }: { state: MenuFormState }) {
  const te = useTranslations("dashboard.menu.errors");
  return <p role="status" className={state.error ? "text-xs font-medium text-destructive" : "sr-only"}>{state.error ? te(state.error) : ""}</p>;
}

/** Publish / unpublish a dish (publishing needs at least one available variant). */
export function PublishToggle({ itemId, published, name }: { itemId: string; published: boolean; name: string }) {
  const t = useTranslations("dashboard.menu");
  const [state, action, pending] = useActionState(setPublishedAction, INIT);
  return (
    <form action={action} className="space-y-1">
      <input type="hidden" name="itemId" value={itemId} />
      <input type="hidden" name="publish" value={published ? "0" : "1"} />
      <Button type="submit" size="sm" variant={published ? "outline" : "default"} disabled={pending} aria-busy={pending} className="rounded-full">
        {published ? <EyeOff aria-hidden className="size-4" /> : <Eye aria-hidden className="size-4" />}
        {published ? t("unpublish") : t("publish")}
        <span className="sr-only"> {name}</span>
      </Button>
      <Err state={state} />
    </form>
  );
}

/** Remaining portions; empty = not tracked. */
export function StockForm({ itemId, stock, name }: { itemId: string; stock: number | null; name: string }) {
  const t = useTranslations("dashboard.menu");
  const [state, action, pending] = useActionState(setStockAction, INIT);
  const id = useId();
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="itemId" value={itemId} />
      <label htmlFor={id} className="text-xs font-semibold text-muted-foreground">{t("stock")}<span className="sr-only"> — {name}</span></label>
      <Input id={id} name="stock" type="number" min={0} max={100000} defaultValue={stock ?? ""} placeholder={t("notTracked")} className="h-9 w-28 rounded-lg" key={String(stock)} />
      <Button type="submit" size="sm" variant="ghost" disabled={pending} className="rounded-full">{t("update")}<span className="sr-only"> {name}</span></Button>
      {state.done && !pending ? <span role="status" className="text-xs text-success">{t("updated")}</span> : <Err state={state} />}
    </form>
  );
}

export function CategoryManager({ businessId, categories }: { businessId: string; categories: { id: string; name: string; nameBn: string | null }[] }) {
  const t = useTranslations("dashboard.menu.categories");
  const [state, action, pending] = useActionState(saveCategoryAction, INIT);
  return (
    <section aria-labelledby="cat-h" className="space-y-4 rounded-3xl bg-card p-6 ring-1 ring-border">
      <h2 id="cat-h" className="font-display text-xl text-primary">{t("title")}</h2>
      {categories.length ? (
        <ul className="divide-y divide-border">
          {categories.map((c) => <CategoryRow key={c.id} id={c.id} businessId={businessId} name={c.name} nameBn={c.nameBn} />)}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{t("none")}</p>
      )}
      <form action={action} className="grid gap-2 border-t border-border pt-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <input type="hidden" name="businessId" value={businessId} />
        <label className="space-y-1 text-sm font-semibold">{t("name")}<Input name="name" required maxLength={60} className="h-10 rounded-xl" /></label>
        <label className="space-y-1 text-sm font-semibold">{t("nameBn")}<Input name="nameBn" lang="bn" maxLength={60} className="h-10 rounded-xl" /></label>
        <Button type="submit" disabled={pending} className="h-10 rounded-full">{t("add")}</Button>
        <div className="sm:col-span-3">{state.done && !pending ? <p role="status" className="text-sm text-success">{t("added")}</p> : <Err state={state} />}</div>
      </form>
    </section>
  );
}

function CategoryRow({ id, businessId, name, nameBn }: { id: string; businessId: string; name: string; nameBn: string | null }) {
  const t = useTranslations("dashboard.menu.categories");
  const [saveState, save, saving] = useActionState(saveCategoryAction, INIT);
  const [delState, del, deleting] = useActionState(deleteCategoryAction, INIT);
  const [confirm, setConfirm] = useState(false);
  return (
    <li className="space-y-2 py-3">
      <form action={save} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="businessId" value={businessId} />
        <input type="hidden" name="categoryId" value={id} />
        <label className="text-xs font-semibold">{t("name")}<Input name="name" defaultValue={name} required maxLength={60} className="mt-1 h-9 w-44 rounded-lg" /></label>
        <label className="text-xs font-semibold">{t("nameBn")}<Input name="nameBn" lang="bn" defaultValue={nameBn ?? ""} maxLength={60} className="mt-1 h-9 w-44 rounded-lg" /></label>
        <Button type="submit" size="sm" variant="outline" disabled={saving} className="rounded-full">{t("rename")}<span className="sr-only"> {name}</span></Button>
      </form>
      <form action={del} onSubmit={(e) => { if (!confirm) { e.preventDefault(); setConfirm(true); } }} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="categoryId" value={id} />
        <Button type="submit" size="sm" variant={confirm ? "destructive" : "ghost"} disabled={deleting} className="rounded-full">
          <Trash2 aria-hidden className="size-4" /> {confirm ? t("confirmDelete") : t("delete")}<span className="sr-only"> {name}</span>
        </Button>
        {confirm ? <span className="text-xs text-muted-foreground">{t("deleteNote")}</span> : null}
      </form>
      <Err state={saveState.error ? saveState : delState} />
    </li>
  );
}

export function PhotoUploader({ businessId, itemId, photoUrl }: { businessId: string; itemId: string; photoUrl: string | null }) {
  const t = useTranslations("dashboard.menu.photo");
  const [state, action, pending] = useActionState(uploadPhotoAction, INIT);
  const [rmState, remove, removing] = useActionState(removePhotoAction, INIT);
  const id = useId();
  return (
    <section aria-labelledby="photo-h" className="space-y-4 rounded-3xl bg-card p-6 ring-1 ring-border">
      <h2 id="photo-h" className="font-display text-xl text-primary">{t("title")}</h2>
      {photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- user upload preview; next/image needs fixed remote config per project URL
        <img src={photoUrl} alt={t("current")} className="aspect-[4/3] w-full max-w-sm rounded-2xl object-cover ring-1 ring-border" />
      ) : (
        <p className="text-sm text-muted-foreground">{t("none")}</p>
      )}
      <form action={action} className="space-y-2">
        <input type="hidden" name="businessId" value={businessId} />
        <input type="hidden" name="itemId" value={itemId} />
        <label htmlFor={id} className="block text-sm font-semibold">{photoUrl ? t("replace") : t("upload")}</label>
        <input id={id} name="photo" type="file" accept="image/jpeg,image/png,image/webp" required aria-describedby={`${id}-h`} className="block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-secondary file:px-4 file:py-2 file:font-semibold" />
        <p id={`${id}-h`} className="text-xs text-muted-foreground">{t("hint")}</p>
        <Button type="submit" size="sm" disabled={pending} aria-busy={pending} className="rounded-full">
          {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <ImagePlus aria-hidden className="size-4" />} {t("save")}
        </Button>
        {state.done && !pending ? <p role="status" className="text-sm text-success">{t("saved")}</p> : <Err state={state} />}
      </form>
      {photoUrl ? (
        <form action={remove}>
          <input type="hidden" name="itemId" value={itemId} />
          <Button type="submit" size="sm" variant="ghost" disabled={removing} className="rounded-full"><Trash2 aria-hidden className="size-4" /> {t("remove")}</Button>
          <Err state={rmState} />
        </form>
      ) : null}
    </section>
  );
}

export function DeleteItem({ itemId, name }: { itemId: string; name: string }) {
  const t = useTranslations("dashboard.menu");
  const [state, action, pending] = useActionState(deleteItemAction, INIT);
  const [confirm, setConfirm] = useState(false);
  return (
    <form action={action} onSubmit={(e) => { if (!confirm) { e.preventDefault(); setConfirm(true); } }} className="space-y-2">
      <input type="hidden" name="itemId" value={itemId} />
      <input type="hidden" name="from" value="editor" />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variant={confirm ? "destructive" : "outline"} disabled={pending} className="rounded-full">
          <Trash2 aria-hidden className="size-4" /> {confirm ? t("confirmDelete", { name }) : t("delete")}
        </Button>
        {confirm ? <Button type="button" variant="ghost" onClick={() => setConfirm(false)} className="rounded-full">{t("keep")}</Button> : null}
      </div>
      <Err state={state} />
    </form>
  );
}
