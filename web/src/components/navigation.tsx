"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function Navigation({items}: {items:{href:string;label:string}[]}) {
  const path = usePathname();
  return <nav aria-label="Main navigation">
    {items.map(({href,label}) => {
      const active = path === href || (href !== "/" && path.startsWith(href + "/"));
      return <Link key={href} href={href} aria-current={active ? "page" : undefined}
        onClick={(event) => event.currentTarget.closest("details")?.removeAttribute("open")}>{label}</Link>;
    })}
  </nav>;
}
