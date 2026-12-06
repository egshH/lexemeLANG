import { z } from "zod";
import { viewer } from "@/lib/auth";
import { databaseReady, rows, setting, transaction } from "@/lib/db";
import { openArtifact } from "@/lib/artifact-storage";
import type { Asset, AccessLevel } from "@/lib/releases";

type ManagedAsset = Asset & {storage_key:string;access_level:AccessLevel};
const headers = {"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};

function reply(status:number,message:string) {
  return new Response(message,{status,headers});
}

async function lookup(id:string,userId?:string,db?:import("pg").PoolClient) {
  return (await rows<ManagedAsset & {allowed:boolean}>(`
    SELECT a.id,a.filename,a.storage_key,a.size_bytes,a.sha256,r.access_level,
      CASE r.access_level WHEN 'public' THEN true WHEN 'early_access' THEN EXISTS(
        SELECT 1 FROM lexeme.early_access_grants g JOIN lexeme.users u ON u.id=g.user_id
        WHERE g.user_id=$2 AND u.status='active' AND g.revoked_at IS NULL
      ) WHEN 'admin_only' THEN EXISTS(
        SELECT 1 FROM lexeme.user_roles ur JOIN lexeme.roles role ON role.id=ur.role_id JOIN lexeme.users u ON u.id=ur.user_id
        WHERE ur.user_id=$2 AND role.code='admin' AND u.status='active'
      ) ELSE false END AS allowed
    FROM lexeme.release_assets a JOIN lexeme.releases r ON a.release_id=r.id
    WHERE a.id=$1 AND a.is_available AND r.is_published AND r.published_at<=now()
      AND a.external_url IS NULL AND a.size_bytes>0 AND a.sha256 IS NOT NULL
  `,[id,userId ?? null],db))[0];
}

export async function GET(_: Request,{params}:{params:Promise<{id:string}>}) {
  const {id} = await params;
  if (!z.uuid().safeParse(id).success || !databaseReady()) return reply(404,"Build not found.");
  const user = await viewer();
  if (await setting("downloads_enabled") !== true) return reply(503,"Downloads are paused.");
  const asset = await lookup(id,user?.id);
  if (!asset || (asset.access_level === "admin_only" && !asset.allowed)) return reply(404,"Build not found.");
  if (!asset.allowed) return reply(403,"Early Access is required.");
  let stream: ReadableStream<Uint8Array>;
  try {
    stream = await openArtifact(asset.storage_key,Number(asset.size_bytes),asset.sha256);
  } catch {
    return reply(404,"The stored file is unavailable.");
  }
  let status: number;
  try {
    status = await transaction(async (db) => {
      if (await setting("downloads_enabled",db) !== true) return 503;
      const current = await lookup(id,user?.id,db);
      if (!current || (current.access_level === "admin_only" && !current.allowed)) return 404;
      if (!current.allowed) return 403;
      if (current.storage_key !== asset.storage_key || current.sha256 !== asset.sha256 || current.size_bytes !== asset.size_bytes) return 404;
      await rows("INSERT INTO lexeme.download_events(asset_id,user_id) VALUES($1,$2)",[id,user?.id ?? null],db);
      return 200;
    });
  } catch {
    await stream.cancel();
    return reply(503,"Downloads are temporarily unavailable.");
  }
  if (status !== 200) {
    await stream.cancel();
    return reply(status,status === 403 ? "Early Access is required." : "Build unavailable.");
  }
  const filename = asset.filename.replace(/[^A-Za-z0-9._-]/g,"_");
  return new Response(stream,{headers:{
    ...headers,"Content-Type":"application/octet-stream","Content-Length":asset.size_bytes,
    "Content-Disposition":'attachment; filename="' + filename + '"',
  }});
}
