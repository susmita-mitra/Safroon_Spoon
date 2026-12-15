import type { ExecutedTool } from "../types";

/** The data of a tool that ran successfully, or null. */
export function okData<T>(results: ExecutedTool[], tool: string): T | null {
  const r = results.find((x) => x.tool === tool && x.ok);
  return r ? (r.result!.data as T) : null;
}
