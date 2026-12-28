export type TenantChoice = { id: string };

export type TenantResolution =
  | { kind: "empty" }
  | { kind: "pick" }
  | { kind: "enter"; id: string };

export function resolveTenant(tenants: TenantChoice[], requested: string): TenantResolution {
  if (!tenants.length) return { kind: "empty" };
  if (requested && tenants.some(tenant => tenant.id === requested)) return { kind: "enter", id: requested };
  if (tenants.length === 1) return { kind: "enter", id: tenants[0].id };
  return { kind: "pick" };
}

export function firstActiveWorkspace<T extends { id: string; state: string }>(spaces: T[]) {
  return spaces.find(space => space.state === "active");
}
