import { Field } from "@/components/forms";
import { Pagination } from "@/components/pagination";
import { Empty,Intro,formatDate } from "@/components/portal";
import { pageNumber,panelUser,searchTerm } from "@/lib/admin";
import { rows } from "@/lib/db";

type Event = {origin:string;id:string;event_type:string;entity_type:string|null;entity_id:string|null;username:string|null;created_at:Date};

export const metadata = {title:"Audit log"};

export default async function Page({searchParams}:{searchParams:Promise<{q?:string;page?:string;kind?:string}>}) {
  await panelUser("audit.read");
  const filters = await searchParams;
  const q = searchTerm(filters.q);
  const kind = filters.kind === "site" || filters.kind === "access" ? filters.kind : "";
  const page = pageNumber(filters.page);
  const records = await rows<Event>(`
    SELECT e.origin,e.id,e.event_type,e.entity_type,e.entity_id,u.username,e.created_at FROM (
      SELECT 'site' AS origin,id,event_type,entity_type,entity_id,actor_user_id,created_at FROM lexeme.audit_events
      UNION ALL
      SELECT 'access',id,action,CASE WHEN grant_id IS NOT NULL THEN 'grant' ELSE 'request' END,
        coalesce(grant_id,request_id)::text,actor_user_id,created_at FROM lexeme.early_access_logs
    ) e LEFT JOIN lexeme.users u ON u.id=e.actor_user_id
    WHERE ($1='' OR strpos(lower(e.event_type),lower($1))>0 OR strpos(lower(u.username),lower($1))>0)
      AND ($2='' OR e.origin=$2)
    ORDER BY e.created_at DESC,e.origin,e.id DESC LIMIT 26 OFFSET $3
  `,[q,kind,(page-1)*25]);
  return <><Intro label="Administration" title="Audit" accent="log"/>
    <form className="portal-filter"><Field name="q" label="Event or actor" type="search" defaultValue={q} optional maxLength={100}/>
      <Field name="kind" label="Log" options={[["","All logs"],["site","Site"],["access","Early Access"]]} defaultValue={kind} optional/>
      <button className="portal-button">Filter events</button>
    </form>
    {!records.length && <Empty>No audit events match the filter.</Empty>}
    {records.slice(0,25).map((event) => <section key={event.origin + event.id} className="portal-row">
      <p className="portal-meta">{event.origin === "site" ? "Site" : "Early Access"} · {formatDate(event.created_at)}</p><h2>{event.event_type}</h2>
      <p>{event.username ?? "System"}{event.entity_type && <> · {event.entity_type} {event.entity_id}</>}</p>
    </section>)}
    <Pagination path="/admin/audit" page={page} more={records.length>25} filters={{q,kind}}/>
  </>;
}

export const instant = false;
