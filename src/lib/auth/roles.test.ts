import { describe, expect, it } from "vitest";
import { PERMISSIONS, ROLES, ROLE_PERMISSIONS, can, isAdmin, isRole, isVendor } from "./roles";

describe("role permissions", () => {
  it("defines a permission set for every role using only known permissions", () => {
    for (const role of ROLES) {
      for (const p of ROLE_PERMISSIONS[role]) expect(PERMISSIONS).toContain(p);
    }
  });

  it("customers cannot reach vendor or admin capabilities", () => {
    expect(can(["customer"], "orders.place")).toBe(true);
    expect(can(["customer"], "menu.manage_own")).toBe(false);
    expect(can(["customer"], "admin.users.manage")).toBe(false);
  });

  it("any kitchen (home chef or caterer) may manage catering — opt-in per kitchen (owner decision 2026-12-10)", () => {
    expect(can(["home_chef"], "catering.quotes.manage_own")).toBe(true);
    expect(can(["caterer"], "catering.quotes.manage_own")).toBe(true);
    expect(can(["customer"], "catering.quotes.manage_own")).toBe(false);
    expect(can(["customer"], "catering.request")).toBe(true);
  });

  it("platform admins cannot change settings or roles; super admins can", () => {
    expect(can(["platform_admin"], "admin.documents.review")).toBe(true);
    expect(can(["platform_admin"], "admin.roles.manage")).toBe(false);
    expect(can(["platform_admin"], "admin.settings.manage")).toBe(false);
    expect(can(["super_admin"], "admin.roles.manage")).toBe(true);
  });

  it("admins are not implicitly vendors (no cross-tenant business access)", () => {
    expect(can(["super_admin"], "menu.manage_own")).toBe(false);
    expect(can(["super_admin"], "orders.fulfil_own")).toBe(false);
  });

  it("combines permissions across multiple roles", () => {
    expect(can(["customer", "home_chef"], "orders.place")).toBe(true);
    expect(can(["customer", "home_chef"], "menu.manage_own")).toBe(true);
    expect(can([], "marketplace.browse")).toBe(false);
  });

  it("classifies roles", () => {
    expect(isRole("caterer")).toBe(true);
    expect(isRole("root")).toBe(false);
    expect(isVendor(["caterer"])).toBe(true);
    expect(isAdmin(["customer"])).toBe(false);
  });
});
