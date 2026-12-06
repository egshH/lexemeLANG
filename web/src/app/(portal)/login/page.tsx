import { ActionForm, Field } from "@/components/forms";
import { Intro, Jump } from "@/components/portal";
import { login } from "@/lib/account-actions";
import { viewer } from "@/lib/auth";
import { redirect } from "next/navigation";

export const metadata = {title:"Sign in"};

export default async function Page() {
  if (await viewer()) redirect("/profile");
  return <><Intro label="Account" title="Sign" accent="in"/>
    <ActionForm action={login} submit="Sign in"><Field name="email" label="Email" type="email" autoComplete="username"/><Field name="password" label="Password" type="password" autoComplete="current-password"/></ActionForm>
    <Jump href="/forgot-password">Forgot your password?</Jump><Jump href="/register">Create an account</Jump></>;
}

export const instant = false;
