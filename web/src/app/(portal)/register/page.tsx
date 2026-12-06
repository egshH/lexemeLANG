import { RegistrationForm } from "@/components/forms";
import { Intro, Jump } from "@/components/portal";
import { register } from "@/lib/account-actions";
import { viewer } from "@/lib/auth";
import { redirect } from "next/navigation";

export const metadata = {title:"Create account"};

export default async function Page() {
  if (await viewer()) redirect("/profile");
  return <><Intro label="Account" title="Create an" accent="account"/>
    <RegistrationForm action={register}/>
    <Jump href="/login">Sign in</Jump></>;
}

export const instant = false;
