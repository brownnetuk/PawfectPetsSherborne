import { Types } from 'mongoose';
import { applyPricingOverrides, linesTotal } from './invoice-pricing.util';

describe('applyPricingOverrides', () => {
  const walk = new Types.ObjectId();
  const visit = new Types.ObjectId();
  const products = [
    { _id: walk, name: 'Dog Walk' },
    { _id: visit, name: 'Cat Visit' },
  ];

  it('reprices lines for products the customer has an override for', () => {
    const lines = [
      { description: 'Dog Walk', quantity: 8, unitPrice: 15, discountPercent: 0 },
      { description: 'Cat Visit', quantity: 2, unitPrice: 12 },
      { description: 'Key collection', quantity: 1, unitPrice: 5 },
    ];
    const { lines: out, changes } = applyPricingOverrides(lines, products, [
      { product: walk, price: 12.5 },
    ]);
    expect(out.map((l) => l.unitPrice)).toEqual([12.5, 12, 5]);
    expect(changes).toEqual([
      { index: 0, description: 'Dog Walk', quantity: 8, discountPercent: 0, from: 15, to: 12.5 },
    ]);
    expect(linesTotal(out)).toBe(129);
  });

  it('matches the description loosely and keeps discounts and small print', () => {
    const lines = [
      { description: ' dog walk ', quantity: 2, unitPrice: 15, discountPercent: 10, details: 'Biscuit' },
    ];
    const { lines: out } = applyPricingOverrides(lines, products, [{ product: String(walk), price: 10 }]);
    expect(out[0]).toEqual({ description: ' dog walk ', quantity: 2, unitPrice: 10, discountPercent: 10, details: 'Biscuit' });
  });

  it('reports nothing when the lines already carry the override price', () => {
    const lines = [{ description: 'Dog Walk', quantity: 1, unitPrice: 12.5 }];
    const res = applyPricingOverrides(lines, products, [{ product: walk, price: 12.5 }]);
    expect(res.changes).toEqual([]);
    expect(res.lines).toEqual(lines);
  });

  it('leaves everything alone without overrides', () => {
    const lines = [{ description: 'Dog Walk', quantity: 1, unitPrice: 15 }];
    expect(applyPricingOverrides(lines, products, undefined).changes).toEqual([]);
    expect(applyPricingOverrides(lines, products, []).changes).toEqual([]);
  });
});
