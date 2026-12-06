import { Code } from "@/components/markdown";
import { Empty, Intro, Jump } from "@/components/portal";
import { examples } from "@/lib/content";

export const metadata = {title:"Examples"};

export default async function Page() {
  const entries = await examples();
  return <><Intro label="Documentation" title="Lexeme" accent="examples"><p>Read the source, then run each example with the interpreter.</p></Intro>
    <Jump href="/docs">Read the documentation</Jump>
    {!entries.length && <Empty>No examples are currently available.</Empty>}
    {entries.map((item) => <section className="portal-row" key={item.slug}>
      <p className="portal-meta">{[item.difficulty,...item.tags].join(" · ")}</p><h2>{item.title}</h2><p>{item.description}</p>
      <Code source={item.code}/>{item.expected_output && <><h3>Expected output</h3><Code source={item.expected_output} highlight={false}/></>}
    </section>)}
  </>;
}

export const instant = false;
