import { gunzipSync } from "node:zlib";
import { unzipSync } from "fflate";

export const maxUpload = 16 * 1024 * 1024;
const maxBinary = 32 * 1024 * 1024;
export const platforms = ["windows","linux","macos"] as const;
export const architectures = ["x64","arm64"] as const;
type Platform = typeof platforms[number];
type Architecture = typeof architectures[number];

function safePath(value:string) {
  return /^[a-zA-Z0-9._/-]+$/.test(value) && !value.startsWith("/") && !value.split("/").some(part => part === ".." || part === ".");
}

function fromTar(input:Buffer, executable:string) {
  const tar = gunzipSync(input,{maxOutputLength:64 * 1024 * 1024});
  let result:Buffer | undefined;
  let terminated = false;
  for (let offset=0;offset+512<=tar.length;) {
    const header = tar.subarray(offset,offset+512);
    if (header.every((byte) => byte === 0)) { terminated = true; break; }
    const field = (start:number,end:number) => header.subarray(start,end).toString("utf8").split("\0")[0];
    const expected = field(148,156).trim();
    const sum = header.reduce((total,byte,index) => total + (index >= 148 && index < 156 ? 32 : byte),0);
    if (!/^[0-7]+$/.test(expected) || Number.parseInt(expected,8) !== sum) throw new Error("Invalid TAR checksum.");
    const size = field(124,136).trim();
    const prefix = field(345,500);
    const name = (prefix ? prefix + "/" : "") + field(0,100);
    const type = header[156];
    if (!safePath(name) || !/^[0-7]+$/.test(size) || ![0,48,53].includes(type)) throw new Error("Unsupported archive entry.");
    const length = Number.parseInt(size,8);
    const next = offset + 512 + Math.ceil(length/512)*512;
    if (next > tar.length) throw new Error("Truncated TAR entry.");
    if (name === executable && type !== 53) {
      if (result || length > maxBinary) throw new Error("Invalid executable entry.");
      result = tar.subarray(offset+512,offset+512+length);
    }
    offset = next;
  }
  if (!terminated || !result) throw new Error("The archive must contain " + executable + " at its root.");
  return result;
}

function fromZip(input:Buffer, executable:string) {
  let found = false;
  const entries = unzipSync(input,{ filter(entry) {
    if (!safePath(entry.name)) throw new Error("Unsafe ZIP entry.");
    if (entry.name !== executable) return false;
    if (found || entry.originalSize > maxBinary) throw new Error("Invalid executable entry.");
    found = true;
    return true;
  }});
  if (!entries[executable]) throw new Error("The archive must contain " + executable + " at its root.");
  return Buffer.from(entries[executable]);
}

function checkBinary(binary:Buffer,platform:Platform,arch:Architecture) {
  if (binary.length < 4096) return false;
  const magic = binary.readUInt32BE();
  if (platform === "windows") {
    const peOffset = binary.readUInt32LE(60);
    return binary.readUInt16BE() === 0x4d5a && peOffset >= 64 && peOffset+26 <= binary.length &&
      binary.readUInt32LE(peOffset) === 0x4550 && binary.readUInt16LE(peOffset+4) === (arch === "x64" ? 0x8664 : 0xaa64) &&
      (binary.readUInt16LE(peOffset+22) & 0x2002) === 0x0002 && binary.readUInt16LE(peOffset+24) === 0x20b;
  }
  if (platform === "linux") {
    return magic === 0x7f454c46 && binary[4] === 2 && binary[5] === 1 && [2,3].includes(binary.readUInt16LE(16)) &&
      binary.readUInt16LE(18) === (arch === "x64" ? 62 : 183);
  }
  return magic === 0xcffaedfe && binary.readUInt32LE(4) === (arch === "x64" ? 0x01000007 : 0x0100000c) && binary.readUInt32LE(12) === 2;
}

export function inspectArtifact(filename:string,bytes:Buffer,platform:Platform,arch:Architecture) {
  if (!bytes.length || bytes.length > maxUpload) throw new Error("Upload a build up to 16 MiB.");
  const executable = platform === "windows" ? "lexeme.exe" : "lexeme";
  let kind: "zip" | "tar.gz" | "exe" | "binary";
  let binary:Buffer;
  if (filename.endsWith(".zip")) {
    kind = "zip";
    binary = fromZip(bytes,executable);
  } else if (filename.endsWith(".tar.gz")) {
    kind = "tar.gz";
    binary = fromTar(bytes,executable);
  } else {
    if (filename !== executable) throw new Error("Use a ZIP, TAR.GZ or an executable named " + executable + ".");
    kind = platform === "windows" ? "exe" : "binary";
    binary = bytes;
  }
  if (!checkBinary(binary,platform,arch)) throw new Error("The executable format or architecture does not match your selection.");
  return kind;
}
