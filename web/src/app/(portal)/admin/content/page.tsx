import Link from "next/link";
import { ActionForm,Field } from "@/components/forms";
import { Markdown } from "@/components/markdown";
import { Pagination } from "@/components/pagination";
import { Empty,Intro,formatDate } from "@/components/portal";
import { pageNumber,panelUser } from "@/lib/admin";
import { deleteContent,saveContent } from "@/lib/content-actions";
import { rows } from "@/lib/db";

const kinds = ["pages","articles","examples","sections","navigation"] as const;
type Kind = typeof kinds[number];
type Entry = {id:string;slug:string;title:string;summary:string;body:string;status:string;order:number;visible:boolean;relation:string|null;url:string|null;output:string|null;difficulty:string;tags:string[]};
type Option = [string,string];
const status:Option[] = [["draft","Draft"],["published","Published"],["archived","Archived"]];
const visibility:Option[] = [["no","Hidden"],["yes","Visible"]];
const lists:Record<Kind,string> = {
  pages:`SELECT id,slug,title,summary,body_markdown AS body,status FROM lexeme.pages WHERE slug NOT IN ('home','index')`,
  articles:`SELECT a.id,a.slug,a.title,a.summary,a.body_markdown AS body,a.status,a.sort_order AS "order",a.section_id AS relation,
    ARRAY(SELECT t.slug FROM lexeme.article_tags l JOIN lexeme.tags t ON t.id=l.tag_id WHERE l.article_id=a.id ORDER BY t.slug) AS tags FROM lexeme.documentation_articles a`,
  examples:`SELECT e.id,e.slug,e.title,e.description AS summary,e.code AS body,e.status,e.expected_output AS output,e.difficulty,e.article_id AS relation,
    ARRAY(SELECT t.slug FROM lexeme.example_tags l JOIN lexeme.tags t ON t.id=l.tag_id WHERE l.example_id=e.id ORDER BY t.slug) AS tags FROM lexeme.code_examples e`,
  sections:`SELECT id,slug,title,description AS summary,sort_order AS "order",is_published AS visible FROM lexeme.documentation_sections`,
  navigation:`SELECT id::text,label AS title,page_id AS relation,external_url AS url,sort_order AS "order",is_visible AS visible
    FROM lexeme.navigation_items WHERE parent_id IS NULL`,
};

export const metadata = {title:"Manage content"};

function Editor({kind,entry,choices}:{kind:Kind;entry?:Entry;choices:Option[]}) {
  const navigation = kind === "navigation";
  const sections = kind === "sections";
  const prose = kind === "pages" || kind === "articles";
  const hasTags = kind === "articles" || kind === "examples";
  return <ActionForm action={saveContent} submit={entry ? "Save changes" : "Create entry"}>
    <input type="hidden" name="kind" value={kind}/><input type="hidden" name="id" value={entry?.id ?? ""}/>
    <Field name="title" label={navigation ? "Label" : "Title"} defaultValue={entry?.title} maxLength={navigation ? 100 : 160}/>
    {!navigation && <Field name="slug" label="URL slug" defaultValue={entry?.slug} maxLength={sections ? 120 : 160}/>}
    {!navigation && <Field name="summary" label={prose ? "Summary" : "Description"} type="textarea" defaultValue={entry?.summary ?? ""} optional maxLength={1200}/>}
    {(prose || kind === "examples") && <>
      <Field name="body" label={prose ? "Body (Markdown)" : "Lexeme source"} type="textarea" defaultValue={entry?.body ?? ""} optional={prose} maxLength={60000}/>
      <Field name="status" label="Status" options={status} defaultValue={entry?.status ?? "draft"}/>
    </>}
    {kind === "articles" && <Field name="section" label="Documentation section" options={[["","Choose section"],...choices]} defaultValue={entry?.relation ?? ""}/>}
    {kind === "examples" && <>
      <Field name="output" label="Confirmed expected output" type="textarea" defaultValue={entry?.output ?? ""} optional maxLength={10000}/>
      <Field name="difficulty" label="Difficulty" options={[["beginner","Beginner"],["intermediate","Intermediate"],["advanced","Advanced"]]} defaultValue={entry?.difficulty}/>
      <Field name="article" label="Related documentation article" options={[["","None"],...choices]} defaultValue={entry?.relation ?? ""} optional/>
    </>}
    {hasTags && <Field name="tags" label="Tags (comma-separated slugs)" defaultValue={entry?.tags?.join(", ")} maxLength={400} optional/>}
    {(sections || navigation || kind === "articles") && <Field name="order" label="Sort order" type="number" defaultValue={entry?.order ?? 0}/>}
    {(sections || navigation) && <Field name="visible" label="Visibility" options={visibility} defaultValue={entry?.visible ? "yes" : "no"}/>}
    {navigation && <>
      <Field name="page" label="Internal page" options={[["","None"],...choices]} defaultValue={entry?.relation ?? ""} optional/>
      <Field name="url" label="External HTTPS URL" defaultValue={entry?.url ?? ""} type="url" optional/>
    </>}
  </ActionForm>;
}

