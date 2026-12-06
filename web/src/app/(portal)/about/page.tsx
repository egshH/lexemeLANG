import { Intro, Jump } from "@/components/portal";
import { Markdown } from "@/components/markdown";
import { about } from "@/lib/content";

export const metadata = {title:"About"};

export default async function Page() {
  const page = await about();
  return <><Intro label="Programming language" title={page?.title ?? "About"} accent={page?.title && page.title !== "About" ? undefined : "Lexeme"}>
    <p>{page?.summary ?? "A small interpreted language written in Go."}</p>
  </Intro>
    {page?.body_markdown && page.body_markdown.trim() !== "# " + page.title && <Markdown source={page.body_markdown}/>}
    <div className="portal-grid">
      <section><h2>From source to meaning</h2><p>Lexeme grew out of working through Thorsten Ball’s <cite>Writing an Interpreter in Go</cite>. Its syntax supports variables and constants, functions, arrays and hashmaps, loops and error handling.</p></section>
      <section><h2>Run it from the shell</h2><p>Pass a .lex file to the interpreter or launch Lexeme without arguments for the interactive REPL.</p><Jump href="/docs">Read the documentation</Jump><a className="portal-jump" href="https://github.com/egshH/Lexeme">Interpreter source ↗</a></section>
    </div></>;
}

export const instant = false;
