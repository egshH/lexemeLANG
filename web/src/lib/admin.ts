import "server-only";
import { notFound } from "next/navigation";
import { canViewPanel,signedIn } from "./auth";

export const adminModules = [
  ["requests","Requests","early_access.manage"],
  ["users","Users","users.manage"],
  ["releases","Releases","releases.manage"],
  ["content","Content","content.manage"],
  ["audit","Audit","audit.read"],
  ["settings","Settings","settings.manage"],
] as const;

export async function panelUser(permission?:string) {
  const user = await signedIn();
  if (!canViewPanel(user) || (permission && !user.permissions.includes(permission))) notFound();
  return user;
}

export function pageNumber(value: unknown) {
  return typeof value === "string" && /^\d{1,4}$/.test(value) ? Math.max(1,Number(value)) : 1;
}

export function searchTerm(value: unknown) {
  return typeof value === "string" ? value.trim().slice(0,100) : "";
}
