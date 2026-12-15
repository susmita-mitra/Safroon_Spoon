import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Container } from "@/components/layout/container";
import { MASTER_PROMPT } from "@/content/master-prompt.generated";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("prompt");
  return { title: t("title"), description: t("intro") };
}

/** /prompt — the product's master build prompt, verbatim (public, for reviewers). */
export default async function PromptPage() {
  const t = await getTranslations("prompt");
  return (
    <section className="bg-background pt-32 pb-16">
      <Container className="max-w-4xl">
        <p className="text-sm font-bold tracking-widest text-muted-foreground uppercase">{t("eyebrow")}</p>
        <h1 className="mt-2 font-display text-4xl text-primary">{t("title")}</h1>
        <p className="mt-3 text-lg text-foreground/80">{t("intro")}</p>
        <pre className="mt-8 overflow-x-auto rounded-3xl bg-card p-6 font-mono text-sm leading-relaxed whitespace-pre-wrap break-words ring-1 ring-border">{MASTER_PROMPT}</pre>
      </Container>
    </section>
  );
}
