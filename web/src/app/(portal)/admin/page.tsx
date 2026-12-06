import { Empty, Intro, Jump } from "@/components/portal";
import { redirect } from "next/navigation";
import { adminModules,panelUser } from "@/lib/admin";
import { rows } from "@/lib/db";

export const metadata = {title:"Administration"};

export default async function Page() {
  const user = await panelUser();
  const modules = adminModules.filter(([, ,permission]) => user.permissions.includes(permission));
  if (!user.roles.includes("admin") && modules[0]) redirect("/admin/" + modules[0][0]);
  const pending = user.permissions.includes("early_access.manage")
    ? (await rows<{count:string}>("SELECT count(*) FROM lexeme.early_access_requests WHERE status='pending'"))[0]?.count
    : undefined;
  return <><Intro label="Administration" title="Site" accent="overview"><p>Signed in as {user.username}.</p></Intro>
    {modules.map(([slug,label]) => <div key={slug} className="portal-row"><Jump href={"/admin/" + slug}>{label}</Jump>
      {slug === "requests" && <p>{pending} pending</p>}</div>)}
    {!modules.length && <Empty>No management permissions are assigned to your account.</Empty>}
  </>;
}

export const instant = false;
