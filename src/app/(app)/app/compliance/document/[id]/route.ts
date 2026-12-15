import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Opens a private compliance document: auth → permission → audited path lookup
 * (compliance_document_path checks membership/reviewer and writes an audit row) →
 * 60-second signed URL. The document path itself is never sent to the browser.
 */
export async function GET(_req: Request, ctx: RouteContext<"/app/compliance/document/[id]">) {
  const { id } = await ctx.params;
  const notFound = () => new NextResponse("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  if (!z.uuid().safeParse(id).success) return notFound();
  const session = await getSession();
  if (!session || !(can(session.roles, "compliance.manage_own") || can(session.roles, "admin.documents.review"))) return notFound();
  const supabase = await createSupabaseServerClient();
  if (!supabase) return notFound();
  const { data, error } = await supabase.rpc("compliance_document_path", { p_record_id: id });
  const r = data as { ok?: boolean; path?: string } | null;
  if (error || !r?.ok || !r.path) return notFound();
  const signed = await supabase.storage.from("compliance-docs").createSignedUrl(r.path, 60);
  if (signed.error || !signed.data?.signedUrl) return notFound();
  return NextResponse.redirect(signed.data.signedUrl, { status: 303, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
