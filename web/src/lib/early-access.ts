import "server-only";
import { rows } from "./db";

export type Request = {id:string;user_id:string;username:string;reason:string;status:string;review_note:string|null;reviewed_at:Date|null;created_at:Date;active:boolean};
export type Grant = {id:string;granted_at:Date;revoked_at:Date|null;revoke_reason:string|null};

export function history(userId: string) {
  return Promise.all([
    rows<Request>("SELECT id,reason,status,review_note,reviewed_at,created_at FROM lexeme.early_access_requests WHERE user_id=$1 ORDER BY created_at DESC LIMIT 50",[userId]),
    rows<Grant>("SELECT id,granted_at,revoked_at,revoke_reason FROM lexeme.early_access_grants WHERE user_id=$1 ORDER BY granted_at DESC LIMIT 50",[userId]),
  ]);
}

export function queue(status: string, offset: number) {
  return rows<Request>(`
    SELECT q.*,u.username,EXISTS(SELECT 1 FROM lexeme.early_access_grants g WHERE g.user_id=u.id AND g.revoked_at IS NULL) AS active
    FROM lexeme.early_access_requests q JOIN lexeme.users u ON u.id=q.user_id
    WHERE ($1='' OR q.status=$1) ORDER BY q.created_at DESC,q.id LIMIT 26 OFFSET $2
  `,[status,offset]);
}
