import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { DM_Mono, Instrument_Serif, Syne } from "next/font/google";
import { Navigation } from "@/components/navigation";
import { viewer } from "@/lib/auth";
import { extraNavigation } from "@/lib/content";
import "./portal.css";

const display = Syne({ subsets: ["latin"], display: "swap", variable:"--lex-display" });
const editorial = Instrument_Serif({ subsets: ["latin"], weight: "400", style: "italic", display: "swap", variable:"--lex-editorial" });
const mono = DM_Mono({ subsets: ["latin"], weight: ["400", "500"], display: "swap", variable:"--lex-mono" });

export const metadata = { title:{default:"Lexeme",template:"%s · Lexeme"},description:"Documentation, examples and builds for the Lexeme programming language." };
export const instant = false;

function PortalShell({children}: {children:React.ReactNode}) {
  return <div className={`lex-portal ${display.variable} ${editorial.variable} ${mono.variable}`}>{children}</div>;
}

async function PortalFrame({children}: {children:React.ReactNode}) {
  await connection();
  const [user,links] = await Promise.all([viewer(),extraNavigation()]);
  const items = [
    {href:"/",label:"Home"},{href:"/about",label:"About"},{href:"/docs",label:"Documentation"},
    {href:"/changelog",label:"Changelog"},{href:"/download",label:"Download"},
    ...(user ? [{href:"/profile",label:"Profile"}] : [{href:"/login",label:"Login"},{href:"/register",label:"Register"}]),
  ];
  return <>
    <a className="portal-skip" href="#main-content">Skip to content</a>
    <header className="portal-header"><div className="portal-header-in">
      <Link href="/" aria-label="Lexeme home"><Image src="/lexeme-logo-horizontal.png" width={737} height={142} alt="Lexeme" priority/></Link>
      <div className="portal-desktop-nav"><Navigation items={items}/></div>
      <details className="portal-mobile-nav"><summary>Menu</summary><Navigation items={items}/></details>
    </div></header>
    <main id="main-content" className="portal-main">{children}</main>
    <footer className="portal-footer"><div><Link href="/">Lexeme</Link><nav aria-label="Footer"><Link href="/examples">Examples</Link><Link href="/early-access">Early Access</Link><a href="https://github.com/egshH/Lexeme">Source ↗</a>
      {links.map((link) => link.external_url
        ? <a key={link.id} href={link.href}>{link.label} ↗</a>
        : <Link key={link.id} href={link.href}>{link.label}</Link>)}
    </nav></div></footer>
  </>;
}

export default function PortalLayout({children}: {children:React.ReactNode}) {
  return <PortalShell><Suspense fallback={<main className="portal-main"><p className="portal-empty" role="status">Loading Lexeme…</p></main>}>
    <PortalFrame>{children}</PortalFrame>
  </Suspense></PortalShell>;
}
