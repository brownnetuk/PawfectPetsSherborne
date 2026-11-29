// Help (side menu, under Settings): a guide to how the whole app works, with diagrams.
// The content is plain JSX in the sections*.tsx files, so it ships with the
// app and stays in step with each release. The Help page is its own lazily
// loaded route, so it adds nothing to other pages' bundles.
import { useEffect, useMemo, useRef, useState } from 'react';
import { DiagramDefs } from './diagrams';
import type { HelpSectionDef } from './parts';
import { SECTIONS } from './sectionIndex';
import './help.css';

const QUICK_LINKS: { id: string; label: string }[] = [
  { id: 'journey', label: 'Enquiry to paid invoice' },
  { id: 'booking-to-invoice', label: 'Bookings and invoices' },
  { id: 'generate-invoices', label: 'Generate Invoices' },
  { id: 'boarding', label: 'Boarding stays' },
  { id: 'payments', label: 'Payments' },
];

export default function HelpTab() {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState<string>(SECTIONS[0].id);
  const [matches, setMatches] = useState<Set<string> | null>(null);
  const refs = useRef<Record<string, HTMLElement | null>>({});

  // Highlight the section being read in the contents list.
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id.replace(/^help-/, ''));
      },
      { rootMargin: '0px 0px -65% 0px' },
    );
    for (const el of Object.values(refs.current)) if (el) obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const groups = useMemo(() => {
    const out: { name: string; items: HelpSectionDef[] }[] = [];
    for (const s of SECTIONS) {
      if (matches && !matches.has(s.id)) continue;
      const g = out.find((x) => x.name === s.group);
      if (g) g.items.push(s);
      else out.push({ name: s.group, items: [s] });
    }
    return out;
  }, [matches]);

  // Search matches against each section's rendered text, so every word in
  // the guide (including table cells and diagram labels) is searchable.
  function search(value: string) {
    setQuery(value);
    const words = value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      setMatches(null);
      return;
    }
    const found = new Set<string>();
    for (const s of SECTIONS) {
      const text = (refs.current[s.id]?.textContent ?? '').toLowerCase();
      if (words.every((w) => text.includes(w))) found.add(s.id);
    }
    setMatches(found);
  }

  function go(id: string) {
    setActive(id);
    refs.current[id]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <div className="help-guide">
      <DiagramDefs />
      <aside className="help-toc" aria-label="Help contents">
        <input
          className="help-search"
          type="search"
          placeholder="Search the guide…"
          value={query}
          onChange={(e) => search(e.target.value)}
          aria-label="Search the guide"
        />
        <div className="help-toc-groups">
          {groups.map((g) => (
            <div key={g.name} className="help-toc-group">
              <span className="help-toc-group-title">{g.name}</span>
              {g.items.map((s) => (
                <button key={s.id} type="button" className={active === s.id ? 'active' : ''} onClick={() => go(s.id)}>
                  {s.title}
                </button>
              ))}
            </div>
          ))}
        </div>
        {matches && matches.size === 0 && <p className="help-toc-empty">Nothing matches "{query}".</p>}
        {matches && matches.size > 0 && (
          <p className="help-toc-empty">
            {matches.size} section{matches.size === 1 ? '' : 's'} match.
          </p>
        )}
      </aside>

      <div className="help-main">
        {!matches && (
          <div className="help-hero">
            <span className="help-eyebrow">Pawfect Pets · Help</span>
            <h2>How the whole app works</h2>
            <p>
              A guide to every part of the system: customers and pets, the calendar, boarding and day care, forms and compliance, invoices and payments, the
              accounts, and the staff and customer apps. Use the contents or search on the left, or jump straight to the most asked-about topics.
            </p>
            <div className="help-quicklinks">
              {QUICK_LINKS.map((q) => (
                <button key={q.id} type="button" onClick={() => go(q.id)}>
                  {q.label}
                </button>
              ))}
            </div>
          </div>
        )}
        {SECTIONS.map((s) => (
          <section
            key={s.id}
            id={`help-${s.id}`}
            className="help-section"
            hidden={matches ? !matches.has(s.id) : false}
            ref={(el) => {
              refs.current[s.id] = el;
            }}
          >
            <s.Component />
          </section>
        ))}
      </div>
    </div>
  );
}
