import type { z } from "zod";
import type { Permission, Role } from "@/lib/auth/roles";

/**
 * Shared types of the KhaiKhai AI orchestrator (spec §14). Kept free of server-only
 * imports so the pure parts (routing, guardrails, orchestration) are unit-testable.
 */

export const AGENT_IDS = ["support", "menu", "pricing", "catering", "compliance", "marketing", "operations"] as const;
export type AgentId = (typeof AGENT_IDS)[number];
export type AgentChoice = AgentId | "auto";

export type AiLocale = "en" | "bn";

/** Who is asking — built on the server from the verified session, never from input. */
export interface AiContext {
  userId: string;
  roles: readonly Role[];
  locale: AiLocale;
  /** The kitchen the user is acting for, if they are a member of one (membership verified). */
  kitchen: { id: string; name: string; memberRole: "owner" | "staff" } | null;
}

/** A link back to the record an answer used. Built by tools — never by the model. */
export interface Citation {
  label: string;
  href: string;
}

export interface ToolResult {
  /** Structured data handed to the model as quoted, untrusted DATA. Keep it minimal (no PII). */
  data: unknown;
  citations: Citation[];
}

/** Root-scoped translator (next-intl on the server, a fake in tests). */
export type Translate = (key: string, values?: Record<string, string | number>) => string;

/** Formatting + translation for tools and deterministic answers, in the ANSWER language. */
export interface AiEnv {
  t: Translate;
  /** Intl locale tag (en-GB / bn-BD). */
  intl: string;
  now: Date;
}

export interface ToolDefinition<I extends z.ZodType = z.ZodType> {
  name: string;
  /** Every permission listed must be held (checked again at call time). */
  requires: readonly Permission[];
  /** Needs a verified kitchen in context (tenant-scoped tool). */
  needsKitchen: boolean;
  input: I;
  run(ctx: AiContext, input: z.output<I>, env: AiEnv): Promise<ToolResult>;
}

export interface ToolCall {
  tool: string;
  input: unknown;
}

export interface ExecutedTool {
  tool: string;
  ok: boolean;
  result?: ToolResult;
  /** Why it did not run (forbidden / invalid / failed). */
  error?: "forbidden" | "invalid" | "failed" | "unknown_tool";
}

export interface HistoryTurn {
  role: "user" | "assistant";
  content: string;
}

export interface AgentDefinition {
  id: AgentId;
  /** All must be held to use the agent. */
  requires: readonly Permission[];
  needsKitchen: boolean;
  /** Allowlisted tools for this agent (the orchestrator refuses anything else). */
  tools: readonly string[];
  /** Deterministic tool plan for a message (no model involved). */
  plan(ctx: AiContext, message: string): ToolCall[];
  /** Model instructions (English; the answer language is set separately). */
  instructions: string;
  /** Rule/template answer from the same tool results — used with no key, on timeout or invalid output. */
  deterministic(ctx: AiContext, message: string, results: ExecutedTool[], env: AiEnv): string;
}

/** Provider boundary (Gemini today). Must enforce its own timeout and return parsed JSON. */
export interface AiProvider {
  readonly name: "gemini";
  readonly model: string;
  generateJson(request: {
    system: string;
    contents: HistoryTurn[];
    schema: Record<string, unknown>;
    timeoutMs: number;
  }): Promise<{ json: unknown; inputTokens: number | null; outputTokens: number | null }>;
}

export type FallbackReason = "no_key" | "no_consent" | "timeout" | "provider_error" | "invalid_output" | "unsafe_output";
