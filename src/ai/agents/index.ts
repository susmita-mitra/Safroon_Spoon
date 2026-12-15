import type { AgentDefinition, AgentId } from "../types";
import { cateringAgent } from "./catering";
import { complianceAgent } from "./compliance";
import { marketingAgent } from "./marketing";
import { menuAgent } from "./menu";
import { operationsAgent } from "./operations";
import { pricingAgent } from "./pricing";
import { supportAgent } from "./support";

/** The seven specialised agents of spec §14. */
export const AGENTS: Record<AgentId, AgentDefinition> = {
  support: supportAgent,
  menu: menuAgent,
  pricing: pricingAgent,
  catering: cateringAgent,
  compliance: complianceAgent,
  marketing: marketingAgent,
  operations: operationsAgent,
};
