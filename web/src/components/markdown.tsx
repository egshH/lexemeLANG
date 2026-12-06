import type { ReactNode } from "react";
import MarkdownRenderer from "react-markdown";

const keywords = /^(?:let|const|fn|return|if|else|for|break|continue|try|catch|true|false)$/;
const tokens = /(\/\/[^\n]*|"(?:(?:\\.)|[^"\\])*"|\b(?:let|const|fn|return|if|else|for|break|continue|try|catch|true|false)\b|\b[0-9]+\b)/g;

function Highlight({source}: {source:string}) {
  return source.split(tokens).map((token,index) => {
    const kind = index % 2 === 0 ? "" : token.startsWith("//") ? "comment" : token.startsWith('"') ? "str" : keywords.test(token) ? "key" : "num";
    return kind ? <span className={kind} key={index}>{token}</span> : token;
  });
}

export function Code({source,highlight=true}: {source:string;highlight?:boolean}) {
  return <pre className="portal-code" tabIndex={0}><code>{highlight ? <Highlight source={source}/> : source}</code></pre>;
}

function anchor(value: string) {
  return value.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu,"").trim().replace(/\s+/g,"-") || "section";
}

function slugger() {
  const used = new Set<string>();
  return (value:string) => {
    const base = anchor(value);
    let id = base;
    let suffix = 2;
    while (used.has(id)) id = base + "-" + suffix++;
    used.add(id);
    return id;
  };
}

function textOf(children: ReactNode): string {
  if (typeof children === "string" || typeof children === "number") return String(children);
  if (Array.isArray(children)) return children.map(textOf).join("");
  if (children && typeof children === "object" && "props" in children) {
    return textOf((children.props as {children?:ReactNode}).children);
  }
  return "";
}

function headingsOf(source:string) {
  const tocId = slugger();
  let fence: string | undefined;
  const headings: {id:string;title:string}[] = [];
  for (const line of source.split(/\r?\n/)) {
    const marker = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
    if (marker) {
      if (!fence) fence = marker;
      else if (marker[0] === fence[0] && marker.length >= fence.length) fence = undefined;
      continue;
    }
    const match = !fence && /^ {0,3}#{1,3}\s+(.+?)\s*#*\s*$/.exec(line);
    if (!match) continue;
    const title = match[1].replace(/\[([^\]]+)\]\([^)]+\)/g,"$1").replace(/[*_`~]/g,"");
    headings.push({title,id:tocId(title)});
  }
  return headings;
}

export function Markdown({source,toc=false}: {source:string;toc?:boolean}) {
  const slug = slugger();
  const headings = toc ? headingsOf(source) : [];
  const markdown = <MarkdownRenderer skipHtml components={{
    img: () => null,
    h1: ({children}) => <h2 id={slug(textOf(children))}>{children}</h2>,
    h2: ({children}) => <h2 id={slug(textOf(children))}>{children}</h2>,
    h3: ({children}) => <h3 id={slug(textOf(children))}>{children}</h3>,
    pre: ({children}) => <pre className="portal-code" tabIndex={0}>{children}</pre>,
    code: ({className,children}) => <code className={className}>
      {className === "language-lex" ? <Highlight source={textOf(children).replace(/\n$/,"")}/> : children}
    </code>,
  }}>{source}</MarkdownRenderer>;
  return <>{toc && headings.length >= 3 && <nav aria-label="On this page" className="portal-toc">
    <p className="portal-label">On this page</p>{headings.map(({id,title}) => <a key={id} href={"#" + id}>{title}</a>)}
  </nav>}<div className="portal-markdown">{markdown}</div></>;
}
