import { ActionForm, Field, PasswordPair } from "@/components/forms";
import { Intro, Jump, formatDate } from "@/components/portal";
import { changeOwnEmail,changeOwnPassword,logout,profile,resend } from "@/lib/account-actions";
import { canViewPanel,signedIn } from "@/lib/auth";
import { releaseCatalog,sizeLabel } from "@/lib/releases";

export const metadata = {title:"Profile",robots:{index:false,follow:false}};

export default async function Page() {
  const user = await signedIn();
  const {assets,releases,enabled} = await releaseCatalog(user);
  return <><Intro label="Account" title="Your" accent="profile"><p>{user.display_name ?? user.username}</p></Intro>
    <div className="portal-grid"><div>
      <h2>Public details</h2>
      <ActionForm action={profile} submit="Save profile">
        <Field name="username" label="Username" defaultValue={user.username} maxLength={32}/>
        <Field name="display_name" label="Display name" defaultValue={user.display_name ?? ""} optional maxLength={80}/>
        <Field name="bio" label="Bio" type="textarea" defaultValue={user.bio ?? ""} optional maxLength={500}/>
        <Field name="avatar_url" label="Avatar HTTPS URL" type="url" defaultValue={user.avatar_url ?? ""} optional/>
      </ActionForm>
    </div><div>
      <h2>Account access</h2>
      <p>{user.email} · {user.email_verified_at ? "Confirmed" : "Unconfirmed"}</p>
      <p>Last sign-in: {formatDate(user.last_login_at)}</p>
      {!user.email_verified_at && <ActionForm action={resend} submit="Resend confirmation"/>}
      <p>Early Access: {user.early_access ? "Active" : "No active grant"}</p>
      <Jump href="/early-access">Early Access status</Jump><Jump href="/download">Available builds</Jump>
      {enabled && assets.length > 0 && <ul aria-label="Builds available to your account">
        {assets.map((asset) => <li key={asset.id}>
          <a className="portal-jump" href={"/api/download/" + asset.id}>{asset.filename} ↓</a>
          <span className="portal-meta">{releases.find((release) => release.id === asset.release_id)?.version} · {asset.platform} · {asset.architecture} · {sizeLabel(asset.size_bytes)}</span>
        </li>)}
      </ul>}
      {canViewPanel(user) && <Jump href="/admin">Administration</Jump>}
      <form className="portal-form" action={logout}><button className="portal-button">Sign out</button></form>
    </div></div>
    <div className="portal-grid"><section>
      <h2>Change password</h2>
      <ActionForm action={changeOwnPassword} submit="Change password">
        <Field name="current" label="Current password" type="password" autoComplete="current-password"/><PasswordPair/>
      </ActionForm>
    </section><section>
      <h2>Change email</h2>
      <ActionForm action={changeOwnEmail} submit="Send confirmation">
        <Field name="email" label="New email" type="email" autoComplete="email"/>
        <Field name="current" label="Current password" type="password" autoComplete="current-password"/>
      </ActionForm>
    </section></div></>;
}

export const instant = false;
