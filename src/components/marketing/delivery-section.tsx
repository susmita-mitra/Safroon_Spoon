import { getTranslations } from "next-intl/server";
import { DeliveryStage } from "./delivery-stage";

const STEPS = ["placed", "cooking", "onTheWay", "delivered"] as const;

/** Homepage delivery band: scroll-driven 3D scooter + order status timeline (illustration). */
export async function DeliverySection() {
  const t = await getTranslations("home.delivery");
  return (
    <DeliveryStage
      eyebrow={t("eyebrow")}
      title={t("title")}
      note={t("note")}
      steps={STEPS.map((k) => ({ key: k, title: t(`steps.${k}.title`), body: t(`steps.${k}.body`) }))}
    />
  );
}
