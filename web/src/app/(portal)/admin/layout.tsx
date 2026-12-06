import Link from "next/link";
import { adminModules,panelUser } from "@/lib/admin";

export const metadata = {robots:{index:false,follow:false}};

export default async function AdminLayout({children}:{children:React.ReactNode}) {
  const user = await panelUser();
  return <><nav aria-label="Administration" className="portal-tabs">
    {user.roles.includes("admin") && <Link href="/admin">Overview</Link>}
    {adminModules.filter(([, ,permission]) => user.permissions.includes(permission)).map(([slug,label]) => <Link key={slug} href={"/admin/" + slug}>{label}</Link>)}
  </nav>{children}</>;
}
