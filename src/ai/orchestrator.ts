import { z } from "zod";
import { can } from "@/lib/auth/roles";
import { baseRules, claimsAction, detectLocale, quoteData, redactPii } from "./guardrails";
import { ProviderError } from "./providers/errors";
import { resolveByRules, ROUTER_INSTRUCTIONS, type Route } from "./router";
import {
  AGENT_IDS,
  type AgentChoice,
  type AgentDefinition,
  type AgentId,
  type AiContext,
  type AiEnv,
  type AiProvider,
  type Citation,
  type ExecutedTool,
  type FallbackReason,
  type HistoryTurn,
  type ToolDefinition,
} from "./types";

/**
 * KhaiKhai AI orchestrator (spec §14.1). Pure: every side effect (quota, provider,
 * translations, tools) is injected, so routing, permissions, fallbacks and guardrails
 * are unit-tested without a network or database.
 *
 *   quota → allowed agents (permissions + verified kitchen) → route (explicit / rules /
 *   model when unsure) → deterministic tool plan → allowlist + permission + Zod per tool →
 *   compose (Gemini JSON, validated) or deterministic fallback → run metadata.
 *
 * Citations always come from tools, never from the model. The model only phrases.
 */

export const MAX_TOOL_CALLS = 4;
export const MAX_HISTORY_TURNS = 6;

export interface OrchestratorDeps {
  provider: AiProvider | null;
  /** Why provider is null: no key configured, or the user has not opted in to Gemini. */
  noProviderReason?: "no_key" | "no_consent";
  /** Things the user asked the assistant to remember (only with memory consent). Model context only. */
  memory?: readonly string[];
  agents: Record<AgentId, AgentDefinition>;
  tools: Record<string, ToolDefinition>;
  timeoutMs: number;
  takeQuota(): Promise<{ ok: true } | { ok: false; reason: "quota" | "quota_global" | "error" }>;
  /** Env (translator + Intl locale) for the answer language. */
  env(locale: "en" | "bn"): Promise<AiEnv>;
}

export interface AssistantRequest {
  message: string;
  choice: AgentChoice;
  history: HistoryTurn[];
}

export interface RunMeta {
  agent: AgentId | null;
  route: Route;
  provider: "gemini" | "deterministic" | "none";
  model: string | null;
  status: "ok" | "fallback" | "denied" | "quota" | "error";
  fallback_reason: FallbackReason | null;
  tools: string[];
  latency_ms: number;
  input_tokens: number | null;
  output_tokens: number | null;
  business_id: string | null;
}

export type AssistantOutcome =
  | { kind: "answer"; agent: AgentId; answer: string; citations: Citation[]; provider: "gemini" | "deterministic"; run: RunMeta }
  | { kind: "quota"; reason: "quota" | "quota_global"; run: RunMeta }
  | { kind: "denied"; run: RunMeta }
  | { kind: "error"; run: RunMeta };

export const messageSchema = z.string().trim().min(1).max(2000);
const answerSchema = z.object({ answer: z.string().trim().min(1).max(4000) });
const routeSchema = z.object({ agent: z.enum(AGENT_IDS) });
const ANSWER_JSON_SCHEMA = { type: "object", properties: { answer: { type: "string" } }, required: ["answer"] };
const ROUTE_JSON_SCHEMA = { type: "object", properties: { agent: { type: "string", enum: [...AGENT_IDS] } }, required: ["agent"] };

/** Agents this user may use: every permission held and, for kitchen agents, a verified kitchen. */
export function allowedAgents(ctx: AiContext, agents: Record<AgentId, AgentDefinition>): AgentId[] {
  return AGENT_IDS.filter((id) => {
    const a = agents[id];
    return a.requires.every((p) => can(ctx.roles, p)) && (!a.needsKitchen || ctx.kitchen !== null);
  });
}

/** Runs the agent's planned tools, refusing anything outside its allowlist or the user's rights. */
export async function executeTools(
  ctx: AiContext,
  agent: AgentDefinition,
  tools: Record<string, ToolDefinition>,
  message: string,
  env: AiEnv,
): Promise<ExecutedTool[]> {
  const calls = agent.plan(ctx, message).slice(0, MAX_TOOL_CALLS);
  return Promise.all(
    calls.map(async ({ tool, input }): Promise<ExecutedTool> => {
      const def = agent.tools.includes(tool) ? tools[tool] : undefined;
      if (!def) return { tool, ok: false, error: "unknown_tool" };
      if (!def.requires.every((p) => can(ctx.roles, p)) || (def.needsKitchen && !ctx.kitchen)) return { tool, ok: false, error: "forbidden" };
      const parsed = def.input.safeParse(input);
      if (!parsed.success) return { tool, ok: false, error: "invalid" };
      try {
        return { tool, ok: true, result: await def.run(ctx, parsed.data, env) };
      } catch {
        return { tool, ok: false, error: "failed" };
      }
    }),
  );
}

