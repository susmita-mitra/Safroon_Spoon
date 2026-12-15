import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AccountShell } from "@/components/layout/account-shell";
import { AssistantAsk, AssistantNotice, ConversationNav, loadAssistantFrame } from "@/features/ai/components/assistant-frame";
import { requireUser } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ai");
  return { title: t("title"), robots: { index: false } };
}

/** New chat with KhaiKhai AI + the user's past chats (their own only). */
export default async function AiAssistantPage() {
  const session = await requireUser("/app/ai-assistant");
  const [t, frame] = await Promise.all([getTranslations("ai"), loadAssistantFrame(session)]);
  return (
    <AccountShell title={t("title")} wide>
      <div className="grid gap-8 lg:grid-cols-[16rem_1fr]">
        <ConversationNav frame={frame} current={null} />
        <div>
          <AssistantNotice frame={frame} />
          <section aria-labelledby="ai-can-h" className="mb-6">
            <h2 id="ai-can-h" className="text-lg font-bold">{t("canHelp")}</h2>
            <ul className="mt-2 grid gap-2 sm:grid-cols-2">
              {frame.agents.map((a) => (
                <li key={a} className="rounded-2xl bg-card p-3 ring-1 ring-border">
                  <p className="font-semibold">{t(`agents.${a}`)}</p>
                  <p className="text-sm text-foreground/75">{t(`agentHelp.${a}`)}</p>
                </li>
              ))}
            </ul>
          </section>
          <AssistantAsk frame={frame} conversationId={null} />
        </div>
      </div>
    </AccountShell>
  );
}
