import "server-only";
import { connection } from "next/server";
import { databaseReady, rows } from "./db";
import { httpsUrl } from "./validation";

export type Article = { slug:string;title:string;summary:string|null;body_markdown:string;section:string;section_slug:string;tags:string[] };
export type Example = {slug:string;title:string;description:string|null;code:string;expected_output:string|null;difficulty:string;tags:string[]};

const articleProjection = `
  SELECT a.slug,a.title,a.summary,a.body_markdown,s.title AS section,s.slug AS section_slug,
    ARRAY(SELECT t.name FROM lexeme.article_tags at JOIN lexeme.tags t ON t.id=at.tag_id WHERE at.article_id=a.id ORDER BY t.name) AS tags
  FROM lexeme.documentation_articles a JOIN lexeme.documentation_sections s ON s.id=a.section_id
  WHERE s.is_published AND a.status='published' AND coalesce(a.published_at,'-infinity') <= now()
`;

export async function docs() {
  await connection();
  return databaseReady() ? rows<Article>(articleProjection + " ORDER BY s.sort_order,s.slug,a.sort_order,a.slug LIMIT 500") : [];
}

export async function article(slug: string) {
  await connection();
  return databaseReady() ? (await rows<Article>(articleProjection + " AND a.slug=$1",[slug]))[0] : undefined;
}

export async function examples() {
  await connection();
  return databaseReady() ? rows<Example>(`
    SELECT e.slug,e.title,e.description,e.code,e.expected_output,e.difficulty,
      ARRAY(SELECT t.name FROM lexeme.example_tags et JOIN lexeme.tags t ON t.id=et.tag_id WHERE et.example_id=e.id ORDER BY t.name) AS tags
    FROM lexeme.code_examples e WHERE e.status='published' ORDER BY e.created_at,e.slug LIMIT 200
  `) : [];
}

export async function publishedPage(slug:string) {
  await connection();
  if (!databaseReady()) return;
  return (await rows<{title:string;summary:string|null;body_markdown:string}>(`
    SELECT title,summary,body_markdown FROM lexeme.pages
    WHERE slug=$1 AND slug NOT IN ('home','index','download') AND status='published'
      AND coalesce(published_at,'-infinity')<=now()
  `,[slug]))[0];
}

export const about = () => publishedPage("about");

export async function extraNavigation() {
  if (!databaseReady()) return [];
  const items = await rows<{id:number;label:string;external_url:string|null;slug:string|null}>(`
    SELECT n.id,n.label,n.external_url,p.slug FROM lexeme.navigation_items n
    LEFT JOIN lexeme.pages p ON n.page_id=p.id
    WHERE n.parent_id IS NULL AND n.is_visible
      AND (n.page_id IS NULL OR (p.status='published' AND coalesce(p.published_at,'-infinity')<=now()))
    ORDER BY n.sort_order,n.id LIMIT 30
  `);
  const routes:Record<string,string> = {about:"/about",home:"/",index:"/",download:"/download"};
  return items.flatMap((item) => {
    if (item.slug) return [{...item,href:routes[item.slug] ?? "/info/" + encodeURIComponent(item.slug)}];
    return item.external_url && httpsUrl.safeParse(item.external_url).success ? [{...item,href:item.external_url}] : [];
  });
}
