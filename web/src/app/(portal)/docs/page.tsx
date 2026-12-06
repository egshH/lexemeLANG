import { Intro, Jump, Empty } from "@/components/portal";
import { docs } from "@/lib/content";

export const metadata = {title:"Documentation"};

export default async function Page({searchParams}: {searchParams:Promise<{ q?:string }>}) {
  const query = (await searchParams).q;
  const q = typeof query === "string" ? query.trim().slice(0,100) : "";
  const articles = await docs();
  const filtered = articles.filter((item) => [item.title,item.summary,item.section,...item.tags].some((value) => value?.toLowerCase().includes(q.toLowerCase())));
  const sections = [...new Set(filtered.map((item) => item.section))];
  return <><Intro label="Documentation" title="Learn" accent="Lexeme"><p>From your first .lex file to functions, control flow and the built-in tools.</p></Intro>
    <div className="portal-grid portal-docs">
      <aside><Jump href="/download">Install the interpreter</Jump><Jump href="/examples">Browse examples</Jump></aside>
      <div>
        <form className="portal-filter"><label htmlFor="find-docs">Search by article, section or tag</label>
          <input id="find-docs" name="q" type="search" defaultValue={q} maxLength={100}/><button className="portal-button">Search</button>
        </form>
        {!sections.length && <Empty>{q ? "No articles match your search." : "No articles are currently available."}</Empty>}
        {sections.map((section) => <section key={section}><h2>{section}</h2>
          {filtered.filter((item) => item.section === section).map((item) => <div key={item.slug} className="portal-row">
            <Jump href={"/docs/" + item.slug}>{item.title}</Jump>{item.summary && <p>{item.summary}</p>}
            {item.tags.length > 0 && <p className="portal-meta">{item.tags.join(" · ")}</p>}
          </div>)}
        </section>)}
      </div>
    </div></>;
}

export const instant = false;
