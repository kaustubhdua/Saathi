"use client";

import Link from "next/link";

export default function ErrorBoundary({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="wrap page">
      <section className="card narrow" aria-labelledby="error-title">
        <h1 id="error-title">Saathi couldn&apos;t finish that request.</h1>
        <p role="alert">Something went wrong. Internal error details are hidden to protect your information.</p>
        <div className="row">
          <button className="btn" type="button" onClick={reset}>Try again</button>
          <Link className="btn is-quiet" href="/">Back to Saathi</Link>
        </div>
      </section>
    </main>
  );
}