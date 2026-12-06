"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { PoolClient } from "pg";
import { authorized,fields,formResult } from "./action";
import type { FormState } from "./action-state";
import { audit,InputError,rows,transaction } from "./db";
import * as v from "./validation";

const kinds = ["pages","articles","examples","sections","navigation"] as const;
const tables = {
  pages:"lexeme.pages",articles:"lexeme.documentation_articles",examples:"lexeme.code_examples",
  sections:"lexeme.documentation_sections",navigation:"lexeme.navigation_items",
};
const status = z.enum(["draft","published","archived"]);
const order = z.coerce.number().int().min(-10000).max(10000);
const idOrNew = z.union([z.literal(""),v.uuid]);
const navId = z.string().regex(/^[1-9][0-9]{0,8}$/);
const visibility = z.enum(["yes","no"]);
const base = {id:idOrNew,slug:v.slug,title:z.string().trim().min(1).max(160)};
const prose = {...base,summary:z.string().trim().max(1200),body:z.string().max(60000),status};
const tags = z.string().trim().max(400);
type Saved = {id:string};

async function requireSaved(result:Saved[]) {
  if (!result[0]) throw new InputError("Content entry not found.");
  return result[0].id;
}

async function saveTags(db:PoolClient,id:string,text:string,kind:"articles"|"examples") {
  const values = [...new Set(text.split(",").map((value) => value.trim().toLowerCase()).filter(Boolean))];
  if (values.length > 10 || values.some((value) => !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) || value.length > 64)) {
    throw new InputError("Enter up to ten comma-separated tags using letters, numbers and dashes.");
  }
  const link = kind === "articles" ? "lexeme.article_tags" : "lexeme.example_tags";
  const column = kind === "articles" ? "article_id" : "example_id";
  await rows("DELETE FROM " + link + " WHERE " + column + "=$1",[id],db);
  for (const tag of values.sort()) {
    await rows("INSERT INTO lexeme.tags(slug,name) VALUES($1,$1) ON CONFLICT DO NOTHING",[tag],db);
    const [existing] = await rows<{id:number}>("SELECT id FROM lexeme.tags WHERE slug=$1 ORDER BY id LIMIT 1",[tag],db);
    if (!existing) throw new InputError("This tag name is already assigned.");
    await rows("INSERT INTO " + link + "(" + column + ",tag_id) VALUES($1,$2)",[id,existing.id],db);
  }
}

function refresh() {
  revalidatePath("/admin/content");
  revalidatePath("/about");
  revalidatePath("/docs");
  revalidatePath("/docs/[slug]","page");
  revalidatePath("/info/[slug]","page");
  revalidatePath("/examples");
  revalidatePath("/(portal)","layout");
}

