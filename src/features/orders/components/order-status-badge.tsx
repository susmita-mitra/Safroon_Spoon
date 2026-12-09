import { getTranslations } from "next-intl/server";
import type { OrderStatus } from "@/server/orders/queries";
import { cn } from "@/lib/utils";

const TONE: Record<OrderStatus, string> = {
  pending_confirmation: "bg-warning text-warning-foreground",
  accepted: "bg-secondary text-secondary-foreground",
  preparing: "bg-secondary text-secondary-foreground",
  ready_for_pickup: "bg-success text-success-foreground",
  out_for_delivery: "bg-success text-success-foreground",
  completed: "bg-primary text-primary-foreground",
  cancelled: "bg-muted text-muted-foreground",
  rejected: "bg-destructive/10 text-destructive",
};

export async function OrderStatusBadge({ status, className }: { status: OrderStatus; className?: string }) {
  const t = await getTranslations("orders.status");
  return <span className={cn("inline-flex rounded-full px-3 py-1 text-xs font-bold", TONE[status], className)}>{t(status)}</span>;
}
