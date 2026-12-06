"use server";

import { revalidatePath } from "next/cache";
import type { PoolClient } from "pg";
import { z } from "zod";
import { authorized, fields, formResult } from "./action";
import type { FormState } from "./action-state";
import { audit, InputError, rows, transaction } from "./db";
import { mailConfig, sendMail } from "./mail";
import * as v from "./validation";

async function event(client:PoolClient,user:string,actor:string,action:string,request?:string|null,grant?:string|null) {
  await rows("INSERT INTO lexeme.early_access_logs(user_id,actor_user_id,action,request_id,grant_id) VALUES($1,$2,$3,$4,$5)",
    [user,actor,action,request ?? null,grant ?? null],client);
}

function refresh() {
  revalidatePath("/early-access");
  revalidatePath("/profile");
  revalidatePath("/admin/requests");
  revalidatePath("/admin/users");
  revalidatePath("/download");
}

async function notify(email:string, action:"approved"|"rejected"|"revoked") {
  try {
    await sendMail(mailConfig(),email,action);
    return "";
  } catch {
    return " Email notification could not be sent.";
  }
}

export async function requestAccess(_:FormState,data:FormData) {
  return formResult(async () => {
    const user = await authorized();
    const {reason} = fields(data,{reason:z.string().trim().min(20,"Tell us a little more about how you plan to use Lexeme.").max(2000)});
    await transaction(async (client) => {
      const [active] = await rows("SELECT id FROM lexeme.users WHERE id=$1 AND status='active' AND email_verified_at IS NOT NULL FOR UPDATE",[user.id],client);
      if (!active) throw new InputError("Confirm your email before requesting Early Access.");
      if ((await rows("SELECT id FROM lexeme.early_access_grants WHERE user_id=$1 AND revoked_at IS NULL",[user.id],client)).length) {
        throw new InputError("You already have Early Access.");
      }
      const [request] = await rows<{id:string}>(`
        INSERT INTO lexeme.early_access_requests(user_id,reason) VALUES($1,$2)
        ON CONFLICT (user_id) WHERE status='pending' DO NOTHING RETURNING id
      `,[user.id,reason],client);
      if (!request) throw new InputError("Your existing request is awaiting review.");
      await event(client,user.id,user.id,"requested",request.id);
      await audit(client,user.id,"early_access.requested","request",request.id);
    });
    refresh();
    return "Your request is awaiting review.";
  });
}

export async function reviewAccess(_:FormState,data:FormData) {
  return formResult(async () => {
    const actor = await authorized("early_access.manage");
    const {id,decision,note} = fields(data,{id:v.uuid,decision:z.enum(["approved","rejected"]),note:v.note});
    const email = await transaction(async (client) => {
      const [account] = await rows<{id:string;email:string;status:string;email_verified_at:Date|null}>(`
        SELECT u.id,u.email,u.status,u.email_verified_at
        FROM lexeme.early_access_requests r JOIN lexeme.users u ON u.id=r.user_id WHERE r.id=$1 FOR UPDATE OF u
      `,[id],client);
      if (!account) throw new InputError("Request not found.");
      if (decision === "approved" && (account.status !== "active" || !account.email_verified_at)) throw new InputError("The account must be active with a confirmed email.");
      const [review] = await rows(`
        UPDATE lexeme.early_access_requests SET status=$2,reviewed_by=$3,reviewed_at=now(),review_note=nullif($4,'')
        WHERE id=$1 AND status='pending' RETURNING id
      `,[id,decision,actor.id,note],client);
      if (!review) throw new InputError("This request has already been reviewed.");
      await event(client,account.id,actor.id,decision,id);
      if (decision === "approved") {
        const [grant] = await rows<{id:string}>(`
          INSERT INTO lexeme.early_access_grants(user_id,request_id,granted_by) VALUES($1,$2,$3)
          ON CONFLICT (user_id) WHERE revoked_at IS NULL DO NOTHING RETURNING id
        `,[account.id,id,actor.id],client);
        if (grant) await event(client,account.id,actor.id,"granted",id,grant.id);
      }
      await audit(client,actor.id,"early_access." + decision,"request",id);
      return account.email;
    });
    refresh();
    return "Decision saved." + await notify(email,decision);
  });
}

export async function revokeAccess(_:FormState,data:FormData) {
  return formResult(async () => {
    const actor = await authorized("early_access.manage");
    const {id,reason} = fields(data,{id:v.uuid,reason:z.string().trim().min(3).max(2000)});
    const email = await transaction(async (client) => {
      const [account] = await rows<{email:string}>("SELECT email FROM lexeme.users WHERE id=$1 FOR UPDATE",[id],client);
      if (!account) throw new InputError("Account not found.");
      const [grant] = await rows<{id:string;request_id:string|null}>(`
        UPDATE lexeme.early_access_grants SET revoked_at=now(),revoked_by=$2,revoke_reason=$3
        WHERE user_id=$1 AND revoked_at IS NULL RETURNING id,request_id
      `,[id,actor.id,reason],client);
      if (!grant) throw new InputError("No active grant remains.");
      await event(client,id,actor.id,"revoked",grant.request_id,grant.id);
      await audit(client,actor.id,"early_access.revoked","grant",grant.id);
      return account.email;
    });
    refresh();
    return "Access revoked." + await notify(email,"revoked");
  });
}
