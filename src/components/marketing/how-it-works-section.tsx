import { getTranslations } from "next-intl/server";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Container, Eyebrow } from "@/components/layout/container";
import { Reveal } from "@/components/motion/reveal";
import { SplitHeadline } from "@/components/motion/split-headline";
import { HOW_TABS } from "@/content/home";

/** §3.3 item 11 — how-it-works storytelling, one tab per audience. */
export async function HowItWorksSection() {
  const t = await getTranslations("home.how");
  return (
    <section aria-labelledby="how-title" className="bg-background py-24 lg:py-32">
      <Container>
        <Reveal className="mx-auto max-w-2xl text-center">
          <div data-reveal>
            <Eyebrow>{t("eyebrow")}</Eyebrow>
          </div>
          <SplitHeadline id="how-title" className="mt-4 font-display text-display-lg text-primary">
            {t("title")}
          </SplitHeadline>
        </Reveal>
        <Tabs defaultValue="customers" className="mt-12 items-center">
          <TabsList className="h-auto flex-wrap justify-center rounded-full p-1">
            {HOW_TABS.map((k) => (
              <TabsTrigger key={k} value={k} className="rounded-full px-5 py-2 text-base">
                {t(`tabs.${k}.label`)}
              </TabsTrigger>
            ))}
          </TabsList>
          {HOW_TABS.map((k) => {
            const steps = t.raw(`tabs.${k}.steps`) as string[];
            return (
              <TabsContent key={k} value={k} className="mt-10 w-full">
                <ol className="grid gap-5 md:grid-cols-3">
                  {steps.map((s, i) => (
                    <li key={s} className="relative rounded-3xl bg-card p-7 shadow-soft ring-1 ring-border">
                      <span className="font-display text-display-md text-brand" aria-hidden>
                        0{i + 1}
                      </span>
                      <p className="mt-4 text-lg font-medium text-foreground">{s}</p>
                    </li>
                  ))}
                </ol>
              </TabsContent>
            );
          })}
        </Tabs>
      </Container>
    </section>
  );
}
