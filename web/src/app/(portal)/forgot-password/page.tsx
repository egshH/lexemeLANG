import { ActionForm, Field } from "@/components/forms";
import { Intro, Jump } from "@/components/portal";
import { forgot } from "@/lib/account-actions";

export const metadata = {title:"Request reset"};

export default function Page() {
  return <><Intro label="Account" title="Recover your" accent="account"/>
    <ActionForm action={forgot} submit="Request reset"><Field name="email" label="Email" type="email" autoComplete="email"/></ActionForm>
    <Jump href="/login">Sign in</Jump></>;
}