function collectCitations(results: ExecutedTool[]): Citation[] {
  const seen = new Set<string>();
  const out: Citation[] = [];
  for (const r of results) {
    for (const c of r.result?.citations ?? []) {
      // Internal links only — a tool bug can never turn into an external redirect.
      if (!c.href.startsWith("/") || c.href.startsWith("//") || seen.has(c.href)) continue;
      seen.add(c.href);
      out.push({ label: c.label.slice(0, 80), href: c.href });
    }
  }
  return out.slice(0, 10);
}

function today(env: AiEnv) {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "full", timeZone: "Asia/Dhaka" }).format(env.now);
}

export async function runAssistant(ctx0: AiContext, req: AssistantRequest, deps: OrchestratorDeps, clock: () => number = Date.now): Promise<AssistantOutcome> {
  const started = clock();
  const run: RunMeta = {
    agent: null,
    route: "default",
    provider: "none",
    model: null,
    status: "error",
    fallback_reason: null,
    tools: [],
    latency_ms: 0,
    input_tokens: null,
    output_tokens: null,
    business_id: ctx0.kitchen?.id ?? null,
  };
  const finish = () => ({ ...run, latency_ms: Math.max(0, Math.round(clock() - started)) });
  const addTokens = (i: number | null, o: number | null) => {
    if (i !== null) run.input_tokens = (run.input_tokens ?? 0) + i;
    if (o !== null) run.output_tokens = (run.output_tokens ?? 0) + o;
  };

  const message = messageSchema.parse(req.message);
  const quota = await deps.takeQuota();
  if (!quota.ok) {
    run.status = quota.reason === "error" ? "error" : "quota";
    return quota.reason === "error" ? { kind: "error", run: finish() } : { kind: "quota", reason: quota.reason, run: finish() };
  }

  const locale = detectLocale(message, ctx0.locale);
  const ctx: AiContext = { ...ctx0, locale };
  const allowed = allowedAgents(ctx, deps.agents);
  const routed = resolveByRules(req.choice, message, allowed);
  run.route = routed.route;
  let agentId = routed.agent;
  if (!agentId) {
    run.status = "denied";
    return { kind: "denied", run: finish() };
  }

  // Unsure and more than one candidate: let the model classify (validated, clamped to allowed).
  if (!routed.confident && deps.provider && allowed.length > 1) {
    try {
      const r = await deps.provider.generateJson({
        system: ROUTER_INSTRUCTIONS,
        contents: [{ role: "user", content: redactPii(message) }],
        schema: ROUTE_JSON_SCHEMA,
        timeoutMs: Math.min(deps.timeoutMs, 8000),
      });
      addTokens(r.inputTokens, r.outputTokens);
      const parsed = routeSchema.safeParse(r.json);
      if (parsed.success && allowed.includes(parsed.data.agent)) {
        agentId = parsed.data.agent;
        run.route = "model";
      }
    } catch {
      // keep the rule-based choice
    }
  }

  const agent = deps.agents[agentId];
  run.agent = agentId;
  const env = await deps.env(locale);
  const results = await executeTools(ctx, agent, deps.tools, message, env);
  run.tools = results.filter((r) => r.ok).map((r) => r.tool);
  const citations = collectCitations(results);

  const fallback = (reason: FallbackReason): AssistantOutcome => {
    run.provider = "deterministic";
    run.status = "fallback";
    run.fallback_reason = reason;
    return { kind: "answer", agent: agentId, answer: agent.deterministic(ctx, message, results, env).slice(0, 4000), citations, provider: "deterministic", run: finish() };
  };

  if (!deps.provider) return fallback(deps.noProviderReason ?? "no_key");
  run.model = deps.provider.model;

  const memory = deps.memory?.length ? `${quoteData("user_preferences", deps.memory.slice(0, 20))}\n` : "";
  const data = results
    .map((r) => (r.ok ? quoteData(r.tool, r.result?.data) : quoteData(r.tool, { unavailable: r.error })))
    .join("\n");
  const history = req.history.slice(-MAX_HISTORY_TURNS).map((h) => ({ role: h.role, content: redactPii(h.content).slice(0, 1500) }));
  try {
    const r = await deps.provider.generateJson({
      system: `${baseRules(locale, today(env))}\n\n${agent.instructions}`,
      contents: [...history, { role: "user", content: `${memory}${data || "<data>none</data>"}\n\nQuestion:\n${redactPii(message)}` }],
      schema: ANSWER_JSON_SCHEMA,
      timeoutMs: deps.timeoutMs,
    });
    addTokens(r.inputTokens, r.outputTokens);
    const parsed = answerSchema.safeParse(r.json);
    if (!parsed.success) return fallback("invalid_output");
    if (claimsAction(parsed.data.answer)) return fallback("unsafe_output");
    run.provider = "gemini";
    run.status = "ok";
    return { kind: "answer", agent: agentId, answer: parsed.data.answer, citations, provider: "gemini", run: finish() };
  } catch (e) {
    return fallback(e instanceof ProviderError ? (e.kind === "timeout" ? "timeout" : e.kind === "invalid_output" ? "invalid_output" : "provider_error") : "provider_error");
  }
}
