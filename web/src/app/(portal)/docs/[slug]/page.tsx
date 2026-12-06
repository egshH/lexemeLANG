import { notFound } from "next/navigation";
import { Intro, Jump } from "@/components/portal";
import { Markdown } from "@/components/markdown";
import { article, docs } from "@/lib/content";

type Props = {params:Promise<{slug:string}>};

export async function generateMetadata({params}:Props) {
  const entry = await article((await params).slug);
  return {title:entry?.title ?? "Documentation",description:entry?.summary};
}

export default async function Page({params}:Props) {
  const {slug} = await params;
  const entry = await article(slug);
  if (!entry) notFound();
  const related = (await docs()).filter((item) => item.slug !== slug)
    .sort((a,b) => Number(b.section_slug === entry.section_slug) - Number(a.section_slug === entry.section_slug)).slice(0,5);
  return <><Intro label={entry.section} title={entry.title}>{entry.summary && <p>{entry.summary}</p>}</Intro>
    <div className="portal-grid portal-docs">
      <aside><Jump href="/docs">All documentation</Jump><Jump href="/examples">Examples</Jump><Jump href="/download">Download</Jump>
        {related.length > 0 && <><h3>Keep reading</h3>{related.map((item) => <div key={item.slug}><Jump href={"/docs/" + item.slug}>{item.title}</Jump></div>)}</>}
      </aside>
      <article><Markdown source={entry.body_markdown ?? ""} toc/></article>
    </div></>;
}

export const instant = false;
