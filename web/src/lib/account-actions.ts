"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import type { PoolClient } from "pg";
import { audit, databaseReady, InputError, rows, setting, transaction } from "./db";
import { authorized, fields, formResult, sameOrigin } from "./action";
import type { FormState } from "./action-state";
import { clearSession, digest, hashPassword, matches, secret, sessionAge, setSession, validSecret } from "./auth";
import { mailConfig, sendMail } from "./mail";
import * as v from "./validation";

type Purpose = "verify_email" | "reset_password" | "change_email";
type Account = { id: string; email: string; password_hash: string; status: string; email_verified_at: Date | null };
const neutral = "If the address can receive this request, follow the instructions in your email.";
const pair = { password: v.password, confirm: v.password };

function checkPair(values: { password: string; confirm: string }) {
  if (values.password !== values.confirm) throw new InputError("The passwords must match.");
}

async function rate(scope: string, key: string, limit: number) {
  const [entry] = await rows<{ attempts: number }>(`
    INSERT INTO lexeme.auth_rate_limits (scope,identifier_hash,attempts) VALUES ($1,$2,1)
    ON CONFLICT (scope,identifier_hash) DO UPDATE SET
      attempts=CASE WHEN auth_rate_limits.window_started_at <= now()-interval '15 minutes' THEN 1 ELSE least(auth_rate_limits.attempts+1,$3+1) END,
      window_started_at=CASE WHEN auth_rate_limits.window_started_at <= now()-interval '15 minutes' THEN now() ELSE auth_rate_limits.window_started_at END
    RETURNING attempts
  `, [scope,digest(key.toLowerCase()),limit]);
  return entry.attempts <= limit;
}

async function emailToken(config: ReturnType<typeof mailConfig>, account: Pick<Account,"id"|"email">, purpose: Purpose, pending?: string, currentHash?:string) {
  const token = secret();
  const hash = digest(token);
  const created = await transaction(async (client) => {
    const [active] = await rows(`SELECT id FROM lexeme.users WHERE id=$1 AND status='active' AND email=$2
      AND ($3::text IS NULL OR password_hash=$3) AND ($4<>'verify_email' OR email_verified_at IS NULL) FOR UPDATE`,
      [account.id,account.email,currentHash ?? null,purpose],client);
    if (!active) return false;
    const [recent] = await rows("SELECT id FROM lexeme.auth_tokens WHERE user_id=$1 AND purpose=$2 AND consumed_at IS NULL AND created_at>now()-interval '90 seconds'", [account.id,purpose],client);
    if (recent) return false;
    await rows(`INSERT INTO lexeme.auth_tokens(user_id,purpose,token_hash,pending_email,expires_at)
      VALUES($1,$2,$3,$4,now()+make_interval(mins=>$5))`, [account.id,purpose,hash,pending ?? null,purpose === "reset_password" ? 30 : 1440],client);
    return true;
  });
  if (!created) return false;
  try {
    await sendMail(config,pending ?? account.email,purpose,token);
    return true;
  } catch {
    await rows("DELETE FROM lexeme.auth_tokens WHERE token_hash=$1 AND consumed_at IS NULL", [hash]);
    throw new InputError("Email delivery is currently unavailable. Try again later.");
  }
}

async function accountByEmail(email: string) {
  return (await rows<Account>("SELECT id,email,password_hash,status,email_verified_at FROM lexeme.users WHERE lower(email)=$1", [email]))[0];
}

export async function register(_: FormState, data: FormData) {
  return formResult(async () => {
    if (!databaseReady() || await setting("allow_registration") !== true) throw new InputError("Registration is currently unavailable.");
    const config = mailConfig();
    const values = fields(data,{ username:v.username,email:v.email,...pair });
    checkPair(values);
    if (!await rate("register",values.email,4) || !await rate("registration-volume","global",100)) {
      throw new InputError("Too many registration attempts. Try again later.");
    }
    const hash = await hashPassword(values.password);
    const account = await transaction(async (client) => {
      const [created] = await rows<Account>("INSERT INTO lexeme.users(username,email,password_hash) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id,email",[values.username,values.email,hash],client);
      if (!created) return;
      const assigned = await rows("INSERT INTO lexeme.user_roles(user_id,role_id) SELECT $1,id FROM lexeme.roles WHERE code='user' RETURNING role_id",[created.id],client);
      if (!assigned.length) throw new Error("Missing user role");
      return created;
    });
    if (!account) throw new InputError("An account already uses that email or username.");
    try {
      await emailToken(config,account,"verify_email");
      return "Account created. Check your email to confirm it.";
    } catch (error) {
      if (!(error instanceof InputError)) throw error;
      return "Account created. Sign in to request another confirmation email when delivery is available.";
    }
  });
}

