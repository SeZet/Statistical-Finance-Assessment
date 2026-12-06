"use client";

import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from "react";
import { searchLocal, type SearchHit } from "@/lib/search";

/**
 * Search bar that accepts a ticker or a company name and suggests matching stocks while typing.
 * Built-in index members appear instantly; Yahoo Finance's search fills in the rest a moment later.
 */
export default function SearchBox({
  value,
  onChange,
  onPick,
  busy,
  buttonLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  onPick: (symbol: string) => void;
  busy: boolean;
  buttonLabel: string;
}) {
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const req = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function type(v: string) {
    onChange(v);
    setActive(-1);
    const q = v.trim();
    if (!q) {
      setHits([]);
      setOpen(false);
      return;
    }
    setHits(searchLocal(q, 8));
    setOpen(true);
    if (timer.current) clearTimeout(timer.current);
    const id = ++req.current;
    timer.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
        const json = (await res.json()) as { hits?: SearchHit[] };
        if (id === req.current && json.hits) setHits(json.hits);
      } catch {
        /* keep the built-in matches */
      }
    }, 180);
  }

  function pick(h: SearchHit) {
    req.current++; // ignore late responses
    setOpen(false);
    setActive(-1);
    onChange(h.symbol);
    onPick(h.symbol);
  }

  /** Enter without choosing: an exact ticker wins; a name-like query takes the best suggestion; otherwise use the text as a ticker. */
  function submit(e: FormEvent) {
    e.preventDefault();
    if (open && active >= 0 && hits[active]) return pick(hits[active]);
    const q = value.trim();
    if (!q) return;
    const exact = hits.find((h) => h.symbol === q.toUpperCase() || h.symbol.split(".")[0] === q.toUpperCase());
    if (exact && exact.symbol === q.toUpperCase()) return pick(exact);
    const looksLikeTicker = /^[A-Za-z0-9.\-^=]{1,6}$/.test(q) && q === q.toUpperCase();
    if (!looksLikeTicker && hits[0]) return pick(hits[0]);
    if (exact) return pick(exact);
    setOpen(false);
    onPick(q.toUpperCase());
  }

  function key(e: KeyboardEvent<HTMLInputElement>) {
    if (!open || !hits.length) {
      if (e.key === "ArrowDown" && hits.length) setOpen(true);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => (a + 1) % hits.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => (a <= 0 ? hits.length - 1 : a - 1));
    } else if (e.key === "Escape") {
      setOpen(false);
      setActive(-1);
    }
  }

  return (
    <form className="search" onSubmit={submit} role="search">
      <div className="search-box">
        <input
          role="combobox"
          aria-label="Ticker or company name"
          aria-expanded={open && hits.length > 0}
          aria-controls="search-suggestions"
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `sugg-${active}` : undefined}
          placeholder="Ticker or company, e.g. AAPL or Apple"
          value={value}
          onChange={(e) => type(e.target.value)}
          onKeyDown={key}
          onFocus={() => hits.length && setOpen(true)}
          onBlur={() => setOpen(false)}
          spellCheck={false}
          autoComplete="off"
        />
        {open && hits.length > 0 && (
          <ul className="suggestions" id="search-suggestions" role="listbox">
            {hits.map((h, i) => (
              <li
                key={h.symbol}
                id={`sugg-${i}`}
                role="option"
                aria-selected={i === active}
                className={i === active ? "on" : ""}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(h)}
              >
                <span className="s-sym">{h.symbol}</span>
                <span className="s-name">{h.name}</span>
                <span className="s-tag">{h.tag}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <button type="submit" disabled={busy}>
        {buttonLabel}
      </button>
    </form>
  );
}
