/** Catering enums shared by server and client (mirror the CHECK constraints of migration 0016). */
export const EVENT_TYPES = ["wedding", "birthday", "corporate", "cultural", "family", "private_party"] as const;
export type EventType = (typeof EVENT_TYPES)[number];
export const SERVICE_STYLES = ["buffet", "plated", "family_style", "drop_off"] as const;
export type ServiceStyle = (typeof SERVICE_STYLES)[number];
export const DELIVERY_PREFS = ["delivery", "pickup", "on_site"] as const;
export type DeliveryPref = (typeof DELIVERY_PREFS)[number];
export const INQUIRY_STATUSES = [
  "inquiry", "review", "quote_sent", "negotiation", "accepted", "confirmed", "in_preparation", "completed", "declined", "cancelled",
] as const;
export type InquiryStatus = (typeof INQUIRY_STATUSES)[number];
export const OPEN_STATUSES: readonly InquiryStatus[] = ["inquiry", "review", "quote_sent", "negotiation"];
/** Lifecycle steps shown as a progress rail (§8). */
export const LIFECYCLE: readonly InquiryStatus[] = ["inquiry", "review", "quote_sent", "negotiation", "accepted", "confirmed", "in_preparation", "completed"];
