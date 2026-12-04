// Actions › Update Invoice: put the customer's pricing overrides (Customer
// Defaults › Pricing Override) onto an invoice that was priced before the
// override was added or changed. Invoice lines don't keep a product id, so a
// line is matched to a product by its description (the product name), the
// same way invoice-bookings.util.ts matches booking lines. Only lines for a
// product the customer has an override for are touched; everything else
// (hand-written lines, products at the standard price) is left as it is.
import { overridePrice, PricingOverrideLike } from '../customers/pricing-override.util';

export interface PricedLine {
  description: string;
  quantity: number;
  unitPrice: number;
  discountPercent?: number;
  details?: string;
}

export interface NamedProduct {
  _id: unknown;
  name: string;
}

export interface PriceChange {
  index: number;
  description: string;
  quantity: number;
  discountPercent: number;
  from: number;
  to: number;
}

const key = (s: string) => s.trim().toLowerCase();

const round2 = (n: number) => Math.round(n * 100) / 100;

export function lineTotal(l: PricedLine): number {
  return l.quantity * l.unitPrice * (1 - (l.discountPercent ?? 0) / 100);
}

export function linesTotal(lines: PricedLine[]): number {
  return round2(lines.reduce((sum, l) => sum + lineTotal(l), 0));
}

// `products` should be the products the customer has an override for (any
// others are ignored). Returns the repriced lines and what changed.
export function applyPricingOverrides(
  lines: PricedLine[],
  products: NamedProduct[],
  overrides: PricingOverrideLike[] | null | undefined,
): { lines: PricedLine[]; changes: PriceChange[] } {
  const priceByName = new Map<string, number>();
  for (const p of products) {
    const name = key(p.name ?? '');
    if (!name || priceByName.has(name)) continue;
    const price = overridePrice(overrides, p._id, Number.NaN);
    if (Number.isFinite(price)) priceByName.set(name, price);
  }

  const changes: PriceChange[] = [];
  const out = lines.map((line, index) => {
    const price = priceByName.get(key(line.description ?? ''));
    if (price === undefined || round2(price) === round2(line.unitPrice)) return line;
    changes.push({
      index,
      description: line.description,
      quantity: line.quantity,
      discountPercent: line.discountPercent ?? 0,
      from: line.unitPrice,
      to: price,
    });
    return { ...line, unitPrice: price };
  });
  return { lines: out, changes };
}
