/**
 * Device capability → rendering quality tier for heavy visuals (3D, parallax).
 * Pure function of observable signals so it is unit-testable.
 */
export type QualityTier = "high" | "low" | "static";

export interface CapabilitySignals {
  reducedMotion: boolean;
  webgl: boolean;
  saveData: boolean;
  cores: number | undefined;
  memoryGb: number | undefined;
  viewportWidth: number;
}

export function qualityTier(s: CapabilitySignals): QualityTier {
  if (s.reducedMotion || !s.webgl || s.saveData) return "static";
  const weakCpu = s.cores !== undefined && s.cores <= 4;
  const weakMem = s.memoryGb !== undefined && s.memoryGb <= 4;
  if (weakCpu || weakMem || s.viewportWidth < 768) return "low";
  return "high";
}

export function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") ?? c.getContext("webgl"));
  } catch {
    return false;
  }
}

export function readCapabilitySignals(): CapabilitySignals {
  const nav = navigator as Navigator & {
    connection?: { saveData?: boolean };
    deviceMemory?: number;
  };
  return {
    reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    webgl: hasWebGL(),
    saveData: Boolean(nav.connection?.saveData),
    cores: nav.hardwareConcurrency,
    memoryGb: nav.deviceMemory,
    viewportWidth: window.innerWidth,
  };
}
