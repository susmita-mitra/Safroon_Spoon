import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Heart } from "lucide-react";
import { getSavedState } from "@/server/customers/queries";
import { SaveToggle } from "./save-toggle";

/**
 * Server wrapper: decides what this visitor may do.
 *  - signed in with favorites.manage → the toggle (current state from the DB)
 *  - signed out → on detail pages, a link to sign in that returns here; nothing on cards
 *  - signed in without the permission → nothing
 */
export async function SaveButton({
  kind,
  slug,
  name,
  variant = "full",
}: {
  kind: "dish" | "kitchen";
  slug: string;
  name: string;
  variant?: "icon" | "full";
}) {
  const state = await getSavedState();
  if (state.canSave) {
    const saved = kind === "dish" ? state.dishes.has(slug) : state.kitchens.has(slug);
    return <SaveToggle kind={kind} slug={slug} name={name} saved={saved} variant={variant} />;
  }
  if (state.signedIn || variant === "icon") return null;
  const t = await getTranslations("customers.save");
  const next = kind === "dish" ? `/food/${slug}` : `/chefs/${slug}`;
  return (
    <Link
      href={`/login?next=${encodeURIComponent(next)}`}
      className="inline-flex h-11 items-center gap-2 rounded-full bg-card px-5 font-semibold text-primary ring-1 ring-border transition-colors hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <Heart aria-hidden className="size-4" />
      {t("signInToSave")}
    </Link>
  );
}
