import Link from "next/link";

export default function NotFound() {
  return <main className="min-h-screen bg-[#f0eee7] px-8 py-24 text-[#191820]">
    <div className="mx-auto max-w-5xl">
      <p className="font-mono text-sm uppercase tracking-widest text-[#654794]">Lexeme · 404</p>
      <h1 className="my-7 text-5xl font-semibold tracking-tight">Page not found.</h1>
      <Link className="mr-6 underline underline-offset-4" href="/">Back to Lexeme</Link>
      <Link className="underline underline-offset-4" href="/docs">Documentation</Link>
    </div>
  </main>;
}