export async function login(_: FormState, data: FormData) {
  const outcome = await formResult(async () => {
    if (!databaseReady()) throw new InputError("Sign in is currently unavailable.");
    const input = fields(data,{ email:v.email,password:v.loginPassword });
    if (!await rate("login",input.email,10) || !await rate("login-volume","global",300)) {
      throw new InputError("Too many attempts. Try again in 15 minutes.");
    }
    const account = await accountByEmail(input.email);
    const valid = await matches(input.password,account?.password_hash);
    const token = secret();
    const loggedIn = await transaction(async (client) => {
      const [active] = valid && account?.status === "active"
        ? await rows("UPDATE lexeme.users SET last_login_at=now() WHERE id=$1 AND status='active' AND password_hash=$2 RETURNING id",[account.id,account.password_hash],client)
        : [];
      await rows("INSERT INTO lexeme.login_attempts(user_id,was_successful,failure_reason) VALUES($1,$2,$3)",
        [account?.id ?? null,Boolean(active),active ? null : "invalid_credentials"],client);
      if (!active) return false;
      await rows("INSERT INTO lexeme.auth_sessions(user_id,refresh_token_hash,last_used_at,expires_at) VALUES($1,$2,now(),now()+make_interval(secs=>$3))",
        [account!.id,digest(token),sessionAge],client);
      return true;
    });
    if (!loggedIn) throw new InputError("Email or password is incorrect.");
    await setSession(token);
  });
  if (outcome.error) return outcome;
  redirect("/profile");
}

export async function logout() {
  await sameOrigin();
  await clearSession();
  redirect("/login");
}

export async function forgot(_: FormState, data: FormData) {
  return formResult(async () => {
    if (!databaseReady()) throw new InputError("Password recovery is currently unavailable.");
    const config = mailConfig();
    const {email} = fields(data,{email:v.email});
    if (await rate("forgot",email,4) && await rate("forgot-volume","global",100)) {
      after(async () => {
        try {
          const account = await accountByEmail(email);
          if (account?.status === "active") {
            await emailToken(config,account,"reset_password",undefined,account.password_hash);
          }
        } catch {
          console.warn("Password recovery message could not be delivered");
        }
      });
    }
    return neutral;
  });
}

export async function resend() {
  return formResult(async () => {
    const user = await authorized();
    if (user.email_verified_at) return "Your email is already confirmed.";
    if (!await rate("resend",user.id,4)) throw new InputError("Too many requests. Try again later.");
    if (!await emailToken(mailConfig(),user,"verify_email")) throw new InputError("Please wait before requesting another email.");
    return "Confirmation email sent.";
  });
}

async function consume(client: PoolClient, token: string, purpose: Purpose) {
  const [candidate] = await rows<{user_id:string}>(`
    SELECT user_id FROM lexeme.auth_tokens WHERE token_hash=$1 AND purpose=$2 AND consumed_at IS NULL AND expires_at>now()
  `,[digest(token),purpose],client);
  if (!candidate) throw new InputError("This link has expired or already been used.");
  const [user] = await rows("SELECT id FROM lexeme.users WHERE id=$1 AND status='active' FOR UPDATE",[candidate.user_id],client);
  if (!user) throw new InputError("This link has expired or already been used.");
  const [record] = await rows<{user_id:string;pending_email:string|null}>(`
    UPDATE lexeme.auth_tokens SET consumed_at=now()
    WHERE user_id=$1 AND purpose=$2 AND token_hash=$3 AND consumed_at IS NULL AND expires_at>now()
    RETURNING user_id,pending_email
  `,[candidate.user_id,purpose,digest(token)],client);
  if (!record) throw new InputError("This link has expired or already been used.");
  await rows("UPDATE lexeme.auth_tokens SET consumed_at=now() WHERE user_id=$1 AND purpose=$2 AND consumed_at IS NULL",
    [record.user_id,purpose],client);
  return record;
}

