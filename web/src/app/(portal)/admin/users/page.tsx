import { ActionForm,Field } from "@/components/forms";
import { Pagination } from "@/components/pagination";
import { Empty,Intro,formatDate } from "@/components/portal";
import { pageNumber,panelUser,searchTerm } from "@/lib/admin";
import { rows } from "@/lib/db";
import { revokeAccess } from "@/lib/early-actions";
import { accountAccess } from "@/lib/manage-actions";

type Account = {id:string;username:string;email:string;status:string;email_verified_at:Date|null;roles:string[];permissions:string[];active:boolean};

export const metadata = {title:"Manage users"};

export default async function Page({searchParams}:{searchParams:Promise<{q?:string;page?:string}>}) {
  const actor = await panelUser("users.manage");
  const filters = await searchParams;
  const q = searchTerm(filters.q);
  const page = pageNumber(filters.page);
  const people = await rows<Account>(`
    SELECT u.id,u.username,u.email,u.status,u.email_verified_at,
      ARRAY(SELECT r.code FROM lexeme.user_roles ur JOIN lexeme.roles r ON r.id=ur.role_id WHERE ur.user_id=u.id ORDER BY r.code) AS roles,
      ARRAY(SELECT DISTINCT p.code FROM lexeme.user_roles ur JOIN lexeme.role_permissions rp USING(role_id)
        JOIN lexeme.permissions p ON p.id=rp.permission_id WHERE ur.user_id=u.id ORDER BY p.code) AS permissions,
      EXISTS(SELECT 1 FROM lexeme.early_access_grants WHERE user_id=u.id AND revoked_at IS NULL) AS active
    FROM lexeme.users u WHERE $1='' OR strpos(lower(u.username),lower($1))>0 OR strpos(lower(u.email),lower($1))>0
    ORDER BY u.created_at DESC,u.id LIMIT 26 OFFSET $2
  `,[q,(page-1)*25]);
  const admin = actor.roles.includes("admin");
  return <><Intro label="Administration" title="Manage" accent="users"/>
    <form className="portal-filter"><Field name="q" label="Find by username or email" defaultValue={q} maxLength={100} type="search" optional/><button className="portal-button">Search</button></form>
    {!people.length && <Empty>No accounts match your search.</Empty>}
    {people.slice(0,25).map((person) => {
      const editable = person.id !== actor.id && person.status !== "deleted" && (admin || !person.roles.includes("admin"));
      const actions:[string,string][] = person.status === "blocked" ? [["unblock","Unblock account"]] : [["block","Block account"]];
      if (admin) {
        for (const role of ["editor","admin"]) {
          if (person.roles.includes(role)) actions.push(["revoke_" + role,"Revoke " + role + " role"]);
          else if (person.status === "active" && person.email_verified_at) actions.push(["grant_" + role,"Grant " + role + " role"]);
        }
      }
      return <section className="portal-row" key={person.id}>
        <p className="portal-meta">{person.status} · {person.roles.join(", ") || "No roles"}</p><h2>{person.username}</h2>
        <p>{person.email} · {person.email_verified_at ? "Confirmed " + formatDate(person.email_verified_at) : "Unconfirmed"}</p>
        <p>Early Access: {person.active ? "Active" : "No active grant"}</p><p className="portal-meta">{person.permissions.join(", ")}</p>
        {editable && <details className="portal-panel"><summary>Change account access</summary>
          <ActionForm action={accountAccess} submit="Apply account change" confirmation="Apply this account access change?">
            <input type="hidden" name="id" value={person.id}/>
            <Field name="operation" label="Action" options={[["","Choose action"],...actions]}/>
          </ActionForm>
        </details>}
        {person.active && actor.permissions.includes("early_access.manage") && <details className="portal-panel"><summary>Revoke Early Access</summary>
          <ActionForm action={revokeAccess} submit="Revoke access" confirmation="Revoke this user’s access to restricted builds?">
            <input type="hidden" name="id" value={person.id}/><Field name="reason" label="Revocation reason" maxLength={2000}/>
          </ActionForm>
        </details>}
      </section>;
    })}
    <Pagination path="/admin/users" page={page} more={people.length>25} filters={{q}}/>
  </>;
}

export const instant = false;
