import Link from "next/link";

export default function NotFound() {
  return (
    <main className="wrap page">
      <section className="card narrow" aria-labelledby="not-found-title">
        <h1 id="not-found-title">This page isn&apos;t here.</h1>
        <p>The address may be old, or the page may have moved. Nothing you saved has changed.</p>
        <div className="row">
          <Link className="btn" href="/">Back to Saathi</Link>
          <Link className="btn is-quiet" href="/dashboard">Ask a question</Link>
        </div>
      </section>
    </main>
  );
}