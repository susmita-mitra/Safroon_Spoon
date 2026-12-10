import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ChefHat } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Shown on kitchen pages to accounts without a kitchen — with a real way to open one. */
export async function NotKitchen() {
  const [t, to] = await Promise.all([getTranslations("dashboard"), getTranslations("dashboard.openKitchen")]);
  return (
    <div role="status" className="space-y-5">
      <p className="text-lg text-foreground/75">{t("notKitchen")}</p>
      <Button asChild size="lg" className="rounded-full"><Link href="/app#open-kitchen"><ChefHat aria-hidden className="size-4" />{to("cta")}</Link></Button>
    </div>
  );
}