export async function saveContent(_:FormState,data:FormData) {
  return formResult(async () => {
    const actor = await authorized("content.manage");
    const {kind} = fields(data,{kind:z.enum(kinds)});
    const saved = await transaction(async (db) => {
      let id:string;
      switch(kind) {
        case "pages": {
          const value = fields(data,prose);
          if (!value.id && ["home","index"].includes(value.slug)) throw new InputError("The home page is maintained in the site source.");
          if (value.id) {
            const [existing] = await rows<{title:string;body_markdown:string|null}>(`
              SELECT title,body_markdown FROM lexeme.pages WHERE id=$1 AND slug NOT IN ('home','index') FOR UPDATE
            `,[value.id],db);
            if (!existing) throw new InputError("Content entry not found.");
            await rows(`INSERT INTO lexeme.page_revisions(page_id,version_no,title,body_markdown)
              VALUES($1,1,$2,$3) ON CONFLICT(page_id,version_no) DO NOTHING`,
              [value.id,existing.title,existing.body_markdown ?? ""],db);
          }
          const input = [value.slug,value.title,value.summary,value.body,value.status];
          id = await requireSaved(value.id
            ? await rows<Saved>(`UPDATE lexeme.pages SET slug=$1,title=$2,summary=$3,body_markdown=$4,status=$5,
                published_at=CASE WHEN $5::varchar='published' THEN coalesce(published_at,now()) ELSE NULL END WHERE id=$6
                AND slug NOT IN ('home','index') RETURNING id`,[...input,value.id],db)
            : await rows<Saved>(`INSERT INTO lexeme.pages(slug,title,summary,body_markdown,status,author_user_id,published_at)
                VALUES($1,$2,$3,$4,$5,$6,CASE WHEN $5::varchar='published' THEN now() END) RETURNING id`,[...input,actor.id],db));
          await rows(`INSERT INTO lexeme.page_revisions(page_id,version_no,title,body_markdown,changed_by)
            SELECT $1,coalesce(max(version_no),0)+1,$2,$3,$4 FROM lexeme.page_revisions WHERE page_id=$1`,
            [id,value.title,value.body,actor.id],db);
          break;
        }
        case "articles": {
          const value = fields(data,{...prose,section:v.uuid,order,tags});
          const input = [value.slug,value.title,value.summary,value.body,value.status,value.section,value.order];
          id = await requireSaved(value.id
            ? await rows<Saved>(`UPDATE lexeme.documentation_articles SET slug=$1,title=$2,summary=$3,body_markdown=$4,status=$5,section_id=$6,
                sort_order=$7,published_at=CASE WHEN $5::varchar='published' THEN coalesce(published_at,now()) ELSE NULL END WHERE id=$8 RETURNING id`,[...input,value.id],db)
            : await rows<Saved>(`INSERT INTO lexeme.documentation_articles(slug,title,summary,body_markdown,status,section_id,sort_order,author_user_id,published_at)
                VALUES($1,$2,$3,$4,$5,$6,$7,$8,CASE WHEN $5::varchar='published' THEN now() END) RETURNING id`,[...input,actor.id],db));
          await saveTags(db,id,value.tags,kind);
          break;
        }
        case "examples": {
          const value = fields(data,{...base,status,tags,body:z.string().trim().min(1).max(60000),summary:z.string().trim().max(1200),
            output:z.string().max(10000),difficulty:z.enum(["beginner","intermediate","advanced"]),article:idOrNew});
          const input = [value.slug,value.title,value.summary,value.body,value.status,value.output,value.difficulty,value.article || null];
          id = await requireSaved(value.id
            ? await rows<Saved>(`UPDATE lexeme.code_examples SET slug=$1,title=$2,description=$3,code=$4,status=$5,expected_output=$6,
                difficulty=$7,article_id=$8 WHERE id=$9 RETURNING id`,[...input,value.id],db)
            : await rows<Saved>(`INSERT INTO lexeme.code_examples(slug,title,description,code,status,expected_output,difficulty,article_id,author_user_id)
                VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,[...input,actor.id],db));
          await saveTags(db,id,value.tags,kind);
          break;
        }
        case "sections": {
          const value = fields(data,{...base,slug:v.slug.max(120),summary:z.string().trim().max(1200),order,visible:visibility});
          const input = [value.slug,value.title,value.summary,value.order,value.visible === "yes"];
          id = await requireSaved(value.id
            ? await rows<Saved>(`UPDATE lexeme.documentation_sections SET slug=$1,title=$2,description=$3,sort_order=$4,is_published=$5
                WHERE id=$6 RETURNING id`,[...input,value.id],db)
            : await rows<Saved>(`INSERT INTO lexeme.documentation_sections(slug,title,description,sort_order,is_published)
                VALUES($1,$2,$3,$4,$5) RETURNING id`,input,db));
          break;
        }
        case "navigation": {
          const value = fields(data,{id:z.union([z.literal(""),navId]),title:z.string().trim().min(1).max(100),
            order,visible:visibility,page:idOrNew,url:z.union([z.literal(""),v.httpsUrl])});
          if (Boolean(value.page) === Boolean(value.url)) throw new InputError("Select exactly one page or HTTPS URL.");
          const input = [value.title,value.page || null,value.url || null,value.order,value.visible === "yes"];
          id = await requireSaved(value.id
            ? await rows<Saved>(`UPDATE lexeme.navigation_items SET label=$1,page_id=$2,external_url=$3,sort_order=$4,is_visible=$5
                WHERE id=$6 AND parent_id IS NULL RETURNING id::text`,[...input,value.id],db)
            : await rows<Saved>(`INSERT INTO lexeme.navigation_items(label,page_id,external_url,sort_order,is_visible)
                VALUES($1,$2,$3,$4,$5) RETURNING id::text`,input,db));
          break;
        }
      }
      await audit(db,actor.id,data.get("id") ? "content.updated" : "content.created",kind,id);
      return id;
    });
    if (saved) refresh();
    return "Content saved.";
  });
}

export async function deleteContent(_:FormState,data:FormData) {
  return formResult(async () => {
    const actor = await authorized("content.manage");
    const {kind} = fields(data,{kind:z.enum(kinds)});
    const {id} = fields(data,{id:kind === "navigation" ? navId : v.uuid});
    await transaction(async (db) => {
      const conditions = {
        pages:"status<>'published' AND slug NOT IN ('home','index') AND NOT EXISTS(SELECT 1 FROM lexeme.page_revisions r WHERE r.page_id=entry.id AND version_no>1)",
        articles:"status<>'published'",
        examples:"status<>'published'",
        sections:"NOT is_published AND NOT EXISTS(SELECT 1 FROM lexeme.documentation_articles a WHERE a.section_id=entry.id)",
        navigation:"parent_id IS NULL AND NOT EXISTS(SELECT 1 FROM lexeme.navigation_items n WHERE n.parent_id=entry.id)",
      };
      const [deleted] = await rows("DELETE FROM " + tables[kind] + " entry WHERE id=$1 AND " + conditions[kind] + " RETURNING id",[id],db);
      if (!deleted) throw new InputError("Archive or unpublish this entry first and keep any revision history or dependent entries.");
      await audit(db,actor.id,"content.deleted",kind,id);
    });
    refresh();
    return "Content deleted.";
  });
}
