import { describe, expect, it } from "vitest";
import {
  formatClock,
  formatDuration,
  formatPrice,
  formatSlot,
  isOrderable,
  localized,
  toAvailability,
  weekdayName,
  weeklySchedule,
} from "./format";

describe("marketplace formatting", () => {
  it("renders slots in the KITCHEN's time zone, not the server's", () => {
    const iso = "2026-12-03T06:00:00Z"; // 12:00 in Dhaka, 06:00 in London, 01:00 in Toronto
    expect(formatSlot(iso, "Asia/Dhaka", "en-GB")).toBe("Thu 3 Dec, 12:00");
    expect(formatSlot(iso, "Europe/London", "en-GB")).toBe("Thu 3 Dec, 06:00");
    expect(formatSlot(iso, "America/Toronto", "en-GB")).toBe("Thu 3 Dec, 01:00");
  });

  it("uses Bengali digits and names for the bn locale", () => {
    expect(formatSlot("2026-12-03T06:00:00Z", "Asia/Dhaka", "bn-BD")).toMatch(/১২:০০/);
    expect(formatClock("09:30:00", "bn-BD")).toBe("০৯:৩০");
    expect(weekdayName(5, "bn-BD")).toBe("শুক্রবার");
  });

  it("maps ISO weekdays correctly", () => {
    expect([1, 2, 3, 4, 5, 6, 7].map((d) => weekdayName(d, "en-GB", "short"))).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
  });

  it("formats prices from minor units per currency", () => {
    expect(formatPrice(45000, "BDT", "en-GB")).toBe("৳450.00");
    expect(formatPrice("850", "GBP ", "en-GB")).toBe("£8.50");
    expect(formatPrice(4800, "CAD", "en-GB")).toBe("$48.00");
  });

  it("formats durations", () => {
    expect(formatDuration(45, "en-GB")).toBe("45 mins");
    expect(formatDuration(120, "en-GB")).toBe("2 hrs");
    expect(formatDuration(90, "en-GB")).toBe("1 hr 30 mins");
    expect(formatDuration(45, "bn-BD")).toBe("৪৫ মিনিট");
  });

  it("builds a Monday→Sunday schedule with closed days and split shifts", () => {
    const s = weeklySchedule([
      { weekday: 3, opens_at: "17:00:00", closes_at: "21:00:00" },
      { weekday: 3, opens_at: "11:00:00", closes_at: "14:00:00" },
      { weekday: 5, opens_at: "10:00:00", closes_at: "20:00:00" },
    ]);
    expect(s).toHaveLength(7);
    expect(s[0].windows).toEqual([]);
    expect(s[2].windows).toEqual([{ opens: "11:00", closes: "14:00" }, { opens: "17:00", closes: "21:00" }]);
  });

  it("narrows untrusted availability JSON", () => {
    expect(toAvailability({ status: "preorder", earliest: "2026-12-03T06:00:00Z", low_stock: true, quantity: 9 })).toEqual({
      status: "preorder",
      earliest: "2026-12-03T06:00:00Z",
      low_stock: true,
    });
    expect(toAvailability({ status: "weird" }).status).toBe("unavailable");
    expect(toAvailability(null).status).toBe("unavailable");
    expect(isOrderable(toAvailability({ status: "sold_out" }))).toBe(false);
  });

  it("falls back to English when Bengali text is missing", () => {
    expect(localized("bn", "Dal", "ডাল")).toBe("ডাল");
    expect(localized("bn", "Dal", null)).toBe("Dal");
    expect(localized("en", "Dal", "ডাল")).toBe("Dal");
  });
});

describe("isoWeekdayIn", () => {
  it("uses the kitchen's zone (Wed 23:30 UTC is already Thursday in Dhaka)", async () => {
    const { isoWeekdayIn } = await import("./format");
    const at = new Date("2026-12-02T23:30:00Z");
    expect(isoWeekdayIn("UTC", at)).toBe(3);
    expect(isoWeekdayIn("Asia/Dhaka", at)).toBe(4);
    expect(isoWeekdayIn("America/Toronto", at)).toBe(3);
  });
});
