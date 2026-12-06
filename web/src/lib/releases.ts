import "server-only";
import { databaseReady, rows, setting } from "./db";
import type { User } from "./auth";

export const channels = ["stable","beta","nightly"] as const;
export const accessLevels = ["public","early_access","admin_only"] as const;
export type AccessLevel = typeof accessLevels[number];
export type Release = {id:string;version:string;title:string|null;channel:string;access_level:AccessLevel;release_notes_markdown:string;published_at:Date|null;is_published:boolean;source_url:string|null};
export type Asset = {id:string;release_id:string;filename:string;platform:string;architecture:string;size_bytes:string;sha256:string;is_available:boolean;file_kind:string};

export function allowed(level:AccessLevel,user?:User) {
  return level === "public" || (level === "admin_only" ? Boolean(user?.roles.includes("admin")) : Boolean(user?.early_access));
}

export async function releaseCatalog(user?:User) {
  if (!databaseReady()) return {releases:[],assets:[],enabled:false};
  const releases = await rows<Release>(`
    SELECT id,version,title,channel,access_level,release_notes_markdown,published_at,is_published,source_url
    FROM lexeme.releases WHERE is_published AND published_at<=now() AND (access_level<>'admin_only' OR $1)
    ORDER BY published_at DESC,id LIMIT 100
  `,[Boolean(user?.roles.includes("admin"))]);
  const ids = releases.filter((release) => allowed(release.access_level,user)).map((release) => release.id);
  const assets = ids.length ? await rows<Asset>(`
    SELECT id,release_id,filename,platform,architecture,size_bytes,sha256,is_available,file_kind
    FROM lexeme.release_assets WHERE release_id=ANY($1::uuid[]) AND is_available AND external_url IS NULL
      AND storage_key ~ '^lexeme/[a-f0-9-]{36}$' AND size_bytes>0 AND sha256 IS NOT NULL
    ORDER BY platform,architecture,filename
  `,[ids]) : [];
  return {releases,assets,enabled:await setting("downloads_enabled") === true};
}

export function sizeLabel(bytes:string) {
  return new Intl.NumberFormat("en",{maximumFractionDigits:2}).format(Number(bytes)/(1024*1024)) + " MiB";
}
