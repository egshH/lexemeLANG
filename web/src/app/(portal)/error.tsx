"use client";

export default function ErrorPage({reset}: {reset:()=>void}) {
  return <section><h1>Something interrupted Lexeme.</h1><p>Try loading this section again.</p><button className="portal-button" onClick={reset}>Try again</button></section>;
}
