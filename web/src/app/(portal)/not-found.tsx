import { Intro, Jump } from "@/components/portal";

export default function NotFound() {
  return <><Intro label="404" title="Page" accent="not found"/><Jump href="/">Back to Lexeme</Jump><Jump href="/docs">Documentation</Jump></>;
}
