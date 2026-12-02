import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { PlateArt } from "@/components/marketing/plate-art";

export default async function NotFound() {
  const t = await getTranslations();
  return (
    <main id="main" className="flex min-h-svh flex-col items-center justify-center gap-6 px-6 text-center">
      <PlateArt seed="empty-plate-404" palette={["#f2eadb", "#f2eadb", "#ebb353"]} className="size-40" />
      <h1 className="font-display text-display-lg text-primary">{t("errors.notFoundTitle")}</h1>
      <p className="max-w-md text-lg text-foreground/75">{t("errors.notFoundBody")}</p>
      <Button asChild size="lg" className="rounded-full px-6">
        <Link href="/">{t("common.backHome")}</Link>
      </Button>
    </main>
  );
}
