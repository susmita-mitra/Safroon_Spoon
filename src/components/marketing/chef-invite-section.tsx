import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Container, Eyebrow } from "@/components/layout/container";
import { Reveal } from "@/components/motion/reveal";
import { SplitHeadline } from "@/components/motion/split-headline";
import Image from "next/image";
import { MediaReveal } from "@/components/motion/media-reveal";
import { SITE_PHOTOS } from "@/content/site-photos";
import { getImageResolver } from "@/server/cms/images";

/** §3.3 item 13 — chef onboarding invitation. */
export async function ChefInviteSection() {
  const img = await getImageResolver();
  const t = await getTranslations("home.chefInvite");
  const points = t.raw("points") as string[];
  return (
    <section aria-labelledby="chef-title" className="bg-background py-24 lg:py-32">
      <Container className="grid items-center gap-14 lg:grid-cols-2">
        <div className="relative order-last mx-auto aspect-square w-full max-w-md lg:order-first">
          <div aria-hidden className="absolute inset-0 rounded-full bg-highlight/30 blur-3xl" />
          <MediaReveal className="relative size-full rounded-[2.5rem] shadow-lift ring-8 ring-background">
            <div aria-hidden className="absolute inset-0">
              <Image src={img(SITE_PHOTOS["chef-invite"].src)} alt="" fill sizes="(min-width: 1024px) 28rem, 90vw" className="object-cover" />
            </div>
          </MediaReveal>
        </div>
        <div>
          <Eyebrow>{t("eyebrow")}</Eyebrow>
          <SplitHeadline id="chef-title" className="mt-4 font-display text-display-lg text-primary">
            {t("title")}
          </SplitHeadline>
          <Reveal className="mt-6 space-y-6">
            <p data-reveal className="text-lg text-foreground/80">
              {t("body")}
            </p>
            <ul data-reveal className="space-y-3">
              {points.map((p) => (
                <li key={p} className="flex items-start gap-3">
                  <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-success text-success-foreground">
                    <Check aria-hidden className="size-3.5" />
                  </span>
                  <span className="text-foreground">{p}</span>
                </li>
              ))}
            </ul>
            <div data-reveal>
              <Button asChild size="lg" className="h-12 rounded-full bg-brand px-6 text-base text-brand-foreground hover:bg-brand/90">
                <Link href="/become-a-chef">
                  {t("cta")}
                  <ArrowRight data-icon="inline-end" />
                </Link>
              </Button>
            </div>
          </Reveal>
        </div>
      </Container>
    </section>
  );
}
