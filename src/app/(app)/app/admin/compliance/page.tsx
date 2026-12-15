import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { FileText } from "lucide-react";
import { AccountShell } from "@/components/layout/account-shell";
import { RequirementForm, ReviewForm } from "@/features/compliance/components/compliance-forms";
import { ComplianceStatusBadge, formatDay } from "@/features/compliance/components/compliance-views";
import { effectiveStatus, isoDateIn, type ReviewDecision, type StoredStatus } from "@/features/compliance/constants";
import { intlLocale } from "@/features/catering/components/catering-views";
import { localized } from "@/features/marketplace/format";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { listRequirements, listReviewQueue } from "@/server/compliance/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("compliance.admin");
  return { title: t("title"), robots: { index: false } };
}

/** Allowed reviewer decisions per stored status — mirrors review_compliance_record (0018). */
const NEXT: Record<StoredStatus, ReviewDecision[]> = {
  not_started: [],
  submitted: ["under_review", "approved", "needs_attention", "information_required"],
  under_review: ["approved", "needs_attention", "information_required"],
  approved: ["needs_attention"],
  needs_attention: [],
  information_required: [],
};
const AWAITING: StoredStatus[] = ["submitted", "under_review"];

/** /app/admin/compliance — minimal reviewer page: decide on submitted records; maintain the requirement list. */
export default async function ComplianceReviewPage() {
  const session = await requireUser("/app/admin/compliance");
  const [t, tc, locale, intl] = await Promise.all([getTranslations("compliance.admin"), getTranslations("compliance"), getLocale(), intlLocale()]);
  if (!can(session.roles, "admin.documents.review")) {
    return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{t("forbidden")}</p></AccountShell>;
  }
  const [queue, requirements] = await Promise.all([listReviewQueue(), listRequirements()]);
  if (!queue || !requirements) {
    return <AccountShell title={t("title")}><p role="status" className="text-lg text-foreground/75">{tc("unavailable")}</p></AccountShell>;
  }
  const reqBy = new Map(requirements.map((r) => [r.id, r]));
  const awaiting = queue.filter((q) => AWAITING.includes(q.status));
  const decided = queue.filter((q) => !AWAITING.includes(q.status)).slice(0, 50);

  const Item = ({ q }: { q: (typeof queue)[number] }) => {
    const req = reqBy.get(q.requirementId);
    const reqName = req ? localized(locale, req.title, req.titleBn) : "—";
    const label = `${q.kitchenName} — ${reqName}`;
    return (
      <li className="rounded-3xl bg-card p-6 shadow-soft ring-1 ring-border">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-lg text-primary">{q.kitchenName}</h3>
            <p className="text-sm text-foreground/80">{reqName}</p>
          </div>
          <ComplianceStatusBadge status={effectiveStatus(q.status, q.expiresOn, isoDateIn(q.timeZone))} />
        </div>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-4">
          <div><dt className="text-muted-foreground">{tc("record.reference")}</dt><dd className="font-semibold">{q.referenceNumber ?? "—"}</dd></div>
          <div><dt className="text-muted-foreground">{tc("record.issuedOn")}</dt><dd className="font-semibold">{q.issuedOn ? formatDay(q.issuedOn, intl) : "—"}</dd></div>
          <div><dt className="text-muted-foreground">{tc("record.expiresOn")}</dt><dd className="font-semibold">{q.expiresOn ? formatDay(q.expiresOn, intl) : "—"}</dd></div>
          <div>
            <dt className="text-muted-foreground">{tc("record.documentLabel")}</dt>
            <dd>
              {q.hasDocument ? (
                <a href={`/app/compliance/document/${q.id}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-primary underline-offset-4 hover:underline">
                  <FileText aria-hidden className="size-4" />{tc("record.view")}<span className="sr-only"> — {label} {tc("newTab")}</span>
                </a>
              ) : "—"}
            </dd>
          </div>
          {q.kitchenNote ? <div className="sm:col-span-4"><dt className="text-muted-foreground">{t("kitchenNote")}</dt><dd>{q.kitchenNote}</dd></div> : null}
          {q.reviewNote ? <div className="sm:col-span-4"><dt className="text-muted-foreground">{tc("record.reviewNote")}</dt><dd>{q.reviewNote}</dd></div> : null}
        </dl>
        {NEXT[q.status].length ? <div className="mt-4 border-t border-border pt-4"><ReviewForm recordId={q.id} allowed={NEXT[q.status]} label={label} /></div> : null}
      </li>
    );
  };

  return (
    <AccountShell title={t("title")} wide>
      <p className="mb-8 max-w-3xl text-foreground/75">{t("intro")}</p>
      <section aria-labelledby="queue-h" className="mb-12">
        <h2 id="queue-h" className="mb-4 font-display text-2xl text-primary">{t("queue", { count: awaiting.length })}</h2>
        {awaiting.length ? <ul className="space-y-4">{awaiting.map((q) => <Item key={q.id} q={q} />)}</ul> : <p className="rounded-3xl border border-dashed border-border p-8 text-center text-foreground/75">{t("queueEmpty")}</p>}
      </section>
      {decided.length ? (
        <section aria-labelledby="decided-h" className="mb-12">
          <h2 id="decided-h" className="mb-4 font-display text-2xl text-primary">{t("decided")}</h2>
          <ul className="space-y-4">{decided.map((q) => <Item key={q.id} q={q} />)}</ul>
        </section>
      ) : null}
      <section aria-labelledby="reqs-h">
        <h2 id="reqs-h" className="mb-2 font-display text-2xl text-primary">{t("requirements")}</h2>
        <p className="mb-4 max-w-3xl text-sm text-muted-foreground">{t("requirementsIntro")}</p>
        <ul className="space-y-3">
          {requirements.map((r) => (
            <li key={r.id} className="rounded-3xl bg-card p-5 ring-1 ring-border">
              <details>
                <summary className="cursor-pointer font-semibold text-primary">
                  {localized(locale, r.title, r.titleBn)} <span className="text-sm font-normal text-muted-foreground">({r.code}{r.isActive ? "" : ` · ${t("inactive")}`})</span>
                </summary>
                <div className="mt-4">
                  <RequirementForm
                    initial={{
                      id: r.id, code: r.code, title: r.title, titleBn: r.titleBn ?? "", description: r.description, descriptionBn: r.descriptionBn ?? "",
                      appliesTo: r.appliesTo, needsDocument: r.needsDocument, sourceTitle: r.sourceTitle, sourceUrl: r.sourceUrl,
                      sourceCheckedOn: r.sourceCheckedOn, confidence: r.confidence, isActive: r.isActive, sortOrder: r.sortOrder,
                    }}
                  />
                </div>
              </details>
            </li>
          ))}
        </ul>
        <details className="mt-6 rounded-3xl bg-card p-5 ring-1 ring-border">
          <summary className="cursor-pointer font-semibold text-primary">{t("newRequirement")}</summary>
          <div className="mt-4"><RequirementForm /></div>
        </details>
      </section>
    </AccountShell>
  );
}
