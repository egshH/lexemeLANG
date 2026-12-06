import assert from "node:assert/strict";
import { test } from "node:test";
import { zipSync } from "fflate";
import { inspectArtifact, maxUpload } from "../src/lib/artifact-format.ts";

test("rejects empty or oversized uploads", () => {
  for (const bytes of [Buffer.alloc(0),Buffer.alloc(maxUpload + 1)]) {
    assert.throws(() => inspectArtifact("lexeme.exe",bytes,"windows","x64"), /up to 16 MiB/);
  }
});

test("rejects arbitrary data even with an executable filename", () => {
  assert.throws(
    () => inspectArtifact("lexeme.exe",Buffer.from("This is text."),"windows","x64"),
    /format or architecture/,
  );
});

test("rejects archives without the root executable or with an unsafe entry", () => {
  const unrelated = Buffer.from(zipSync({"README.txt":Buffer.from("Documentation")}));
  const unsafe = Buffer.from(zipSync({"../README.txt":Buffer.from("Documentation")}));
  assert.throws(() => inspectArtifact("build.zip",unrelated,"windows","x64"), /at its root/);
  assert.throws(() => inspectArtifact("build.zip",unsafe,"windows","x64"), /Unsafe ZIP entry/);
});

test("validates the executable inside a ZIP", () => {
  const bad = Buffer.from(zipSync({"lexeme":Buffer.from("This is text.")}));
  assert.throws(() => inspectArtifact("build.zip",bad,"linux","x64"), /format or architecture/);
});
