import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { AlertTriangle, ExternalLink, FileText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { AccountShell } from "@/components/layout/account-shell";
import { NotKitchen } from "@/features/kitchen/components/not-kitchen";
import { KitchenPicker } from "@/features/kitchen/components/kitchen-picker";
import { ChecklistForm, LogTemperatureForm, RecordForm, UnitForm } from "@/features/compliance/components/compliance-forms";
import { ComplianceStatusBadge, formatDay } from "@/features/compliance/components/compliance-views";
import { complianceAlerts, effectiveStatus, isoDateIn } from "@/features/compliance/constants";
import { intlLocale } from "@/features/catering/components/catering-views";
import { localized } from "@/features/marketplace/format";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { getKitchenSettings, listMyKitchens, pickKitchen } from "@/server/kitchens/queries";
import { getHygieneCheck, listHistory, listKitchenRecords, listRequirements, listTemperature } from "@/server/compliance/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("compliance");
  return { title: t("title"), robots: { index: false } };
}

/** /app/compliance — kitchen compliance centre: requirements + records, alerts, temperature log, daily checklist. */
export default async function CompliancePage({ searchParams }: PageProps<"/app/compliance">) {
  const sp = await searchParams;
  const session = await requireUser("/app/compliance");
  const [t, td, locale, intl] = await Promise.all([getTranslations("compliance"), getTranslations("dashboard"), getLocale(), intlLocale()]);
  if (!can(session.roles, "compliance.manage_own")) {
    return <AccountShell title={t("title")}><NotKitchen /></AccountShell>;
  }
  const kitchens = await listMyKitchens(session.userId);
  const kitchen = kitchens ? pickKitchen(kitchens, typeof sp.b === "string" ? sp.b : undefined) : null;
  if (!kitchens || !kitchen) {
    return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{kitchens ? td("noKitchen") : td("unavailable")}</p></AccountShell>;
  }
  const settings = await getKitchenSettings(kitchen.id);
  const today = isoDateIn(settings?.timeZone ?? "UTC");
  const [requirements, records, temperature, check] = await Promise.all([
    listRequirements(), listKitchenRecords(kitchen.id), listTemperature(kitchen.id), getHygieneCheck(kitchen.id, today),
  ]);
  if (!settings || !requirements || !records || !temperature || check === undefined) {
    return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{t("unavailable")}</p></AccountShell>;
  }
  const history = (await listHistory(records.map((r) => r.id))) ?? [];
  const recordBy = new Map(records.map((r) => [r.requirementId, r]));
  const reqBy = new Map(requirements.map((r) => [r.id, r]));
  const alerts = complianceAlerts(requirements, records, today);
  const title = (id: string) => {
    const r = reqBy.get(id);
    return r ? localized(locale, r.title, r.titleBn) : "";
  };
  const unitBy = new Map(temperature.units.map((u) => [u.id, u]));
  const num = (n: number) => new Intl.NumberFormat(intl, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(n);

  return (
    <AccountShell title={t("title")} eyebrow={kitchen.name} wide>
      <KitchenPicker kitchens={kitchens} current={kitchen.id} basePath="/app/compliance" />
      <p className="mb-4 max-w-3xl text-foreground/75">{t("intro")}</p>
      <p role="note" className="mb-8 flex max-w-3xl gap-3 rounded-2xl bg-warning p-4 text-sm text-warning-foreground">
        <AlertTriangle aria-hidden className="mt-0.5 size-5 shrink-0" />
        <span>{t("disclaimer")}</span>
      </p>

      <section aria-labelledby="alerts-h" className="mb-10">
        <h2 id="alerts-h" className="mb-3 font-display text-2xl text-primary">{t("alerts.title")}</h2>
        {alerts.length ? (
          <ul className="space-y-2">
            {alerts.map((a) => (
              <li key={`${a.requirementId}-${a.kind}`} className={a.kind === "expiring" ? "rounded-2xl bg-muted p-3 text-sm" : "rounded-2xl bg-destructive/10 p-3 text-sm font-medium text-destructive"}>
                <a href={`#req-${a.requirementId}`} className="underline-offset-4 hover:underline">
                  {t(`alerts.${a.kind}`, { name: title(a.requirementId), days: a.days ?? 0 })}
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-2xl bg-success/10 p-3 text-sm font-medium text-success">{t("alerts.none")}</p>
        )}
      </section>

      <section aria-labelledby="req-h" className="mb-12">
        <h2 id="req-h" className="mb-4 font-display text-2xl text-primary">{t("requirements")}</h2>
        <ul className="space-y-4">
          {requirements.map((req) => {
            const rec = recordBy.get(req.id);
            const status = rec ? effectiveStatus(rec.status, rec.expiresOn, today) : "not_started";
            const name = localized(locale, req.title, req.titleBn);
            const recHistory = rec ? history.filter((h) => h.recordId === rec.id) : [];
            return (
              <li key={req.id} id={`req-${req.id}`} className="scroll-mt-24 rounded-3xl bg-card p-6 shadow-soft ring-1 ring-border">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="max-w-3xl">
                    <h3 className="font-display text-xl text-primary">{name}</h3>
                    <p className="mt-2 text-sm text-foreground/80">{localized(locale, req.description, req.descriptionBn)}</p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      {t("source")}{" "}
                      <a href={req.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-primary underline-offset-4 hover:underline">
                        {req.sourceTitle}<ExternalLink aria-hidden className="size-3" /><span className="sr-only">{t("newTab")}</span>
                      </a>{" "}
                      · {t("checkedOn", { date: formatDay(req.sourceCheckedOn, intl) })} · {t(`confidence.${req.confidence}`)}
                      {req.appliesTo !== "all" ? <> · {t(`appliesTo.${req.appliesTo}`)}</> : null}
                    </p>
                  </div>
                  <ComplianceStatusBadge status={status} />
                </div>
                {rec ? (
                  <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-4">
                    {rec.referenceNumber ? <div><dt className="text-muted-foreground">{t("record.reference")}</dt><dd className="font-semibold">{rec.referenceNumber}</dd></div> : null}
                    {rec.expiresOn ? <div><dt className="text-muted-foreground">{t("record.expiresOn")}</dt><dd className="font-semibold">{formatDay(rec.expiresOn, intl)}</dd></div> : null}
                    {rec.hasDocument ? (
                      <div>
                        <dt className="text-muted-foreground">{t("record.documentLabel")}</dt>
                        <dd>
                          <a href={`/app/compliance/document/${rec.id}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-primary underline-offset-4 hover:underline">
                            <FileText aria-hidden className="size-4" />{rec.documentName ?? t("record.view")}<span className="sr-only">{t("newTab")}</span>
                          </a>
                        </dd>
                      </div>
                    ) : null}
                    {rec.reviewNote ? <div className="sm:col-span-4"><dt className="text-muted-foreground">{t("record.reviewNote")}</dt><dd className="font-medium">{rec.reviewNote}</dd></div> : null}
                  </dl>
                ) : null}
                <details className="mt-4 border-t border-border pt-4" open={status === "needs_attention" || status === "information_required"}>
                  <summary className="cursor-pointer text-sm font-semibold text-primary">
                    {rec ? t("record.update") : t("record.start")}<span className="sr-only"> — {name}</span>
                  </summary>
                  <div className="mt-4">
                    <RecordForm
                      key={rec?.submittedAt ?? "new"}
                      businessId={kitchen.id}
                      requirementId={req.id}
                      needsDocument={req.needsDocument}
                      hasDocument={Boolean(rec?.hasDocument)}
                      locked={rec?.status === "under_review"}
                      initial={{ referenceNumber: rec?.referenceNumber ?? "", issuedOn: rec?.issuedOn ?? "", expiresOn: rec?.expiresOn ?? "", kitchenNote: rec?.kitchenNote ?? "" }}
                    />
                  </div>
                </details>
                {recHistory.length ? (
                  <details className="mt-3">
                    <summary className="cursor-pointer text-xs font-semibold text-muted-foreground">{t("history.title")}<span className="sr-only"> — {name}</span></summary>
                    <ol className="mt-2 space-y-1 text-xs text-muted-foreground">
                      {recHistory.map((h) => (
                        <li key={h.id}>
                          {new Intl.DateTimeFormat(intl, { dateStyle: "medium", timeStyle: "short", timeZone: settings.timeZone }).format(new Date(h.createdAt))} — {t(`history.${h.side}`)}: {t(`status.${h.toStatus}`)}{h.note ? ` · ${h.note}` : ""}
                        </li>
                      ))}
                    </ol>
                  </details>
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>

      <div className="grid gap-8 xl:grid-cols-2">
        <section aria-labelledby="temp-h" className="space-y-5 rounded-3xl bg-card p-6 ring-1 ring-border">
          <h2 id="temp-h" className="font-display text-2xl text-primary">{t("temperature.title")}</h2>
          <p className="text-sm text-muted-foreground">{t("temperature.intro")}</p>
          {temperature.units.filter((u) => u.isActive).length ? (
            <LogTemperatureForm units={temperature.units.filter((u) => u.isActive).map((u) => ({ id: u.id, label: t("temperature.unitLabel", { name: u.name, min: num(u.minC), max: num(u.maxC) }) }))} />
          ) : null}
          <details>
            <summary className="cursor-pointer text-sm font-semibold text-primary">{t("temperature.addUnitTitle")}</summary>
            <div className="mt-3"><UnitForm businessId={kitchen.id} /></div>
          </details>
          {temperature.logs.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">{t("temperature.recent")}</caption>
                <thead>
                  <tr className="text-start text-muted-foreground">
                    <th scope="col" className="py-2 text-start font-semibold">{t("temperature.when")}</th>
                    <th scope="col" className="py-2 text-start font-semibold">{t("temperature.unit")}</th>
                    <th scope="col" className="py-2 text-start font-semibold">{t("temperature.reading")}</th>
                    <th scope="col" className="py-2 text-start font-semibold">{t("temperature.result")}</th>
                  </tr>
                </thead>
                <tbody>
                  {temperature.logs.map((l) => (
                    <tr key={l.id} className="border-t border-border">
                      <td className="py-2">{new Intl.DateTimeFormat(intl, { dateStyle: "short", timeStyle: "short", timeZone: settings.timeZone }).format(new Date(l.loggedAt))}</td>
                      <td className="py-2">{unitBy.get(l.unitId)?.name ?? "—"}</td>
                      <td className="py-2 tabular-nums">{num(l.readingC)} °C</td>
                      <td className="py-2">
                        {l.inRange ? <Badge variant="secondary">{t("temperature.ok")}</Badge> : <Badge variant="destructive">{t("temperature.out", { min: num(l.minC), max: num(l.maxC) })}</Badge>}
                        {l.note ? <span className="ms-2 text-muted-foreground">{l.note}</span> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{t("temperature.empty")}</p>
          )}
        </section>

        <section aria-labelledby="check-h" className="space-y-4 rounded-3xl bg-card p-6 ring-1 ring-border">
          <h2 id="check-h" className="font-display text-2xl text-primary">{t("checklist.title")}</h2>
          <p className="text-sm text-muted-foreground">{t("checklist.intro", { date: formatDay(today, intl) })}</p>
          <ChecklistForm key={check ? check.items.join(",") : "none"} businessId={kitchen.id} done={check?.items ?? []} note={check?.note ?? ""} />
        </section>
      </div>
    </AccountShell>
  );
}
