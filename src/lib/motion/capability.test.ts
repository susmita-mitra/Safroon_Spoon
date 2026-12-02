import { describe, expect, it } from "vitest";
import { qualityTier, type CapabilitySignals } from "./capability";

const strong: CapabilitySignals = {
  reducedMotion: false,
  webgl: true,
  saveData: false,
  cores: 8,
  memoryGb: 8,
  viewportWidth: 1440,
};

describe("qualityTier", () => {
  it("uses high quality on capable desktops", () => {
    expect(qualityTier(strong)).toBe("high");
  });
  it("falls back to static for reduced motion, no WebGL or data saver", () => {
    expect(qualityTier({ ...strong, reducedMotion: true })).toBe("static");
    expect(qualityTier({ ...strong, webgl: false })).toBe("static");
    expect(qualityTier({ ...strong, saveData: true })).toBe("static");
  });
  it("degrades to low on weak hardware or small screens", () => {
    expect(qualityTier({ ...strong, cores: 4 })).toBe("low");
    expect(qualityTier({ ...strong, memoryGb: 2 })).toBe("low");
    expect(qualityTier({ ...strong, viewportWidth: 390 })).toBe("low");
  });
  it("treats unknown hardware hints as capable", () => {
    expect(qualityTier({ ...strong, cores: undefined, memoryGb: undefined })).toBe("high");
  });
});
