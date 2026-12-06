import { ActionForm,Field } from "@/components/forms";
import { Pagination } from "@/components/pagination";
import { Empty,Intro,formatDate } from "@/components/portal";
import { pageNumber,panelUser } from "@/lib/admin";
import { architectures,platforms } from "@/lib/artifact-format";
import { rows } from "@/lib/db";
import { addAsset, assetState,releaseState,saveRelease } from "@/lib/release-actions";
import { accessLevels,channels,sizeLabel,type Asset,type Release } from "@/lib/releases";

export const metadata = {title:"Manage releases"};
const options = (values:readonly string[]):[string,string][] => values.map(value => [value,value.replaceAll("_"," ")]);

function Editor({release}:{release?:Release & {is_featured:boolean}}) {
  return <ActionForm action={saveRelease} submit={release ? "Save release" : "Create draft"}>
    <input type="hidden" name="id" value={release?.id ?? ""}/>
    <Field name="version" label="Version" defaultValue={release?.version} maxLength={64}/>
    <Field name="title" label="Title" defaultValue={release?.title ?? ""} optional maxLength={160}/>
    <Field name="channel" label="Channel" options={options(channels)} defaultValue={release?.channel}/>
    <Field name="access" label="Access level" options={options(accessLevels)} defaultValue={release?.access_level}/>
    <Field name="notes" label="Release notes (Markdown)" type="textarea" defaultValue={release?.release_notes_markdown} optional maxLength={60000}/>
    <Field name="source" label="Source commit or tag URL" type="url" defaultValue={release?.source_url ?? ""} optional/>
    <Field name="featured" label="Featured release" options={[["no","No"],["yes","Yes"]]} defaultValue={release?.is_featured ? "yes" : "no"}/>
  </ActionForm>;
}

export default async function Page({searchParams}:{searchParams:Promise<{page?:string}>}) {
  await panelUser("releases.manage");
  const page = pageNumber((await searchParams).page);
  const releases = await rows<Release & {is_featured:boolean}>("SELECT * FROM lexeme.releases ORDER BY created_at DESC,id LIMIT 26 OFFSET $1",[(page-1)*25]);
  const assets = releases.length
    ? await rows<Asset>(`SELECT id,release_id,filename,platform,architecture,size_bytes,sha256,is_available,file_kind
        FROM lexeme.release_assets WHERE release_id=ANY($1::uuid[]) ORDER BY platform,architecture,filename`,[releases.slice(0,25).map((r) => r.id)])
    : [];
  return <><Intro label="Administration" title="Manage" accent="releases"/>
    <details className="portal-panel portal-band"><summary>Create a draft release</summary><Editor/></details>
    {!releases.length && <Empty>No releases have been created.</Empty>}
    {releases.slice(0,25).map((release) => {
      const files = assets.filter((asset) => asset.release_id === release.id);
      return <section className="portal-row" key={release.id}>
        <p className="portal-meta">{release.is_published ? "Published · " + formatDate(release.published_at) : "Draft"} · {release.channel}</p>
        <h2>{release.version}</h2>
        <details className="portal-panel"><summary>Edit release information</summary><Editor release={release}/></details>
        <ActionForm action={releaseState} submit={release.is_published ? "Unpublish release" : "Publish release"} confirmation="Change the publication status of this release?">
          <input type="hidden" name="id" value={release.id}/><input type="hidden" name="operation" value={release.is_published ? "unpublish" : "publish"}/>
        </ActionForm>
        {!release.is_published && !files.length && <ActionForm action={releaseState} submit="Delete draft" confirmation="Permanently delete this draft?">
          <input type="hidden" name="id" value={release.id}/><input type="hidden" name="operation" value="delete"/>
        </ActionForm>}
        <details className="portal-panel"><summary>Build files ({files.length})</summary>
          {files.map((asset) => <div key={asset.id} className="portal-row">
            <h3>{asset.filename}</h3><p>{asset.platform} · {asset.architecture} · {sizeLabel(asset.size_bytes)} · {asset.is_available ? "Enabled" : "Disabled"}</p>
            <p className="portal-checksum">SHA-256 {asset.sha256 ?? "Unavailable"}</p>
            <ActionForm action={assetState} submit={asset.is_available ? "Disable build" : "Enable build"} confirmation="Change the availability of this build?">
              <input type="hidden" name="id" value={asset.id}/><input type="hidden" name="enabled" value={asset.is_available ? "no" : "yes"}/>
            </ActionForm>
          </div>)}
          <h3>Attach a verified build</h3><p>Use a ZIP, TAR.GZ or raw executable up to 16 MiB. Put lexeme.exe or lexeme at the archive root.</p>
          <ActionForm action={addAsset} submit="Upload build">
            <input type="hidden" name="id" value={release.id}/>
            <Field name="platform" label="Operating system" options={options(platforms)}/>
            <Field name="architecture" label="Architecture" options={options(architectures)}/>
            <Field name="expected" label="SHA-256 from the build source" maxLength={64}/>
            <Field name="file" label="Build file" type="file"/>
          </ActionForm>
        </details>
      </section>;
    })}
    <Pagination path="/admin/releases" page={page} more={releases.length>25}/>
  </>;
}

export const instant = false;
