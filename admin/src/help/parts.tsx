// Shared layout pieces for the Help guide's sections.
import type { ComponentType, ReactNode } from 'react';

export type HelpSectionDef = {
  id: string;
  group: string;
  title: string;
  Component: ComponentType;
};

export function Section({
  eyebrow,
  title,
  lede,
  where,
  children,
}: {
  eyebrow: string;
  title: string;
  lede?: ReactNode;
  where?: string[];
  children: ReactNode;
}) {
  return (
    <>
      <header>
        <span className="help-eyebrow">{eyebrow}</span>
        <h2>{title}</h2>
      </header>
      {where && where.length > 0 && (
        <div className="help-where" aria-label="Where to find it">
          {where.map((w) => (
            <span key={w}>{w}</span>
          ))}
        </div>
      )}
      {lede && <p className="help-lede">{lede}</p>}
      {children}
    </>
  );
}

export function Callout({ kind = 'idea', title, children }: { kind?: 'idea' | 'tip' | 'warn'; title: string; children: ReactNode }) {
  return (
    <div className={`help-callout${kind === 'idea' ? '' : ` ${kind}`}`}>
      <p>
        <strong>{title}</strong> {children}
      </p>
    </div>
  );
}

export function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="help-table-wrap">
      <table>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Card({ title, tone, children }: { title: string; tone?: 'walk' | 'visit' | 'daycare' | 'boarding' | 'appt'; children: ReactNode }) {
  return (
    <div className={`help-card${tone ? ` ${tone}` : ''}`}>
      <h4>{title}</h4>
      {children}
    </div>
  );
}

export function Tag({ children }: { children: ReactNode }) {
  return <span className="help-tag">{children}</span>;
}
