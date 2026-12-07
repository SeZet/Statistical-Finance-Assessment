"use client";

import Link from "next/link";
import { Fragment, useEffect, useState, type ReactNode } from "react";
import { Demo } from "@/components/learn-demos";
import { GUIDE } from "@/lib/guide-content";
import { COURSE, LESSONS, TOTAL_MINUTES, type Block, type Lesson } from "@/lib/learn-content";

const KEY = "sfa.learn.v1";
const GUIDE_TITLES = new Map(GUIDE.flatMap((s) => s.entries.map((e) => [e.id, e.title] as const)));

/** Renders **bold** and [label](href) inside lesson text. */
export function Rich({ text }: { text: string }) {
  const out: ReactNode[] = [];
  const re = /\*\*(.+?)\*\*|\[(.+?)\]\((.+?)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1]) out.push(<b key={m.index}>{m[1]}</b>);
    else out.push(m[3].startsWith("/") ? <Link key={m.index} href={m[3]}>{m[2]}</Link> : <a key={m.index} href={m[3]} target="_blank" rel="noopener">{m[2]}</a>);
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return <>{out}</>;
}

function Quiz({ block }: { block: Extract<Block, { t: "quiz" }> }) {
  const [pick, setPick] = useState<number | null>(null);
  const right = pick === block.answer;
  return (
    <div className="ln-quiz">
      <span className="ln-tag">Check yourself</span>
      <p className="ln-q">{block.q}</p>
      <div className="ln-opts" role="radiogroup">
        {block.options.map((o, i) => (
          <button
            key={i}
            role="radio"
            aria-checked={pick === i}
            className={pick === null ? "" : i === block.answer ? "right" : pick === i ? "wrong" : "dim"}
            onClick={() => setPick(i)}
          >
            {o}
          </button>
        ))}
      </div>
      {pick !== null && (
        <p className={right ? "ln-fb right" : "ln-fb wrong"}>
          <b>{right ? "Correct." : "Not quite."}</b> {block.explain}
        </p>
      )}
    </div>
  );
}

function BlockView({ b }: { b: Block }) {
  switch (b.t) {
    case "p":
      return (
        <p>
          <Rich text={b.text} />
        </p>
      );
    case "list":
      return (
        <ul className="ln-list">
          {b.items.map((x, i) => (
            <li key={i}>
              <Rich text={x} />
            </li>
          ))}
        </ul>
      );
    case "key":
      return (
        <div className="ln-key">
          <span className="ln-tag">Key idea</span>
          <p>
            <Rich text={b.text} />
          </p>
        </div>
      );
    case "example":
      return (
        <div className="ln-example">
          <span className="ln-tag">{b.title}</span>
          {b.text.map((x, i) => (
            <p key={i}>
              <Rich text={x} />
            </p>
          ))}
        </div>
      );
    case "demo":
      return <Demo kind={b.kind} />;
    case "try":
      return (
        <div className="ln-try">
          <span className="ln-tag">Try it in the tool</span>
          <ol>
            {b.steps.map((x, i) => (
              <li key={i}>
                <Rich text={x} />
              </li>
            ))}
          </ol>
          {b.link && (
            <Link className="btn ln-go" href={b.link.href} target="_blank">
              {b.link.label} ↗
            </Link>
          )}
        </div>
      );
    case "quiz":
      return <Quiz block={b} />;
  }
}

function LessonView({ lesson, done, onDone, onGo }: { lesson: Lesson; done: boolean; onDone: (v: boolean) => void; onGo: (id: string | null) => void }) {
  const i = LESSONS.findIndex((l) => l.id === lesson.id);
  const prev = LESSONS[i - 1];
  const next = LESSONS[i + 1];
  const part = COURSE.find((p) => p.lessons.some((l) => l.id === lesson.id))!;
  return (
    <article className="ln-lesson">
      <div className="muted small">
        {part.title} · Lesson {i + 1} of {LESSONS.length} · about {lesson.minutes} min
      </div>
      <h1>{lesson.title}</h1>
      {lesson.blocks.map((b, k) => (
        <BlockView key={`${lesson.id}-${k}`} b={b} />
      ))}
      {lesson.deeper && (
        <div className="ln-deeper">
          <b>Go deeper in the help guide:</b>{" "}
          {lesson.deeper.map((id, k) => (
            <Fragment key={id}>
              {k > 0 && " · "}
              <a href={`/guide#${id}`} target="_blank" rel="noopener">
                {GUIDE_TITLES.get(id) ?? id}
              </a>
            </Fragment>
          ))}
        </div>
      )}
      <div className="ln-nav">
        <button className="link" onClick={() => onGo(prev ? prev.id : null)}>
          ← {prev ? prev.title : "Course overview"}
        </button>
        <label className="chk">
          <input type="checkbox" checked={done} onChange={(e) => onDone(e.target.checked)} /> Mark lesson as done
        </label>
        {next ? (
          <button
            className="btn"
            onClick={() => {
              onDone(true);
              onGo(next.id);
            }}
          >
            Next: {next.title} →
          </button>
        ) : (
          <button
            className="btn"
            onClick={() => {
              onDone(true);
              onGo(null);
            }}
          >
            Finish course ✓
          </button>
        )}
      </div>
    </article>
  );
}

