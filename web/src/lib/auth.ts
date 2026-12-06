import "server-only";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { databaseReady, rows } from "./db";

const production = process.env.NODE_ENV === "production";
const cookieName = production ? "__Host-lexeme_session" : "lexeme_session";
export const sessionAge = 60 * 60 * 24 * 14;
export const secret = () => randomBytes(32).toString("base64url");
export const digest = (value: string) => createHash("sha256").update(value).digest("hex");
export const validSecret = (value?: string) => Boolean(value && /^[A-Za-z0-9_-]{43}$/.test(value));

function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return ["scrypt-v1", salt, (await derive(password, salt)).toString("hex")].join("$");
}

export async function matches(password: string, stored?: string) {
  const [algorithm, salt, key] = (stored ?? "").split("$");
  const valid = algorithm === "scrypt-v1" && /^[a-f0-9]{32}$/.test(salt ?? "") && /^[a-f0-9]{128}$/.test(key ?? "");
  const calculated = await derive(password, valid ? salt : "0".repeat(32));
  const equal = timingSafeEqual(calculated, Buffer.from(valid ? key : "0".repeat(128), "hex"));
  return valid && equal;
}

export type User = {
  id: string; username: string; email: string; email_verified_at: Date | null;
  display_name: string | null; bio: string | null; avatar_url: string | null; last_login_at: Date | null;
  roles: string[]; permissions: string[]; early_access: boolean;
};

export const viewer = cache(async (): Promise<User | undefined> => {
  const token = (await cookies()).get(cookieName)?.value;
  if (!databaseReady() || !validSecret(token)) return;
  return (await rows<User>(`
    SELECT u.id,u.username,u.email,u.email_verified_at,u.display_name,u.bio,u.avatar_url,u.last_login_at,
      ARRAY(SELECT r.code FROM lexeme.user_roles ur JOIN lexeme.roles r ON r.id=ur.role_id WHERE ur.user_id=u.id) AS roles,
      ARRAY(SELECT DISTINCT p.code FROM lexeme.user_roles ur JOIN lexeme.role_permissions rp USING (role_id)
        JOIN lexeme.permissions p ON p.id=rp.permission_id WHERE ur.user_id=u.id) AS permissions,
      EXISTS(SELECT 1 FROM lexeme.early_access_grants g WHERE g.user_id=u.id AND g.revoked_at IS NULL) AS early_access
    FROM lexeme.auth_sessions s JOIN lexeme.users u ON u.id=s.user_id
    WHERE s.refresh_token_hash=$1 AND s.revoked_at IS NULL AND s.expires_at>now() AND u.status='active'
  `, [digest(token!)]))[0];
});

export async function signedIn() {
  const user = await viewer();
  if (!user) redirect("/login");
  return user;
}

export async function setSession(token: string) {
  (await cookies()).set(cookieName, token, { httpOnly: true, secure: production, sameSite: "lax", path: "/", maxAge: sessionAge });
}

export async function clearSession() {
  const jar = await cookies();
  const token = jar.get(cookieName)?.value;
  if (validSecret(token) && databaseReady()) {
    await rows("UPDATE lexeme.auth_sessions SET revoked_at=now() WHERE refresh_token_hash=$1 AND revoked_at IS NULL", [digest(token!)]);
  }
  jar.set(cookieName, "", { httpOnly: true, secure: production, sameSite: "lax", path: "/", maxAge: 0 });
}

export const panelPermissions = ["early_access.manage","users.manage","releases.manage","content.manage","audit.read","settings.manage"];

export const canViewPanel = (user: User) => user.roles.includes("admin") || panelPermissions.some((permission) => user.permissions.includes(permission));
