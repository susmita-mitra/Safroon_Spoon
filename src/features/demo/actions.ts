"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { DEMO_ACCOUNTS } from "@/config/demo";
import { isDemoModeEnabled } from "@/lib/env";
import { serverEnv } from "@/lib/env.server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface DemoState {
  error: "disabled" | "failed" | null;
}

/** One-click sign-in as a SYNTHETIC demo account. The password stays on the server. */
export async function demoSignInAction(_prev: DemoState, formData: FormData): Promise<DemoState> {
  const role = z.enum(["customer", "chef"]).safeParse(formData.get("role"));
  const password = serverEnv.DEMO_PASSWORD;
  if (!isDemoModeEnabled || !password || !role.success) return { error: "disabled" };
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "disabled" };
  const { error } = await supabase.auth.signInWithPassword({ email: DEMO_ACCOUNTS[role.data].email, password });
  if (error) return { error: "failed" };
  await supabase.rpc("log_auth_event", { p_action: "auth.demo_sign_in" });
  revalidatePath("/", "layout");
  redirect(role.data === "chef" ? "/app/kitchen/orders" : "/discover");
}
