import { EmailLinkForm } from "@/components/forms";
import { Intro, Jump } from "@/components/portal";
import { reset } from "@/lib/account-actions";

export const metadata = {title:"Choose a new password",robots:{index:false,follow:false}};

export default function Page() {
  return <><Intro label="Account" title="Choose a new" accent="password"/>
    <EmailLinkForm action={reset} reset/><Jump href="/login">Sign in</Jump></>;
}
