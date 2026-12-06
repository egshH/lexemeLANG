"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authorized,fields,formResult } from "./action";
import type { FormState } from "./action-state";
import { audit,InputError,rows,transaction } from "./db";
import * as v from "./validation";

export async function accountAccess(_:FormState,data:FormData) {
  return formResult(async () => {
    const actor = await authorized("users.manage");
    const {id,operation} = fields(data,{
      id:v.uuid,operation:z.enum(["block","unblock","grant_editor","revoke_editor","grant_admin","revoke_admin"]),
    });
    if (id === actor.id) throw new InputError("Ask another administrator to manage your account access.");
    await transaction(async (db) => {
      await rows("SELECT pg_advisory_xact_lock(174638,1)",[],db);
      const [target] = await rows<{status:string;email_verified_at:Date|null;admin:boolean}>(`
        SELECT u.status,u.email_verified_at,EXISTS(
          SELECT 1 FROM lexeme.user_roles ur JOIN lexeme.roles r ON r.id=ur.role_id
          WHERE ur.user_id=u.id AND r.code='admin'
        ) AS admin FROM lexeme.users u WHERE u.id=$1 FOR UPDATE
      `,[id],db);
      if (!target || target.status === "deleted") throw new InputError("Account not available.");
      const actorAdmin = (await rows("SELECT 1 FROM lexeme.user_roles ur JOIN lexeme.roles r ON r.id=ur.role_id JOIN lexeme.users u ON u.id=ur.user_id WHERE ur.user_id=$1 AND r.code='admin' AND u.status='active'",[actor.id],db)).length > 0;
      if ((target.admin || operation.includes("admin") || operation.includes("editor")) && !actorAdmin) {
        throw new InputError("Only an administrator can manage roles or administrator accounts.");
      }
      if (target.admin && target.status === "active" && ["block","revoke_admin"].includes(operation)) {
        const [other] = await rows(`SELECT 1 FROM lexeme.users u JOIN lexeme.user_roles ur ON ur.user_id=u.id
          JOIN lexeme.roles r ON r.id=ur.role_id WHERE r.code='admin' AND u.status='active' AND u.id<>$1 LIMIT 1`,[id],db);
        if (!other) throw new InputError("At least one active administrator must remain.");
      }
      if (operation === "block" || operation === "unblock") {
        await rows("UPDATE lexeme.users SET status=$2 WHERE id=$1",[id,operation === "block" ? "blocked" : "active"],db);
        if (operation === "block") {
          await rows("UPDATE lexeme.auth_sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL",[id],db);
          await rows("UPDATE lexeme.auth_tokens SET consumed_at=now() WHERE user_id=$1 AND consumed_at IS NULL",[id],db);
        }
      } else {
        const role = operation.endsWith("admin") ? "admin" : "editor";
        if (operation.startsWith("grant")) {
          if (target.status !== "active" || !target.email_verified_at) throw new InputError("The account must be active with a confirmed email.");
          const [roleRow] = await rows<{id:number}>("SELECT id FROM lexeme.roles WHERE code=$1",[role],db);
          if (!roleRow) throw new InputError("Role data is missing.");
          await rows("INSERT INTO lexeme.user_roles(user_id,role_id) VALUES($1,$2) ON CONFLICT DO NOTHING",[id,roleRow.id],db);
        } else {
          await rows("DELETE FROM lexeme.user_roles ur USING lexeme.roles r WHERE ur.user_id=$1 AND r.id=ur.role_id AND r.code=$2",[id,role],db);
        }
      }
      await audit(db,actor.id,"user." + operation,"user",id);
    });
    revalidatePath("/admin/users");
    return "Account access updated.";
  });
}

export async function updateSetting(_:FormState,data:FormData) {
  return formResult(async () => {
    const actor = await authorized("settings.manage");
    const {key,value} = fields(data,{key:z.enum(["downloads_enabled","allow_registration"]),value:z.enum(["true","false"])});
    await transaction(async (db) => {
      if (key === "downloads_enabled" && value === "true") {
        const [build] = await rows(`SELECT a.id FROM lexeme.release_assets a JOIN lexeme.releases r ON r.id=a.release_id
          WHERE a.is_available AND r.is_published AND r.published_at<=now() AND a.external_url IS NULL
          AND a.storage_key ~ '^lexeme/[a-f0-9-]{36}$' AND a.sha256 IS NOT NULL AND a.size_bytes>0 LIMIT 1`,[],db);
        if (!build) throw new InputError("Publish a release and enable at least one verified build first.");
      }
      await rows(`INSERT INTO lexeme.site_settings(key,value) VALUES($1,$2::jsonb)
        ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=now()`,[key,value],db);
      await audit(db,actor.id,"setting.updated","site_setting",key);
    });
    revalidatePath("/admin/settings");
    revalidatePath("/download");
    return "Setting saved.";
  });
}
