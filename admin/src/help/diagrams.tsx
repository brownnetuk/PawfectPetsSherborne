// Small inline-SVG building blocks for the Help guide's diagrams. Every
// colour is a CSS class from help.css (which reads the app's own tokens), so
// the diagrams match the rest of the dashboard. The arrowhead markers are
// defined once by <DiagramDefs/> at the top of the guide and shared by every
// diagram on the page.
import type { ReactNode } from 'react';

export type Tone =
  | 'box'
  | 'hub'
  | 'strong'
  | 'brand'
  | 'warnbox'
  | 'goodbox'
  | 'ghost'
  | 'walk'
  | 'visit'
  | 'daycare'
  | 'boarding'
  | 'appt'
  | 'low'
  | 'med'
  | 'high'
  | 'hl';

export function DiagramDefs() {
  const head = (id: string, cls: string) => (
    <marker id={id} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0,0 L10,5 L0,10 z" className={cls} />
    </marker>
  );
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
      <defs>
        {head('help-ah', 'd-head')}
        {head('help-ah-acc', 'd-head-acc')}
        {head('help-ah-warn', 'd-head-warn')}
      </defs>
    </svg>
  );
}

export function Figure({
  viewBox,
  label,
  caption,
  minWidth = 640,
  children,
}: {
  viewBox: string;
  label: string;
  caption?: ReactNode;
  minWidth?: number;
  children: ReactNode;
}) {
  return (
    <figure className="help-figure">
      <div className="help-figure-scroll">
        <svg viewBox={viewBox} role="img" aria-label={label} style={{ minWidth }}>
          {children}
        </svg>
      </div>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

// A rounded box with a bold title and up to a few lines of smaller text,
// centred (or left-aligned with align="start").
export function Node({
  x,
  y,
  w,
  h,
  title,
  lines = [],
  tone = 'box',
  rx = 10,
  align = 'middle',
  titleClass = 'd-h',
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  title?: string;
  lines?: string[];
  tone?: Tone;
  rx?: number;
  align?: 'middle' | 'start';
  titleClass?: string;
}) {
  const rows = (title ? 1 : 0) + lines.length;
  const lineH = 16;
  const firstY = y + h / 2 - ((rows - 1) * lineH) / 2 + 4;
  const tx = align === 'middle' ? x + w / 2 : x + 14;
  const white = tone === 'brand';
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={rx} className={`d-${tone}`} />
      {title && (
        <text x={tx} y={firstY} textAnchor={align} className={`${titleClass}${white ? ' d-white' : ''}`}>
          {title}
        </text>
      )}
      {lines.map((l, i) => (
        <text
          key={i}
          x={tx}
          y={firstY + (i + (title ? 1 : 0)) * lineH}
          textAnchor={align}
          className={white ? 'd-s d-white' : 'd-s'}
        >
          {l}
        </text>
      ))}
    </g>
  );
}

// A straight arrow, or any path with d="...".
export function Arrow({
  x1,
  y1,
  x2,
  y2,
  d,
  tone = 'plain',
  both = false,
}: {
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  d?: string;
  tone?: 'plain' | 'acc' | 'warn';
  both?: boolean;
}) {
  const cls = tone === 'acc' ? 'd-line-acc' : tone === 'warn' ? 'd-line-warn' : 'd-line';
  const marker = tone === 'acc' ? 'url(#help-ah-acc)' : tone === 'warn' ? 'url(#help-ah-warn)' : 'url(#help-ah)';
  const path = d ?? `M${x1},${y1} L${x2},${y2}`;
  return <path d={path} className={cls} markerEnd={marker} markerStart={both ? marker : undefined} />;
}

// A numbered or lettered circle, matching the .help-tag pills in the tables.
export function Num({ cx, cy, n, r = 11 }: { cx: number; cy: number; n: string | number; r?: number }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} className="d-brand" />
      <text x={cx} y={cy + 4} textAnchor="middle" className="d-t d-white" style={{ fontWeight: 700, fontSize: 12 }}>
        {n}
      </text>
    </g>
  );
}

export function Label({
  x,
  y,
  children,
  cls = 'd-s',
  anchor = 'start',
}: {
  x: number;
  y: number;
  children: ReactNode;
  cls?: string;
  anchor?: 'start' | 'middle' | 'end';
}) {
  return (
    <text x={x} y={y} textAnchor={anchor} className={cls}>
      {children}
    </text>
  );
}

// A row of evenly spaced pill-shaped stages joined by arrows, wrapping onto
// further rows. Used for lifecycles (customer journey, boarding stages).
export function Stages({
  stages,
  x = 10,
  y = 10,
  w = 132,
  h = 46,
  gap = 26,
  perRow = 5,
  rowGap = 40,
}: {
  stages: { title: string; sub?: string; tone?: Tone }[];
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  gap?: number;
  perRow?: number;
  rowGap?: number;
}) {
  return (
    <g>
      {stages.map((s, i) => {
        const row = Math.floor(i / perRow);
        const col = i % perRow;
        const sx = x + col * (w + gap);
        const sy = y + row * (h + rowGap);
        const next = i + 1 < stages.length;
        const nextRow = Math.floor((i + 1) / perRow);
        return (
          <g key={i}>
            <Node x={sx} y={sy} w={w} h={h} rx={h / 2} tone={s.tone ?? 'box'} title={s.title} lines={s.sub ? [s.sub] : []} titleClass="d-t" />
            {next && nextRow === row && <Arrow x1={sx + w + 2} y1={sy + h / 2} x2={sx + w + gap - 3} y2={sy + h / 2} />}
            {next && nextRow !== row && (
              <Arrow
                d={`M${sx + w / 2},${sy + h + 2} L${sx + w / 2},${sy + h + rowGap / 2} L${x + w / 2},${sy + h + rowGap / 2} L${x + w / 2},${sy + h + rowGap - 3}`}
              />
            )}
            <Num cx={sx + 4} cy={sy + 4} n={i + 1} r={9} />
          </g>
        );
      })}
    </g>
  );
}
