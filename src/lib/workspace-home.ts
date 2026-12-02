import type { Role } from "@/generated/prisma/enums";

export function workspaceHome(role: Role) {
  if (role === "OWNER") return "/dashboard";
  if (role === "ADMIN") return "/admin/products";
  return "/workspace";
}
