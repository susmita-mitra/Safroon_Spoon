import { getTranslations } from "next-intl/server";
import { Container } from "@/components/layout/container";
import { homepagePhotoCredits } from "@/content/site-photos";

/** Credits for every photograph on the homepage (Unsplash / Pexels licences). */
export async function PhotoCredits() {
  const t = await getTranslations("home.credits");
  const credits = homepagePhotoCredits();
  return (
    <section aria-labelledby="credits-title" className="bg-background pb-12">
      <Container>
        <details className="rounded-2xl border border-border p-4 text-sm text-muted-foreground">
          <summary id="credits-title" className="cursor-pointer font-semibold text-foreground">{t("title", { count: credits.length })}</summary>
          <p className="mt-2">{t("note")}</p>
          <ul className="mt-3 grid gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
            {credits.map((c) => (
              <li key={c.src}>
                <a href={c.photographerUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">{c.photographer}</a>
                {" · "}
                <a href={c.photoUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">{c.source}</a>
              </li>
            ))}
          </ul>
        </details>
      </Container>
    </section>
  );
}
