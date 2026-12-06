import Link from "next/link";
import type { ReactNode } from "react";

export function Intro({label,title,accent,children}: {label:string;title:string;accent?:string;children?:ReactNode}) {
  return <header className="portal-intro">
    <div>
      <p className="portal-label">{label}</p>
      <h1>{title}{accent && <> <em>{accent}</em></>}</h1>
      {children && <div className="portal-lead">{children}</div>}
    </div>
    {children && accent && label !== "Account" && label !== "Administration" &&
      <svg className="portal-strands" viewBox="0 0 282 124" fill="none" aria-hidden="true" focusable="false">
        <path d="M1 25h42c50 0 58 51 98 51s48-43 96-43h44M1 36h41c49 0 61 48 100 48s51-40 95-40h44M1 47h40c50 0 65 45 102 45s54-37 94-37h44M1 58h40c49 0 68 42 103 42 38 0 56-34 93-34h44M1 69h41c48 0 68 39 103 39 38 0 59-31 94-31h42"/>
        <path d="M1 94h43C93 94 102 22 142 22c46 0 49 67 95 67h44M1 105h42c49 0 55-72 99-72 43 0 49 67 95 67h44M1 116h41c48 0 56-72 100-72 45 0 49 67 96 67h43"/>
      </svg>}
  </header>;
}

export function Empty({children}: {children:ReactNode}) {
  return <p className="portal-empty">{children}</p>;
}

export function Jump({href,children}: {href:string;children:ReactNode}) {
  return <Link className="portal-jump" href={href}>{children} <span aria-hidden>↗</span></Link>;
}

export function formatDate(date: Date | null) {
  return date ? new Intl.DateTimeFormat("en",{ dateStyle:"medium",timeZone:"UTC" }).format(date) : "—";
}
