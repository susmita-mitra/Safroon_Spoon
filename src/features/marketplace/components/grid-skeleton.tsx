import { getTranslations } from "next-intl/server";
import { Skeleton } from "@/components/ui/skeleton";
import { Container } from "@/components/layout/container";

/** Route-level loading UI for marketplace pages (announced to screen readers). */
export async function GridSkeleton({ cards = 6, detail = false }: { cards?: number; detail?: boolean }) {
  const t = await getTranslations("common");
  return (
    <div aria-busy="true">
      <p role="status" className="sr-only">{t("loading")}</p>
      <div className="bg-secondary pt-28 pb-12 lg:pt-36">
        <Container className="space-y-4">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-12 w-2/3 max-w-xl" />
          <Skeleton className="h-5 w-1/2 max-w-md" />
          {!detail ? <Skeleton className="mt-6 h-12 w-full max-w-2xl rounded-full" /> : null}
        </Container>
      </div>
      <Container className="py-14">
        {detail ? (
          <div className="grid gap-10 lg:grid-cols-2">
            <Skeleton className="aspect-square rounded-[2rem]" />
            <div className="space-y-4">
              <Skeleton className="h-10 w-3/4" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-40 w-full rounded-3xl" />
            </div>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: cards }, (_, i) => (
              <div key={i} className="overflow-hidden rounded-3xl ring-1 ring-border">
                <Skeleton className="aspect-[4/3] rounded-none" />
                <div className="space-y-2 p-5">
                  <Skeleton className="h-6 w-3/4" />
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-5 w-1/3" />
                </div>
              </div>
            ))}
          </div>
        )}
      </Container>
    </div>
  );
}
