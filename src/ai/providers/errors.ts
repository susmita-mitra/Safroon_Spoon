/** Provider failures the orchestrator turns into a deterministic fallback. */
export class ProviderError extends Error {
  constructor(readonly kind: "timeout" | "provider_error" | "invalid_output", message: string) {
    super(message);
    this.name = "ProviderError";
  }
}
