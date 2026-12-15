import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AccountShell } from "@/components/layout/account-shell";
import { AddMemoryForm, ConsentSettingsForm, DeleteMemoryButton } from "@/features/ai/components/settings-forms";
import { requireUser } from "@/lib/auth/session";
import { isGeminiConfigured } from "@/server/ai/assistant";
import { getAiConsent, listAiMemory } from "@/server/ai/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ai.settings");
  return { title: t("title"), robots: { index: false } };
}

/** The user's own AI privacy controls: Gemini opt-in, memory consent, memory inspection + deletion. */
export default async function AiSettingsPage() {
  const session = await requireUser("/app/ai-assistant/settings");
  const [t, consent, memory] = await Promise.all([getTranslations("ai.settings"), getAiConsent(session.userId), listAiMemory()]);
  if (!consent) {
    return (
      <AccountShell title={t("title")} back={{ href: "/app/ai-assistant", label: t("back") }}>
        <p role="status" className="text-lg text-foreground/75">{t("unavailable")}</p>
      </AccountShell>
    );
  }
  return (
    <AccountShell title={t("title")} back={{ href: "/app/ai-assistant", label: t("back") }}>
      <section aria-labelledby="ai-consent-h" className="mb-8 rounded-3xl bg-card p-5 ring-1 ring-border">
        <h2 id="ai-consent-h" className="text-lg font-bold">{t("consentTitle")}</h2>
        <div className="mt-3">
          <ConsentSettingsForm gemini={consent.useGemini} memory={consent.useMemory} geminiAvailable={isGeminiConfigured()} />
        </div>
      </section>
      <section aria-labelledby="ai-memory-h" className="rounded-3xl bg-card p-5 ring-1 ring-border">
        <h2 id="ai-memory-h" className="text-lg font-bold">{t("memoryTitle")}</h2>
        <p className="mt-1 text-sm text-foreground/75">{t("memoryExplain")}</p>
        {consent.useMemory ? (
          <>
            {memory === null ? (
              <p className="mt-3 text-foreground/75">{t("unavailable")}</p>
            ) : memory.length ? (
              <ul className="mt-3 divide-y divide-border">
                {memory.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-3 py-2">
                    <span className="break-words">{m.content}</span>
                    <DeleteMemoryButton id={m.id} label={m.content} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-foreground/75">{t("noMemory")}</p>
            )}
            <div className="mt-4"><AddMemoryForm /></div>
          </>
        ) : (
          <p className="mt-3 font-semibold">{t("memoryIsOff")}</p>
        )}
      </section>
    </AccountShell>
  );
}
