import { notFound } from "next/navigation";
import { Intro } from "@/components/portal";
import { Markdown } from "@/components/markdown";
import { publishedPage } from "@/lib/content";

export default async function Page({params}:{params:Promise<{slug:string}>}) {
  const item = await publishedPage((await params).slug);
  if (!item) notFound();
  return <><Intro label="Lexeme" title={item.title}>{item.summary && <p>{item.summary}</p>}</Intro>
    <Markdown source={item.body_markdown ?? ""} toc/>
  </>;
}

export const instant = false;
