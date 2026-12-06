import { Code } from "@/components/markdown";
import { Empty,Intro,Jump } from "@/components/portal";
import { viewer } from "@/lib/auth";
import { allowed,releaseCatalog,sizeLabel } from "@/lib/releases";

export const metadata = {title:"Download"};
const systems:[string,string][] = [["","All operating systems"],["windows","Windows"],["linux","Linux"],["macos","macOS"]];

export default async function Page({searchParams}:{searchParams:Promise<{os?:string}>}) {
  const {os} = await searchParams;
  const system = systems.some(([value]) => value === os) ? os : "";
  const user = await viewer();
  const {releases,assets,enabled} = await releaseCatalog(user);
  const visible = assets.filter((asset) => !system || asset.platform === system);
  const restricted = releases.some((release) => !allowed(release.access_level,user));
  return <><Intro label="Command-line interpreter" title="Download" accent="Lexeme"><p>Choose your operating system and architecture to run .lex scripts locally.</p></Intro>
    <div className="portal-grid"><section>
      <h2>Published builds</h2>
      <form className="portal-filter"><label htmlFor="system">Operating system</label>
        <select id="system" name="os" defaultValue={system}>{systems.map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select>
        <button className="portal-button">Filter builds</button>
      </form>
      {!enabled ? <Empty>Downloads are currently paused.</Empty> : !visible.length && <Empty>No builds available yet{system ? " for this operating system." : "."}</Empty>}
      {restricted && <div className="portal-band"><p>Some published builds require Early Access.</p><Jump href="/early-access">Request Early Access</Jump></div>}
      {enabled && releases.map((release) => {
        const files = visible.filter((asset) => asset.release_id === release.id);
        if (!files.length) return null;
        return <section className="portal-row" key={release.id}><p className="portal-meta">{release.channel} · {release.access_level.replaceAll("_"," ")}</p>
          <h3>{release.version}{release.title ? " — " + release.title : ""}</h3>
          {files.map((asset) => <div className="portal-row" key={asset.id}>
            <a className="portal-jump" href={"/api/download/" + asset.id}>{asset.filename} ↓</a>
            <p>{systems.find(([value]) => value === asset.platform)?.[1] ?? asset.platform} · {asset.architecture} · {sizeLabel(asset.size_bytes)}</p>
            <p className="portal-checksum">SHA-256 {asset.sha256}</p>
          </div>)}
        </section>;
      })}
    </section><section>
      <h2>Run your first script</h2><p>Extract the archive. From the extracted folder, use one of these commands to run your .lex file.</p>
      <h3>Windows PowerShell</h3><Code source={".\\lexeme.exe hello.lex"} highlight={false}/>
      <h3>Linux or macOS</h3><Code source={"chmod +x lexeme\n./lexeme hello.lex"} highlight={false}/>
      <p>Run the same executable without a filename to open the REPL.</p>
      <h3>Build from source</h3><Code source={"git clone https://github.com/egshH/Lexeme.git\ncd Lexeme/cmd/lexeme\ngo install"} highlight={false}/>
      <Jump href="/docs">Read the documentation</Jump><Jump href="/changelog">Release notes</Jump>
    </section></div>
  </>;
}

export const instant = false;
