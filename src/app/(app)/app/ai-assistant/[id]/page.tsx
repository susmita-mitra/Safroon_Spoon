import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { AccountShell } from "@/components/layout/account-shell";
import { DeleteConversationButton } from "@/features/ai/components/assistant-forms";
import { AssistantAsk, AssistantNotice, ConversationNav, loadAssistantFrame } from "@/features/ai/components/assistant-frame";
import { intlLocale } from "@/features/catering/components/catering-views";
import { requireUser } from "@/lib/auth/session";
import { cn } from "@/lib/utils";
import { getAiConversation } from "@/server/ai/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ai");
  return { title: t("title"), robots: { index: false } };
}

/** One of the caller's own assistant chats (RLS: nobody else can read it). */
export default async function AiConversationPage({ params }: PageProps<"/app/ai-assistant/[id]">) {
  const { id } = await params;
  const session = await requireUser(`/app/ai-assistant/${encodeURIComponent(id)}`);
  if (!z.uuid().safeParse(id).success) notFound();
  const [t, intl, conv, frame] = await Promise.all([getTranslations("ai"), intlLocale(), getAiConversation(id), loadAssistantFrame(session)]);
  if (conv === null) notFound();
  const stamp = (iso: string) => new Intl.DateTimeFormat(intl, { hour: "numeric", minute: "2-digit" }).format(new Date(iso));
  return (
    <AccountShell title={conv?.title ?? t("title")} wide back={{ href: "/app/ai-assistant", label: t("backToAssistant") }}>
      <div className="grid gap-8 lg:grid-cols-[16rem_1fr]">
        <ConversationNav frame={frame} current={id} />
        <div>
          <AssistantNotice frame={frame} />
          {conv ? (
            <section aria-labelledby="ai-thread-h" className="mb-6">
              <h2 id="ai-thread-h" className="sr-only">{t("thread")}</h2>
              <ol className="space-y-3">
                {conv.messages.map((m) => (
                  <li key={m.id} className={cn("max-w-[90%] rounded-2xl p-3", m.role === "user" ? "ms-auto bg-primary text-primary-foreground" : "bg-card ring-1 ring-border")}>
                    <p className="text-xs font-semibold opacity-90">
                      {m.role === "user" ? t("you") : `${t("assistantName")} · ${m.agent ? t(`agents.${m.agent}`) : ""}`} · {stamp(m.createdAt)}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap break-words">{m.content}</p>
                    {m.role === "assistant" ? (
                      <>
                        {m.citations.length ? (
                          <div className="mt-2">
                            <p className="text-xs font-semibold text-foreground/75">{t("sources")}</p>
                            <ul className="mt-1 flex flex-wrap gap-2">
                              {m.citations.map((c) => (
                                <li key={c.href}>
                                  <Link href={c.href} className="text-sm font-semibold text-primary underline underline-offset-4">{c.label}</Link>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : null}
                        <p className="mt-2 text-xs text-muted-foreground">{m.provider === "gemini" ? t("provider.gemini") : t("provider.deterministic")}</p>
                      </>
                    ) : null}
                  </li>
                ))}
              </ol>
            </section>
          ) : (
            <p role="status" className="mb-6 text-foreground/75">{t("unavailable")}</p>
          )}
          <AssistantAsk frame={frame} conversationId={id} />
          <div className="mt-6">
            <DeleteConversationButton conversationId={id} />
          </div>
        </div>
      </div>
    </AccountShell>
  );
}
