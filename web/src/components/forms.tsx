"use client";

import { useActionState, useEffect, useId, useState, type ReactNode } from "react";
import type { FormState } from "@/lib/action-state";

export function ActionForm({ action, submit, children, confirmation, replaceOnSuccess = false }:{
  action:(state:FormState,data:FormData)=>Promise<FormState>; submit:string; children?:ReactNode; confirmation?:string; replaceOnSuccess?:boolean;
}) {
  const [state,dispatch,pending] = useActionState(action,{});
  return <form className="portal-form" action={dispatch} onSubmit={(event) => {
    if (confirmation && !window.confirm(confirmation)) event.preventDefault();
  }}>
    {state.error && <p className="portal-error" role="alert">{state.error}</p>}
    {state.success && <p className="portal-success" role="status">{state.success}</p>}
    {!(replaceOnSuccess && state.success) && <>
      {children}
      <button className="portal-button" disabled={pending}>{pending ? "Working…" : submit}</button>
    </>}
  </form>;
}

export function Field({ name,label,type = "text",defaultValue,optional = false,maxLength,autoComplete,options,pattern,description,value,onValueChange }:{
  name:string;label:string;type?:string;defaultValue?:string|number;optional?:boolean;maxLength?:number;autoComplete?:string;options?:[string,string][];
  pattern?:string;description?:string;value?:string;onValueChange?:(value:string)=>void;
}) {
  const id = useId();
  return <div className="portal-field">
    <label htmlFor={id}>{label}</label>
    {options ? <select id={id} name={name} defaultValue={defaultValue} required={!optional}>
      {options.map(([value,text]) => <option key={value} value={value}>{text}</option>)}
    </select> : type === "textarea"
      ? <textarea id={id} name={name} defaultValue={defaultValue} required={!optional} maxLength={maxLength} rows={4}/>
      : <input id={id} name={name} type={type} defaultValue={defaultValue} required={!optional} maxLength={maxLength} autoComplete={autoComplete}
        pattern={pattern} aria-describedby={description ? id + "-description" : undefined} value={value}
        onChange={onValueChange ? (event) => onValueChange(event.target.value) : undefined}/>}
    {description && <p className="portal-meta" id={id + "-description"}>{description}</p>}
  </div>;
}

export function PasswordPair() {
  return <>
    <Field name="password" label="New password (at least 12 characters)" type="password" autoComplete="new-password" maxLength={128}/>
    <Field name="confirm" label="Confirm password" type="password" autoComplete="new-password" maxLength={128}/>
  </>;
}

export function RegistrationForm({action}: {action:(state:FormState,data:FormData)=>Promise<FormState>}) {
  const [username,setUsername] = useState("");
  const [email,setEmail] = useState("");
  return <ActionForm action={action} submit="Create account" replaceOnSuccess>
    <Field name="username" label="Username" autoComplete="username" maxLength={32} pattern="[A-Za-z0-9_]{3,32}"
      description="Use 3–32 characters: Latin letters (A–Z), digits or underscores." value={username} onValueChange={setUsername}/>
    <Field name="email" label="Email" type="email" autoComplete="email" value={email} onValueChange={setEmail}/>
    <PasswordPair/>
  </ActionForm>;
}

export function EmailLinkForm({action,reset}: {action:(state:FormState,data:FormData)=>Promise<FormState>;reset?:boolean}) {
  const [link,setLink] = useState<{purpose:string;token:string;revision:number}|null|undefined>();
  useEffect(() => {
    let frame = 0;
    function readLink() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const [purpose,token] = window.location.hash.slice(1).split(".");
        const valid = /^[A-Za-z0-9_-]{43}$/.test(token ?? "") &&
          (reset ? purpose === "reset_password" : ["verify_email","change_email"].includes(purpose));
        if (window.location.hash) window.history.replaceState(window.history.state,"",window.location.pathname + window.location.search);
        setLink((previous) => valid ? {purpose,token,revision:(previous?.revision ?? 0)+1} : null);
      });
    }
    readLink();
    window.addEventListener("hashchange",readLink);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("hashchange",readLink);
    };
  },[reset]);
  if (link === undefined) return <p role="status">Reading your link…</p>;
  if (!link) return <p>Open the complete link in the email from Lexeme.</p>;
  return <ActionForm key={link.revision} action={action} submit={reset ? "Change password" : "Confirm email"} replaceOnSuccess>
    <input type="hidden" name="token" value={link.token}/>
    <input type="hidden" name="purpose" value={link.purpose}/>
    {reset && <PasswordPair/>}
  </ActionForm>;
}
