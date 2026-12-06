import { z } from "zod";

export const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
export const username = z.string().trim().regex(/^[A-Za-z0-9_]{3,32}$/, "Use 3–32 characters: Latin letters (A–Z), digits or underscores.");
export const password = z.string().min(12, "Use at least 12 characters.").max(128);
export const loginPassword = z.string().min(1).max(128);
export const uuid = z.uuid();
export const slug = z.string().trim().max(160).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const note = z.string().trim().max(2000);
export const httpsUrl = z.url({ protocol: /^https$/ }).max(2048).refine((value) => {
  const url = new URL(value);
  return !url.username && !url.password;
}, "Use an HTTPS URL without credentials.");