function Overview({ done, onGo }: { done: Set<string>; onGo: (id: string) => void }) {
  const firstOpen = LESSONS.find((l) => !done.has(l.id));
  return (
    <article className="ln-lesson">
      <h1>Learn quantitative investing</h1>
      <p className="lead">
        A short course for beginners: {LESSONS.length} lessons, about {TOTAL_MINUTES} minutes in total. You will learn the core ideas of quantitative finance (returns,
        risk, probability and statistical evidence) and how to use every part of this tool properly. Each lesson has interactive examples, a task to try in the app and
        a quick question to check yourself.
      </p>
      <div className="ln-start">
        {firstOpen ? (
          <button className="btn" onClick={() => onGo(firstOpen.id)}>
            {done.size === 0 ? "Start the course →" : `Continue: ${firstOpen.title} →`}
          </button>
        ) : (
          <span className="badge badge-good">✓ Course completed</span>
        )}
        <span className="muted small">
          {done.size} of {LESSONS.length} lessons done · progress is saved in this browser
        </span>
      </div>
      {COURSE.map((p) => (
        <section key={p.id} className="ln-part">
          <h2>{p.title}</h2>
          <p className="muted">{p.intro}</p>
          <div className="ln-cards">
            {p.lessons.map((l) => (
              <button key={l.id} className={done.has(l.id) ? "ln-card done" : "ln-card"} onClick={() => onGo(l.id)}>
                <span className="ln-num">{done.has(l.id) ? "✓" : LESSONS.indexOf(l) + 1}</span>
                <span>
                  <b>{l.title}</b>
                  <span className="muted small block">
                    {l.summary} · {l.minutes} min
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>
      ))}
      <div className="callout subtle">
        Already know the basics? The <Link href="/guide">Help guide</Link> is the full reference for every number in the app.
      </div>
    </article>
  );
}

export default function LearnApp() {
  const [current, setCurrent] = useState<string | null>(null);
  const [done, setDone] = useState<Set<string>>(new Set());

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "[]");
      if (Array.isArray(saved)) setDone(new Set(saved.filter((x) => typeof x === "string")));
    } catch {
      /* ignore */
    }
    const fromHash = () => {
      const id = window.location.hash.slice(1);
      setCurrent(LESSONS.some((l) => l.id === id) ? id : null);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);

  function go(id: string | null) {
    setCurrent(id);
    const url = new URL(window.location.href);
    url.hash = id ?? "";
    window.history.pushState(null, "", id ? url : url.pathname + url.search);
    window.scrollTo({ top: 0 });
  }

  function mark(id: string, v: boolean) {
    setDone((prev) => {
      const s = new Set(prev);
      if (v) s.add(id);
      else s.delete(id);
      try {
        localStorage.setItem(KEY, JSON.stringify([...s]));
      } catch {
        /* storage full or blocked */
      }
      return s;
    });
  }

  const lesson = LESSONS.find((l) => l.id === current);
  const pct = Math.round((done.size / LESSONS.length) * 100);

  return (
    <main className="container guide ln">
      <aside className="guide-toc">
        <button className={`link ln-home${lesson ? "" : " on"}`} onClick={() => go(null)}>
          Course overview
        </button>
        <div className="ln-progress" aria-label={`${pct}% complete`}>
          <span style={{ width: `${pct}%` }} />
        </div>
        <div className="muted small">
          {done.size} / {LESSONS.length} lessons done
        </div>
        {COURSE.map((p) => (
          <div key={p.id} className="ln-toc-part">
            <b>{p.title.split(" · ")[1]}</b>
            <ol>
              {p.lessons.map((l) => (
                <li key={l.id} className={l.id === current ? "on" : ""}>
                  <a
                    href={`#${l.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      go(l.id);
                    }}
                  >
                    <span className="ln-check">{done.has(l.id) ? "✓" : ""}</span>
                    {l.title}
                  </a>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </aside>
      {lesson ? <LessonView lesson={lesson} done={done.has(lesson.id)} onDone={(v) => mark(lesson.id, v)} onGo={go} /> : <Overview done={done} onGo={go} />}
    </main>
  );
}
