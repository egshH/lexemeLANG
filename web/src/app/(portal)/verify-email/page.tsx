import { EmailLinkForm } from "@/components/forms";
import { Intro, Jump } from "@/components/portal";
import { verify } from "@/lib/account-actions";

export const metadata = {title:"Confirm your email",robots:{index:false,follow:false}};

export default function Page() {
  return <><Intro label="Account" title="Confirm your" accent="email"/>
    <EmailLinkForm action={verify}/><Jump href="/login">Sign in</Jump></>;
}