export default async function Page({searchParams}:{searchParams:Promise<{kind?:string;page?:string;edit?:string}>}) {
  const user = await panelUser("content.manage");
  const filters = await searchParams;
  const kind = kinds.find((value) => value === filters.kind) ?? "articles";
  const page = pageNumber(filters.page);
  const related = kind === "articles" ? "documentation_sections" : kind === "examples" ? "documentation_articles" : kind === "navigation" ? "pages" : "";
  const choices = related ? (await rows<{id:string;title:string}>("SELECT id,title FROM lexeme." + related + " ORDER BY title,id LIMIT 500")).map(({id,title}):Option => [id,title]) : [];
  const items = await rows<Entry>("SELECT * FROM (" + lists[kind] + ") content ORDER BY title,id LIMIT 26 OFFSET $1",[(page-1)*25]);
  const editing = items.find((item) => item.id === filters.edit);
  const revisions = editing && kind === "pages" ? await rows<{version_no:number;created_at:Date;title:string;body_markdown:string}>(
    "SELECT version_no,created_at,title,body_markdown FROM lexeme.page_revisions WHERE page_id=$1 ORDER BY version_no DESC LIMIT 20",[editing.id]) : [];
  return <><Intro label="Administration" title="Manage" accent="content"/>
    <nav className="portal-tabs" aria-label="Content types">
      {kinds.map((value) => <Link key={value} href={"/admin/content?kind=" + value} aria-current={kind === value ? "page" : undefined}>{value[0].toUpperCase()+value.slice(1)}</Link>)}
    </nav>
    <details className="portal-panel portal-band"><summary>Create entry</summary><Editor kind={kind} choices={choices}/></details>
    {editing && <section className="portal-row" aria-label="Edit content">
      <h2>{editing.title}</h2><Editor key={editing.id} kind={kind} entry={editing} choices={choices}/>
      {user.permissions.includes("content.read_drafts") && editing.body && kind !== "examples" && <details className="portal-panel"><summary>Preview Markdown</summary><Markdown source={editing.body}/></details>}
      {revisions.length > 0 && <section className="portal-row"><h3>Revision history</h3>{revisions.map((revision) => <details className="portal-panel" key={revision.version_no}>
        <summary>Version {revision.version_no} · {formatDate(revision.created_at)} · {revision.title}</summary><Markdown source={revision.body_markdown}/>
      </details>)}</section>}
      {editing.status !== "published" && !editing.visible && <ActionForm action={deleteContent} submit="Delete entry" confirmation="Permanently delete this entry?">
        <input type="hidden" name="kind" value={kind}/><input type="hidden" name="id" value={editing.id}/>
      </ActionForm>}
    </section>}
    {!items.length && <Empty>No entries in this section.</Empty>}
    {items.slice(0,25).map((item) => <div key={item.id} className="portal-row">
      <p className="portal-meta">{item.status ?? (item.visible ? "Visible" : "Hidden")}{typeof item.order === "number" ? " · Order " + item.order : ""}</p>
      <Link className="portal-jump" href={"/admin/content?" + new URLSearchParams({kind,page:String(page),edit:item.id})}>{item.title} ↗</Link>
    </div>)}
    <Pagination path="/admin/content" page={page} more={items.length>25} filters={{kind}}/>
  </>;
}

export const instant = false;
