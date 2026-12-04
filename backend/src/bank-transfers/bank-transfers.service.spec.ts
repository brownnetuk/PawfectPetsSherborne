import { BadRequestException } from '@nestjs/common';
import { Types } from 'mongoose';
import { BankTransfersService } from './bank-transfers.service';

describe('BankTransfersService.update', () => {
  const a = new Types.ObjectId();
  const b = new Types.ObjectId();
  const c = new Types.ObjectId();

  function setup() {
    const transfer: any = {
      date: new Date('2026-12-01'),
      reference: 'Savings',
      fromAccount: a,
      toAccount: b,
      amount: 50,
      save: jest.fn(function (this: any) {
        return Promise.resolve(this);
      }),
    };
    const model: any = { findById: jest.fn(() => ({ exec: () => Promise.resolve(transfer) })) };
    const adjustBalance = jest.fn().mockResolvedValue(undefined);
    const service = new BankTransfersService(model, { adjustBalance } as any);
    return { service, transfer, adjustBalance };
  }

  it('reverses the old transfer and applies the new one', async () => {
    const { service, transfer, adjustBalance } = setup();
    await service.update('id', { toAccount: c.toString(), amount: 80, reference: '' });

    const calls = adjustBalance.mock.calls.map(([acc, amt]) => [acc.toString(), amt]);
    expect(calls).toEqual([
      [a.toString(), 50],
      [b.toString(), -50],
      [a.toString(), -80],
      [c.toString(), 80],
    ]);
    expect(transfer.toAccount.toString()).toBe(c.toString());
    expect(transfer.amount).toBe(80);
    expect(transfer.reference).toBe('');
  });

  it('leaves balances alone when source and destination match', async () => {
    const { service, transfer, adjustBalance } = setup();
    await expect(service.update('id', { toAccount: a.toString() })).rejects.toBeInstanceOf(BadRequestException);
    expect(adjustBalance).not.toHaveBeenCalled();
    expect(transfer.save).not.toHaveBeenCalled();
  });
});