export async function verify(_: FormState, data: FormData) {
  return formResult(async () => {
    const { token,purpose } = fields(data,{ token:z.string().refine(validSecret,"Open the link from your email."),purpose:z.enum(["verify_email","change_email"]) });
    await transaction(async (client) => {
      const record = await consume(client,token,purpose);
      await rows("UPDATE lexeme.users SET email=coalesce($2,email),email_verified_at=now() WHERE id=$1",[record.user_id,record.pending_email],client);
      if (purpose === "change_email") {
        await rows("UPDATE lexeme.auth_tokens SET consumed_at=now() WHERE user_id=$1 AND consumed_at IS NULL",[record.user_id],client);
        await rows("UPDATE lexeme.auth_sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL",[record.user_id],client);
      }
      await audit(client,record.user_id,purpose,"user",record.user_id);
    });
    revalidatePath("/profile");
    return "Email confirmed. You can now sign in.";
  });
}

export async function reset(_: FormState, data: FormData) {
  return formResult(async () => {
    const input = fields(data,{token:z.string().refine(validSecret,"Open the link from your email."),...pair});
    checkPair(input);
    if (!await rate("reset-volume","global",150)) throw new InputError("Too many requests. Try again later.");
    const [exists] = await rows("SELECT 1 FROM lexeme.auth_tokens WHERE token_hash=$1 AND purpose='reset_password' AND consumed_at IS NULL AND expires_at>now()",[digest(input.token)]);
    if (!exists) throw new InputError("This link has expired or already been used.");
    const hash = await hashPassword(input.password);
    await transaction(async (client) => {
      const {user_id} = await consume(client,input.token,"reset_password");
      await changePassword(client,user_id,hash);
    });
    return "Password changed. Sign in with your new password.";
  });
}

async function changePassword(client: PoolClient, userId: string, hash: string) {
  await rows("UPDATE lexeme.users SET password_hash=$2,password_changed_at=now() WHERE id=$1",[userId,hash],client);
  await rows("UPDATE lexeme.auth_sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL",[userId],client);
  await rows("UPDATE lexeme.auth_tokens SET consumed_at=now() WHERE user_id=$1 AND purpose IN ('reset_password','change_email') AND consumed_at IS NULL",[userId],client);
  await audit(client,userId,"password_changed","user",userId);
}

export async function profile(_: FormState, data: FormData) {
  return formResult(async () => {
    const user = await authorized();
    const values = fields(data,{username:v.username,display_name:z.string().trim().max(80),bio:z.string().trim().max(500),avatar_url:z.union([z.literal(""),v.httpsUrl])});
    await rows("UPDATE lexeme.users SET username=$2,display_name=nullif($3,''),bio=nullif($4,''),avatar_url=nullif($5,'') WHERE id=$1",
      [user.id,values.username,values.display_name,values.bio,values.avatar_url]);
    revalidatePath("/profile");
    return "Profile updated.";
  });
}

export async function changeOwnPassword(_: FormState, data: FormData) {
  const outcome = await formResult(async () => {
    const user = await authorized();
    const values = fields(data,{current:v.loginPassword,...pair});
    checkPair(values);
    if (!await rate("password-change",user.id,5)) throw new InputError("Too many requests. Try again later.");
    const account = await accountByEmail(user.email);
    if (!await matches(values.current,account?.password_hash)) throw new InputError("Current password is incorrect.");
    const hash = await hashPassword(values.password);
    await transaction(async (client) => {
      const [valid] = await rows("SELECT id FROM lexeme.users WHERE id=$1 AND status='active' AND password_hash=$2 FOR UPDATE",[user.id,account.password_hash],client);
      if (!valid) throw new InputError("Sign in again before changing your password.");
      await changePassword(client,user.id,hash);
    });
    await clearSession();
  });
  if (outcome.error) return outcome;
  redirect("/login");
}

export async function changeOwnEmail(_: FormState, data: FormData) {
  return formResult(async () => {
    const user = await authorized();
    const values = fields(data,{email:v.email,current:v.loginPassword});
    if (values.email === user.email.toLowerCase()) throw new InputError("Enter a different email address.");
    if (!await rate("email-change",user.id,4)) throw new InputError("Too many requests. Try again later.");
    const account = await accountByEmail(user.email);
    if (!await matches(values.current,account?.password_hash)) throw new InputError("Current password is incorrect.");
    if (await accountByEmail(values.email)) throw new InputError("That email address is already in use.");
    if (!await emailToken(mailConfig(),user,"change_email",values.email,account.password_hash)) throw new InputError("Please wait before requesting another email.");
    return "Check your new email address to confirm the change.";
  });
}
