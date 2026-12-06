import "server-only";
import { headers } from "next/headers";
import { z } from "zod";
import type { FormState } from "./action-state";
import { InputError } from "./db";
import { viewer } from "./auth";

export async function formResult(work: () => Promise<string | void>): Promise<FormState> {
  try {
    await sameOrigin();
    const success = await work();
    return success ? { success } : {};
  } catch (error) {
    if (error instanceof InputError) return { error: error.message };
    if (error instanceof z.ZodError) return { error: error.issues[0]?.message ?? "Check the form fields." };
    if (typeof error === "object" && error && "code" in error && error.code === "23505") {
      return { error: "That value is already in use." };
    }
    console.error("Lexeme operation failed", error instanceof Error ? error.name : typeof error);
    return { error: "The operation could not be completed. Try again later." };
  }
}

export async function sameOrigin() {
  const request = await headers();
  const origin = request.get("origin");
  if (!origin || origin === "null") throw new InputError("Open the form directly on the Lexeme site.");
  const expected = process.env.APP_ORIGIN;
  if (expected) {
    if (new URL(expected).origin !== origin) throw new InputError("Open the form directly on the Lexeme site.");
  } else if (process.env.NODE_ENV === "production" || new URL(origin).host !== request.get("host")) {
    throw new InputError("Open the form directly on the Lexeme site.");
  }
}

export function fields<T extends z.ZodRawShape>(data: FormData, shape: T) {
  return z.object(shape).parse(Object.fromEntries(Object.keys(shape).map((key) => [key,data.get(key) ?? ""])));
}

export async function authorized(permission?: string) {
  const user = await viewer();
  if (!user || (permission && !user.permissions.includes(permission))) throw new InputError("You do not have permission for this action.");
  return user;
}
