import type { AgentDefinition, AgentId } from "../types";
import { menuAgent } from "./menu";
import { pricingAgent } from "./pricing";
import { supportAgent } from "./support";

/** Phase 4 · M1 agents. Catering, Compliance Guidance, Marketing and Operations follow in M2. */
export const AGENTS: Record<AgentId, AgentDefinition> = {
  support: supportAgent,
  menu: menuAgent,
  pricing: pricingAgent,
};
