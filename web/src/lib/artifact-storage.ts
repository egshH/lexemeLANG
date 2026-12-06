import "server-only";
import { GetObjectCommand, PutObjectCommand, DeleteObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { createHash } from "node:crypto";
import { mkdir, open, unlink, writeFile } from "node:fs/promises";
import { isAbsolute, join, relative, resolve } from "node:path";
import { Readable } from "node:stream";
import { InputError } from "./db";

const keyPattern = /^lexeme\/[a-f0-9-]{36}$/;
let client: S3Client | undefined;

function storage(key:string) {
  if (!keyPattern.test(key)) throw new InputError("The stored file is unavailable.");
  if (process.env.ARTIFACT_BUCKET) {
    return {bucket:process.env.ARTIFACT_BUCKET, s3:client ??= new S3Client({region:process.env.AWS_REGION})};
  }
  const folder = process.env.ARTIFACT_LOCAL_DIR;
  if (process.env.NODE_ENV === "production" || !folder || !isAbsolute(folder)) throw new InputError("Private artifact storage is unavailable.");
  const base = resolve(folder);
  const fromProject = relative(process.cwd(),base);
  if (!fromProject || (!fromProject.startsWith("..") && !isAbsolute(fromProject))) {
    throw new InputError("Local artifact storage must be outside the web project.");
  }
  return {path:join(base,key)};
}

export async function uploadArtifact(key:string,bytes:Buffer,sha:string) {
  const target = storage(key);
  if (target.s3) {
    await target.s3.send(new PutObjectCommand({
      Bucket:target.bucket,Key:key,Body:bytes,ContentType:"application/octet-stream",IfNoneMatch:"*",
      ChecksumSHA256:Buffer.from(sha,"hex").toString("base64"),
    }));
    return;
  }
  await mkdir(resolve(target.path,".."),{recursive:true});
  await writeFile(target.path,bytes,{flag:"wx",mode:0o600});
}

export async function deleteArtifact(key:string) {
  const target = storage(key);
  if (target.s3) await target.s3.send(new DeleteObjectCommand({Bucket:target.bucket,Key:key}));
  else await unlink(target.path);
}

export async function openArtifact(key:string,size:number,sha:string) {
  const target = storage(key);
  if (target.s3) {
    const object = await target.s3.send(new GetObjectCommand({Bucket:target.bucket,Key:key,ChecksumMode:"ENABLED"}));
    if (!object.Body) throw new Error("Missing file body");
    const stream = object.Body.transformToWebStream();
    if (object.ContentLength !== size || object.ChecksumSHA256 !== Buffer.from(sha,"hex").toString("base64")) {
      await stream.cancel();
      throw new Error("File metadata mismatch");
    }
    return stream;
  }
  const file = await open(/*turbopackIgnore: true*/ target.path,"r");
  try {
    const info = await file.stat();
    if (!info.isFile() || info.size !== size) throw new Error("File metadata mismatch");
    if (size > 16 * 1024 * 1024) throw new Error("Local file is too large");
    const bytes = await file.readFile();
    if (bytes.length !== size || createHash("sha256").update(bytes).digest("hex") !== sha) throw new Error("File checksum mismatch");
    return Readable.toWeb(Readable.from(bytes)) as ReadableStream<Uint8Array>;
  } finally {
    await file.close();
  }
}
