import { Empty,Intro,Jump,formatDate } from "@/components/portal";
import { Markdown } from "@/components/markdown";
import { releaseCatalog } from "@/lib/releases";
import { viewer } from "@/lib/auth";
import { httpsUrl } from "@/lib/validation";

export const metadata = {title:"Changelog"};

export default async function Page() {
  const {releases} = await releaseCatalog(await viewer());
  return <><Intro label="Releases" title="What’s" accent="changed"><p>Published versions of the Lexeme interpreter.</p></Intro>
    {!releases.length && <Empty>No release notes have been published yet.</Empty>}
    {releases.map((release) => <section key={release.id} className="portal-row">
      <p className="portal-meta">{release.channel} · {formatDate(release.published_at)}</p><h2>{release.version}{release.title ? " — " + release.title : ""}</h2>
      <Markdown source={release.release_notes_markdown ?? ""}/>
      {release.source_url && httpsUrl.safeParse(release.source_url).success && <a className="portal-jump" href={release.source_url}>Source revision ↗</a>}
    </section>)}
    <Jump href="/download">Download Lexeme</Jump>
  </>;
}

export const instant = false;
