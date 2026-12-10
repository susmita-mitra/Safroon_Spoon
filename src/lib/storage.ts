import { publicEnv } from "@/lib/env";

/** Public URL of a kitchen-uploaded menu photo (bucket `menu-photos`, migration 0015). */
export function menuPhotoUrl(path: string | null | undefined): string | null {
  if (!path || !publicEnv.NEXT_PUBLIC_SUPABASE_URL) return null;
  return `${publicEnv.NEXT_PUBLIC_SUPABASE_URL.replace(/\/$/, "")}/storage/v1/object/public/menu-photos/${path}`;
}
