import { ActionForm, Field } from "@/components/forms";
import { Empty, Intro, formatDate } from "@/components/portal";
import { Pagination } from "@/components/pagination";
import { pageNumber,panelUser } from "@/lib/admin";
import { queue } from "@/lib/early-access";
import { reviewAccess,revokeAccess } from "@/lib/early-actions";

export const metadata = {title:"Early Access requests"};

export default async function Page({searchParams}:{searchParams:Promise<{status?:string;page?:string}>}) {
  await panelUser("early_access.manage");
  const filters = await searchParams;
  const page = pageNumber(filters.page);
  const status = ["pending","approved","rejected"].includes(filters.status ?? "") ? filters.status! : "";
  const entries = await queue(status,(page-1)*25);
  const statuses:[string,string][] = [["","All statuses"],["pending","Pending"],["approved","Approved"],["rejected","Rejected"]];
  return <><Intro label="Administration" title="Access" accent="requests"/>
    <form className="portal-filter"><Field name="status" label="Status" options={statuses} defaultValue={status} optional/><button className="portal-button">Filter</button></form>
    {!entries.length && <Empty>No requests match the filter.</Empty>}
    {entries.slice(0,25).map((entry) => <section className="portal-row" key={entry.id}>
      <p className="portal-meta">{entry.status} · {formatDate(entry.created_at)}</p><h2>{entry.username}</h2><p>{entry.reason}</p>
      {entry.reviewed_at && <p>Reviewed {formatDate(entry.reviewed_at)}. {entry.review_note}</p>}
      {entry.status === "pending" && <ActionForm action={reviewAccess} submit="Save decision" confirmation="Save this Early Access decision?">
        <input type="hidden" name="id" value={entry.id}/><Field name="decision" label="Decision" options={[["","Choose decision"],["approved","Approve"],["rejected","Reject"]]}/>
        <Field name="note" label="Note to applicant" type="textarea" optional maxLength={2000}/>
      </ActionForm>}
      {entry.active && entry.status === "approved" && <details className="portal-panel"><summary>Revoke grant</summary>
        <ActionForm action={revokeAccess} submit="Revoke access" confirmation="Revoke this user’s access to restricted builds?">
          <input type="hidden" name="id" value={entry.user_id}/><Field name="reason" label="Revocation reason" maxLength={2000}/>
        </ActionForm></details>}
    </section>)}
    <Pagination path="/admin/requests" page={page} more={entries.length>25} filters={{status}}/>
  </>;
}

export const instant = false;
