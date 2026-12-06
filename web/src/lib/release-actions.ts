"use server";

import { createHash, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authorized, fields, formResult } from "./action";
import type { FormState } from "./action-state";
import { audit, InputError, rows, transaction } from "./db";
import { accessLevels,channels } from "./releases";
import { architectures,inspectArtifact,maxUpload,platforms } from "./artifact-format";
import { deleteArtifact,openArtifact,uploadArtifact } from "./artifact-storage";
import * as v from "./validation";

const yesNo = z.enum(["yes","no"]);

function refresh() {
  revalidatePath("/admin/releases");
  revalidatePath("/download");
  revalidatePath("/changelog");
}

export async function saveRelease(_:FormState,data:FormData) {
  return formResult(async () => {
    const actor = await authorized("releases.manage");
    const release = fields(data,{
      id:z.union([z.literal(""),v.uuid]),
      version:z.string().trim().min(1).max(64).regex(/^[A-Za-z0-9][A-Za-z0-9._+-]*$/),
      title:z.string().trim().max(160),channel:z.enum(channels),access:z.enum(accessLevels),
      notes:z.string().max(60000),source:z.union([z.literal(""),v.httpsUrl]),featured:yesNo,
    });
    await transaction(async (db) => {
      const values = [release.version,release.title,release.channel,release.access,release.notes,release.source,release.featured === "yes"];
      const [saved] = release.id
        ? await rows<{id:string}>(`UPDATE lexeme.releases SET version=$1,title=nullif($2,''),channel=$3,access_level=$4,
          release_notes_markdown=$5,source_url=nullif($6,''),is_featured=$7 WHERE id=$8 RETURNING id`,[...values,release.id],db)
        : await rows<{id:string}>(`INSERT INTO lexeme.releases(version,title,channel,access_level,release_notes_markdown,source_url,is_featured)
          VALUES($1,nullif($2,''),$3,$4,$5,nullif($6,''),$7) RETURNING id`,values,db);
      if (!saved) throw new InputError("Release not found.");
      await audit(db,actor.id,release.id ? "release.updated" : "release.created","release",saved.id);
    });
    refresh();
    return release.id ? "Release saved." : "Draft created.";
  });
}

export async function releaseState(_:FormState,data:FormData) {
  return formResult(async () => {
    const actor = await authorized("releases.manage");
    const {id,operation} = fields(data,{id:v.uuid,operation:z.enum(["publish","unpublish","delete"])});
    await transaction(async (db) => {
      const [release] = await rows<{is_published:boolean}>("SELECT is_published FROM lexeme.releases WHERE id=$1 FOR UPDATE",[id],db);
      if (!release) throw new InputError("Release not found.");
      if (operation === "delete") {
        const [asset] = await rows("SELECT 1 FROM lexeme.release_assets WHERE release_id=$1 LIMIT 1",[id],db);
        if (release.is_published || asset) throw new InputError("Only unpublished releases without files can be deleted. Unpublish this release to retain its history.");
        await rows("DELETE FROM lexeme.releases WHERE id=$1",[id],db);
      } else {
        const publish = operation === "publish";
        await rows(`UPDATE lexeme.releases SET is_published=$2,
          published_at=CASE WHEN $2 THEN coalesce(published_at,now()) ELSE published_at END WHERE id=$1`,[id,publish],db);
      }
      await audit(db,actor.id,"release." + operation,"release",id);
    });
    refresh();
    return operation === "publish" ? "Release published." : operation === "unpublish" ? "Release unpublished." : "Draft deleted.";
  });
}

export async function addAsset(_:FormState,data:FormData) {
  return formResult(async () => {
    const actor = await authorized("releases.manage");
    const {id,platform,architecture,expected} = fields(data,{
      id:v.uuid,platform:z.enum(platforms),architecture:z.enum(architectures),
      expected:z.string().trim().toLowerCase().regex(/^[a-f0-9]{64}$/,"Enter the SHA-256 from the build source."),
    });
    const file = data.get("file");
    if (!(file instanceof File) || !file.size || file.size > maxUpload) throw new InputError("Upload a build up to 16 MiB.");
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,159}$/.test(file.name)) throw new InputError("Use a filename with letters, digits, dots, underscores or dashes.");
    const [release] = await rows("SELECT id FROM lexeme.releases WHERE id=$1",[id]);
    if (!release) throw new InputError("Release not found.");
    const bytes = Buffer.from(await file.arrayBuffer());
    const checksum = createHash("sha256").update(bytes).digest("hex");
    if (checksum !== expected) throw new InputError("The uploaded file does not match the SHA-256 you supplied.");
    let kind:ReturnType<typeof inspectArtifact>;
    try {
      kind = inspectArtifact(file.name,bytes,platform,architecture);
    } catch (error) {
      throw new InputError(error instanceof Error ? error.message : "The build archive could not be read.");
    }
    const assetId = randomUUID();
    const key = "lexeme/" + assetId;
    await uploadArtifact(key,bytes,checksum);
    try {
      await transaction(async (db) => {
        await rows(`INSERT INTO lexeme.release_assets(id,release_id,filename,platform,architecture,file_kind,storage_key,size_bytes,sha256,is_available)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,false)`,[assetId,id,file.name,platform,architecture,kind,key,file.size,checksum],db);
        await audit(db,actor.id,"asset.uploaded","release_asset",assetId);
      });
    } catch (error) {
      try {
        const [record] = await rows("SELECT id FROM lexeme.release_assets WHERE id=$1",[assetId]);
        if (!record) await deleteArtifact(key);
      } catch {
        console.error("Could not reconcile private Lexeme upload",assetId);
      }
      throw error;
    }
    refresh();
    return "Build uploaded and checked. Enable the file when it is ready to distribute.";
  });
}

export async function assetState(_:FormState,data:FormData) {
  return formResult(async () => {
    const actor = await authorized("releases.manage");
    const {id,enabled} = fields(data,{id:v.uuid,enabled:yesNo});
    await transaction(async (db) => {
      const [asset] = await rows<{storage_key:string;size_bytes:string;sha256:string;external_url:string|null}>(
        "SELECT storage_key,size_bytes,sha256,external_url FROM lexeme.release_assets WHERE id=$1 FOR UPDATE",[id],db);
      if (!asset) throw new InputError("Build not found.");
      if (enabled === "yes") {
        if (asset.external_url || !asset.sha256 || Number(asset.size_bytes) <= 0) throw new InputError("Upload a verified file to private storage first.");
        try {
          const stream = await openArtifact(asset.storage_key,Number(asset.size_bytes),asset.sha256);
          await stream.cancel();
        } catch {
          throw new InputError("The verified file is missing or its metadata does not match.");
        }
      }
      await rows("UPDATE lexeme.release_assets SET is_available=$2 WHERE id=$1",[id,enabled === "yes"],db);
      await audit(db,actor.id,enabled === "yes" ? "asset.enabled" : "asset.disabled","release_asset",id);
    });
    refresh();
    return enabled === "yes" ? "Build enabled." : "Build disabled.";
  });
}
