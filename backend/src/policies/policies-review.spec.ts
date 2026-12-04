import { BadRequestException } from '@nestjs/common';
import { Types } from 'mongoose';
import { PoliciesService } from './policies.service';

// Plain mocks rather than an in-memory MongoDB -- covers the periodic
// review round (due date -> everyone reviews again -> date moves on).
describe('PoliciesService periodic reviews', () => {
  const lou = new Types.ObjectId();
  const james = new Types.ObjectId();
  const exec = <T>(value: T) => ({ exec: jest.fn().mockResolvedValue(value) });

  function isoDaysFromNow(days: number): string {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
  }

  // Shape of a published v1 that Lou and James have both already reviewed.
  function makePolicy(nextReviewDate: string) {
    const signedAt = new Date('2026-10-24T10:00:00Z');
    return {
      _id: new Types.ObjectId(),
      name: 'Feeding Regime',
      status: 'published',
      reviewFrequency: 'monthly',
      nextReviewDate,
      reviewDueNotified: true,
      reviewRoundFor: undefined as string | undefined,
      lastReviewedAt: undefined as Date | undefined,
      versions: [
        {
          version: 1,
          content: '<p>x</p>',
          publishedAt: signedAt,
          publishedBy: 'James',
          signOffs: [
            { staff: lou, staffName: 'Lou', signedAt, signedName: 'Lou' },
            { staff: james, staffName: 'James', signedAt, signedName: 'James' },
          ] as { staff: Types.ObjectId; staffName: string; signedAt?: Date; signedName?: string }[],
          pastReviews: [] as unknown[],
        },
      ],
      auditLog: [] as { action: string; changes?: string }[],
      isModified: jest.fn(() => true),
      save: jest.fn().mockResolvedValue(undefined),
    };
  }

  let policy: ReturnType<typeof makePolicy>;
  let policyModel: { findById: jest.Mock; find: jest.Mock };
  let notificationService: { dispatch: jest.Mock };
  let service: PoliciesService;

  beforeEach(() => {
    policy = makePolicy(isoDaysFromNow(-10));
    policyModel = { findById: jest.fn(() => exec(policy)), find: jest.fn(() => exec([policy])) };
    notificationService = { dispatch: jest.fn().mockResolvedValue(undefined) };
    service = new PoliciesService(
      policyModel as never,
      {} as never,
      {} as never,
      notificationService as never,
      {} as never,
    );
  });

  it('opens a new review round when the review is due, even if already notified', async () => {
    await service.notifyDueReviews();
    const v1 = policy.versions[0];
    expect(v1.signOffs.every((s) => !s.signedAt)).toBe(true);
    expect(v1.pastReviews).toHaveLength(1);
    expect(policy.reviewRoundFor).toBe(policy.nextReviewDate);
    expect(notificationService.dispatch).not.toHaveBeenCalled();
    expect(policy.save).toHaveBeenCalled();
  });

  it('moves the next review date on once everyone has reviewed again', async () => {
    const due = policy.nextReviewDate;
    await service.notifyDueReviews();
    await service.signOff(String(policy._id), String(lou), 'Lou', 'Lou');
    expect(policy.nextReviewDate).toBe(due);
    await service.signOff(String(policy._id), String(james), 'James', 'James');
    expect(policy.nextReviewDate > due).toBe(true);
    expect(policy.reviewRoundFor).toBeUndefined();
    expect(policy.reviewDueNotified).toBe(false);
    expect(policy.lastReviewedAt).toBeInstanceOf(Date);
    expect(policy.auditLog.map((a) => a.action)).toContain('Review Completed');
  });

  it('lets a manager start a review early, but not twice', async () => {
    policy = makePolicy(isoDaysFromNow(10));
    await service.startReview(String(policy._id), 'James');
    expect(policy.versions[0].signOffs.every((s) => !s.signedAt)).toBe(true);
    await expect(service.startReview(String(policy._id), 'James')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('refuses to start a review with no reviewers', async () => {
    policy.versions[0].signOffs = [];
    await expect(service.startReview(String(policy._id), 'James')).rejects.toBeInstanceOf(BadRequestException);
  });
});
