import { ActionForm, Field } from "@/components/forms";
import { Empty, Intro, Jump, formatDate } from "@/components/portal";
import { viewer } from "@/lib/auth";
import { requestAccess } from "@/lib/early-actions";
import { history } from "@/lib/early-access";

export const metadata = {title:"Early Access"};

export default async function Page() {
  const user = await viewer();
  const [requests,grants] = user ? await history(user.id) : [[],[]];
  const pending = requests.some((entry) => entry.status === "pending");
  return <><Intro label="Build access" title="Early" accent="Access"><p>Apply to try restricted builds of the Lexeme interpreter. Tell us what you want to explore or build with the language.</p></Intro>
    {!user ? <><Jump href="/register">Create an account</Jump><Jump href="/login">Sign in</Jump></> :
      <div className="portal-grid"><div>
        <h2>Your access</h2>
        {user.early_access ? <><p>Early Access is active.</p><Jump href="/download">See available builds</Jump></>
          : pending ? <p>Your request is awaiting review.</p>
          : !user.email_verified_at ? <><p>Confirm your email address to apply.</p><Jump href="/profile">Open profile</Jump></>
          : <ActionForm action={requestAccess} submit="Submit request"><Field name="reason" label="How do you plan to use Lexeme?" type="textarea" maxLength={2000}/></ActionForm>}
      </div><div>
        <h2>Request history</h2>
        {!requests.length && <Empty>You have no requests yet.</Empty>}
        {requests.map((entry) => <section key={entry.id} className="portal-row">
          <p className="portal-meta">{entry.status} · {formatDate(entry.created_at)}</p><p>{entry.reason}</p>
          {entry.review_note && <p>Review note: {entry.review_note}</p>}
        </section>)}
        {grants.length > 0 && <h2>Grant history</h2>}
        {grants.map((grant) => <section key={grant.id} className="portal-row"><p className="portal-meta">Granted {formatDate(grant.granted_at)}</p>
          {grant.revoked_at && <p>Revoked {formatDate(grant.revoked_at)}. {grant.revoke_reason}</p>}
        </section>)}
      </div></div>}
  </>;
}

export const instant = false;
