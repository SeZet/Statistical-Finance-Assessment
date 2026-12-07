import type { Metadata } from "next";
import Link from "next/link";
import { GUIDE } from "@/lib/guide-content";

export const metadata: Metadata = {
  title: "Help guide · Statistical Stock Assessment",
  description: "Plain-language explanations of every indicator, model and metric in the app, with how to interpret them and their pitfalls.",
};

export default function GuidePage() {
  return (
    <main className="container guide">
      <aside className="guide-toc">
        <b>Contents</b>
        <ol>
          {GUIDE.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`}>{s.title}</a>
            </li>
          ))}
        </ol>
      </aside>
      <article className="guide-body">
        <h1>Help guide</h1>
        <p>
          Every indicator, model and metric in the app, explained in plain language: what it is, how it is calculated, how to read it, and where
          it can mislead you. The <b>?</b> buttons in the app link straight to the relevant entry.
        </p>
        <p className="callout subtle">
          New to quantitative finance? Start with the short beginner course on the <Link href="/learn">Learn</Link> page, then come back here as a reference.
        </p>
        {GUIDE.map((s) => (
          <section key={s.id} id={s.id}>
            <h2>{s.title}</h2>
            <p className="guide-section-intro">{s.intro}</p>
            {s.entries.map((e) => (
              <div className="entry" id={e.id} key={e.id}>
                <h3>{e.title}</h3>
                <p className="tagline">{e.tagline}</p>
                <dl>
                  {e.formula && (
                    <>
                      <dt>Formula</dt>
                      <dd>
                        <code className="formula">{e.formula}</code>
                      </dd>
                    </>
                  )}
                  {e.what && (
                    <>
                      <dt>What it is</dt>
                      {e.what.map((p, i) => (
                        <dd key={i}>
                          <p>{p}</p>
                        </dd>
                      ))}
                    </>
                  )}
                  {e.read && (
                    <>
                      <dt>How to read it</dt>
                      {e.read.map((p, i) => (
                        <dd key={i}>
                          <p>{p}</p>
                        </dd>
                      ))}
                    </>
                  )}
                  {e.pitfalls && (
                    <>
                      <dt>Pitfalls</dt>
                      {e.pitfalls.map((p, i) => (
                        <dd key={i}>
                          <p>{p}</p>
                        </dd>
                      ))}
                    </>
                  )}
                </dl>
              </div>
            ))}
          </section>
        ))}
      </article>
    </main>
  );
}
