import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Model } from 'mongoose';
import { nextSequenceNumber } from '../common/document-number.util';
import { escapeHtml } from '../common/html.util';
import { NotificationService } from '../notifications/notification.service';
import { BusinessInfo } from '../settings/schemas/business-info.schema';
import { EmailTrigger } from '../settings/schemas/email-template.schema';
import { SettingsService } from '../settings/settings.service';
import { Staff } from '../staff/schemas/staff.schema';
import { CreatePolicyDto } from './dto/create-policy.dto';
import { PublishVersionDto } from './dto/publish-version.dto';
import { UpdatePolicyDto } from './dto/update-policy.dto';
import {
  Policy,
  PolicySignOff,
  PolicyStatus,
  PolicyVersion,
  ReviewFrequency,
} from './schemas/policy.schema';

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

// Same interval math as RiskAssessmentsService.addReviewInterval() -- kept as
// its own copy for the same "otherwise unrelated modules" reasoning as the
// duplicated REVIEW_FREQUENCIES constant.
function addReviewInterval(frequency: ReviewFrequency | undefined): string {
  const d = new Date();
  switch (frequency) {
    case 'weekly':
      d.setDate(d.getDate() + 7);
      break;
    case 'quarterly':
      d.setMonth(d.getMonth() + 3);
      break;
    case '6-monthly':
      d.setMonth(d.getMonth() + 6);
      break;
    case 'annually':
      d.setFullYear(d.getFullYear() + 1);
      break;
    case 'monthly':
    default:
      d.setMonth(d.getMonth() + 1);
      break;
  }
  return d.toISOString().slice(0, 10);
}

@Injectable()
export class PoliciesService {
  constructor(
    @InjectModel(Policy.name) private readonly policyModel: Model<Policy>,
    @InjectModel(Staff.name) private readonly staffModel: Model<Staff>,
    @InjectModel(BusinessInfo.name) private readonly businessInfoModel: Model<BusinessInfo>,
    private readonly notificationService: NotificationService,
    private readonly settingsService: SettingsService,
  ) {}

  findAll(): Promise<Policy[]> {
    return this.policyModel.find().sort({ name: 1 }).exec();
  }

  async findOne(id: string): Promise<Policy> {
    const policy = await this.policyModel.findById(id).exec();
    if (!policy) {
      throw new NotFoundException(`Policy ${id} not found`);
    }
    return policy;
  }

  private activeStaff(): Promise<{ _id: unknown; name: string }[]> {
    return this.staffModel.find({ locked: { $ne: true } }).select('name').exec();
  }

  // Ungated (see PoliciesController) -- just names, for the sign-off picker
  // shown when creating a policy or publishing a new version. Any staff
  // member can pick who else needs to sign, not just those with
  // staff.manage.
  listStaffOptions(): Promise<{ _id: unknown; name: string }[]> {
    return this.activeStaff();
  }

  private async resolveSignOffStaff(staffIds?: string[]): Promise<{ _id: unknown; name: string }[]> {
    if (!staffIds?.length) return this.activeStaff();
    return this.staffModel.find({ _id: { $in: staffIds } }).select('name').exec();
  }

  // A fresh, all-unsigned set of PolicySignOff rows for a version about to be
  // published -- nobody is pre-signed, including whoever is publishing it:
  // they must sign off through the same explicit action as everyone else, so
  // it shows in the audit log like any other sign-off.
  private buildSignOffs(staffList: { _id: unknown; name: string }[]): PolicySignOff[] {
    return staffList.map((s) => ({ staff: s._id, staffName: s.name }) as PolicySignOff);
  }

  async create(dto: CreatePolicyDto, actor: string): Promise<Policy> {
    const staffList = await this.resolveSignOffStaff(dto.signOffStaffIds);
    const now = new Date();
    const status = (dto.status ?? 'draft') as PolicyStatus;
    const seq = await nextSequenceNumber(this.businessInfoModel, 'policyNextNumber');
    const version: PolicyVersion = {
      version: 1,
      content: dto.content,
      changeSummary: dto.changeSummary,
      publishedAt: now,
      publishedBy: actor,
      signOffs: this.buildSignOffs(staffList),
    } as PolicyVersion;
    const policy = new this.policyModel({
      policyId: `POL${seq}`,
      name: dto.name,
      category: dto.category,
      reference: dto.reference,
      reviewFrequency: dto.reviewFrequency,
      status,
      nextReviewDate:
        status === 'published' && dto.reviewFrequency
          ? addReviewInterval(dto.reviewFrequency as ReviewFrequency)
          : undefined,
      versions: [version],
      auditLog: [{ action: 'Policy Created', actor, at: now }],
    });
    await policy.save();
    return policy;
  }

  async update(id: string, dto: UpdatePolicyDto, actor: string): Promise<Policy> {
    const policy = await this.findOne(id);
    const wasPublished = policy.status === 'published';
    const changed: string[] = [];
    if (dto.name !== undefined && dto.name !== policy.name) {
      changed.push(`Name: "${dto.name}"`);
      policy.name = dto.name;
    }
    if (dto.category !== undefined && dto.category !== policy.category) {
      changed.push(`Category: "${dto.category}"`);
      policy.category = dto.category;
    }
    if (dto.reference !== undefined && dto.reference !== policy.reference) {
      changed.push(`Reference: "${dto.reference}"`);
      policy.reference = dto.reference;
    }
    if (dto.reviewFrequency !== undefined && dto.reviewFrequency !== policy.reviewFrequency) {
      changed.push(`Review Frequency: ${dto.reviewFrequency}`);
      policy.reviewFrequency = dto.reviewFrequency as ReviewFrequency;
    }
    if (dto.status !== undefined && dto.status !== policy.status) {
      changed.push(`Status: ${dto.status}`);
      policy.status = dto.status as PolicyStatus;
    }
    // Publishing for the first time schedules the first review from today,
    // same "going live" convention as RiskAssessmentsService.update().
    if (policy.status === 'published' && !wasPublished && policy.reviewFrequency) {
      policy.nextReviewDate = addReviewInterval(policy.reviewFrequency);
      policy.reviewDueNotified = false;
      changed.push(`Next review date set to ${policy.nextReviewDate}`);
    }
    if (changed.length > 0) {
      policy.auditLog.push({ action: 'Policy Updated', changes: changed.join(', '), actor, at: new Date() });
      await policy.save();
    }
    return policy;
  }

  async remove(id: string): Promise<void> {
    const result = await this.policyModel.findByIdAndDelete(id).exec();
    if (!result) {
      throw new NotFoundException(`Policy ${id} not found`);
    }
  }

  // Appends a new, immutable version -- never edits an existing one -- and
  // re-snapshots sign-offs for the current active staff list, so an old
  // signature never silently carries forward onto changed content.
  async publishVersion(id: string, dto: PublishVersionDto, actor: string): Promise<Policy> {
    const policy = await this.findOne(id);
    const staffList = await this.resolveSignOffStaff(dto.signOffStaffIds);
    const now = new Date();
    const nextVersionNumber = (policy.versions[policy.versions.length - 1]?.version ?? 0) + 1;
    policy.versions.push({
      version: nextVersionNumber,
      content: dto.content,
      changeSummary: dto.changeSummary,
      publishedAt: now,
      publishedBy: actor,
      signOffs: this.buildSignOffs(staffList),
    } as PolicyVersion);
    if (policy.reviewFrequency) {
      policy.nextReviewDate = addReviewInterval(policy.reviewFrequency);
    }
    policy.reviewDueNotified = false;
    // A new version is itself a fresh review round, so any periodic round
    // that was open on the old version is finished with.
    policy.reviewRoundFor = undefined;
    policy.auditLog.push({
      action: 'New Version Published',
      changes: `v${nextVersionNumber}${dto.changeSummary ? `: ${dto.changeSummary}` : ''}`,
      actor,
      at: now,
    });
    await policy.save();
    return policy;
  }

  // Self-service -- a staff member completes the Policy Review for the
  // current version themselves (there's no "review on someone else's
  // behalf"). signedName is whatever they typed into the confirmation
  // modal's "type your name" field, not re-derived from their account name.
  async signOff(id: string, actorId: string, actor: string, signedName: string): Promise<Policy> {
    const policy = await this.findOne(id);
    const current = policy.versions[policy.versions.length - 1];
    if (!current) {
      throw new BadRequestException('This policy has no published version yet.');
    }
    const row = current.signOffs.find((s) => String(s.staff) === actorId);
    if (!row) {
      throw new NotFoundException('You are not listed as a required reviewer for this policy.');
    }
    if (!row.signedAt) {
      row.signedAt = new Date();
      row.signedName = signedName;
      policy.auditLog.push({
        action: 'Policy Reviewed',
        changes: `${actor} reviewed v${current.version}, signed as "${signedName}"`,
        actor,
        at: new Date(),
      });
      this.completeReviewRoundIfDone(policy);
      await policy.save();
    }
    return policy;
  }

  // Periodic review: archives the current version's sign-offs into
  // pastReviews and resets every row to unsigned, so each reviewer has to
  // complete Policy Review again for this review cycle. Returns false (and
  // changes nothing) when the version has nobody to review it.
  private openReviewRound(policy: Policy, actor: string): boolean {
    const current = policy.versions[policy.versions.length - 1];
    if (!current || current.signOffs.length === 0) return false;
    const now = new Date();
    current.pastReviews = current.pastReviews ?? [];
    current.pastReviews.push({
      archivedAt: now,
      signOffs: current.signOffs.map(
        (s) =>
          ({
            staff: s.staff,
            staffName: s.staffName,
            signedAt: s.signedAt,
            signedName: s.signedName,
            reminderSentAt: s.reminderSentAt,
          }) as PolicySignOff,
      ),
    });
    for (const row of current.signOffs) {
      row.signedAt = undefined;
      row.signedName = undefined;
      row.reminderSentAt = undefined;
    }
    policy.reviewRoundFor = policy.nextReviewDate ?? today();
    policy.auditLog.push({
      action: 'Review Started',
      changes: `Periodic review of v${current.version}${
        policy.nextReviewDate ? ` (due ${policy.nextReviewDate})` : ''
      } -- ${current.signOffs.length} reviewer${current.signOffs.length === 1 ? '' : 's'} to review again`,
      actor,
      at: now,
    });
    return true;
  }

  // Once every required reviewer has signed the current version, records
  // lastReviewedAt; if that finishes an open periodic round, also moves
  // nextReviewDate on one interval from today.
  private completeReviewRoundIfDone(policy: Policy): void {
    const current = policy.versions[policy.versions.length - 1];
    if (!current || current.signOffs.length === 0 || current.signOffs.some((s) => !s.signedAt)) return;
    const now = new Date();
    policy.lastReviewedAt = now;
    if (!policy.reviewRoundFor) return;
    policy.reviewRoundFor = undefined;
    if (policy.reviewFrequency) {
      policy.nextReviewDate = addReviewInterval(policy.reviewFrequency);
    }
    policy.reviewDueNotified = false;
    policy.auditLog.push({
      action: 'Review Completed',
      changes: `Everyone has reviewed v${current.version}${
        policy.nextReviewDate ? ` -- next review date set to ${policy.nextReviewDate}` : ''
      }`,
      actor: 'System',
      at: now,
    });
  }

  // "Start Review" (policy Actions menu) -- opens the periodic review round
  // by hand, e.g. to review early or without waiting for the hourly check.
  async startReview(id: string, actor: string): Promise<Policy> {
    const policy = await this.findOne(id);
    const current = policy.versions[policy.versions.length - 1];
    if (!current) {
      throw new BadRequestException('This policy has no published version yet.');
    }
    if (policy.status !== 'published') {
      throw new BadRequestException('Publish this policy before starting a review.');
    }
    if (policy.reviewRoundFor) {
      throw new BadRequestException('A review is already in progress for this policy.');
    }
    if (!this.openReviewRound(policy, actor)) {
      throw new BadRequestException('Assign at least one reviewer (Assign Users) before starting a review.');
    }
    await policy.save();
    return policy;
  }

  // Broadcasts one reminder to all staff (admin feed + push) -- there's no
  // per-staff-targeted push channel today (PushService only has
  // sendToAll()/sendToCustomer()), so this can't ping just the outstanding
  // people individually.
  async sendReminder(id: string, actor: string): Promise<Policy> {
    const policy = await this.findOne(id);
    const current = policy.versions[policy.versions.length - 1];
    if (!current) {
      throw new BadRequestException('This policy has no published version yet.');
    }
    const outstanding = current.signOffs.filter((s) => !s.signedAt);
    if (outstanding.length === 0) {
      throw new BadRequestException('Everyone has already signed off this version.');
    }
    const now = new Date();
    for (const row of outstanding) row.reminderSentAt = now;
    policy.auditLog.push({
      action: 'Reminder Sent',
      changes: `${outstanding.length} outstanding sign-off${outstanding.length === 1 ? '' : 's'}`,
      actor,
      at: now,
    });
    await policy.save();
    await this.notificationService.dispatch(
      'Policy sign-off reminder',
      `${outstanding.length} staff member${outstanding.length === 1 ? '' : 's'} still need${
        outstanding.length === 1 ? 's' : ''
      } to sign off "${policy.name}" v${current.version}.`,
      'policySignOffReminder',
    );
    return policy;
  }

  // "Assign Users" (Policies list Actions menu) -- changes who's required to
  // review the CURRENT version without publishing a new one. Anyone kept on
  // the list keeps their existing signOff row untouched (so an
  // already-completed review isn't lost); anyone newly added gets a fresh
  // unsigned row; anyone removed is dropped entirely.
  async assignUsers(id: string, staffIds: string[], actor: string): Promise<Policy> {
    const policy = await this.findOne(id);
    const current = policy.versions[policy.versions.length - 1];
    if (!current) {
      throw new BadRequestException('This policy has no published version yet.');
    }
    const staffList = await this.staffModel.find({ _id: { $in: staffIds } }).select('name').exec();
    const existingByStaffId = new Map(current.signOffs.map((s) => [String(s.staff), s]));
    const added: string[] = [];
    const kept: PolicySignOff[] = [];
    for (const staff of staffList) {
      const staffId = String(staff._id);
      const existing = existingByStaffId.get(staffId);
      if (existing) {
        kept.push(existing);
      } else {
        kept.push({ staff: staff._id, staffName: staff.name } as PolicySignOff);
        added.push(staff.name);
      }
    }
    const keptIds = new Set(staffList.map((s) => String(s._id)));
    const removed = current.signOffs.filter((s) => !keptIds.has(String(s.staff))).map((s) => s.staffName);
    current.signOffs = kept;
    if (added.length > 0 || removed.length > 0) {
      const changes = [added.length > 0 ? `Added ${added.join(', ')}` : null, removed.length > 0 ? `Removed ${removed.join(', ')}` : null]
        .filter(Boolean)
        .join('; ');
      policy.auditLog.push({ action: 'Reviewers Changed', changes, actor, at: new Date() });
    }
    // Removing the last outstanding reviewer can finish an open round.
    this.completeReviewRoundIfDone(policy);
    await policy.save();
    return policy;
  }

  // "Send via Email" (Policies list Actions menu) -- emails the current
  // version's full content to any address (not necessarily an existing
  // Customer), wrapped in the same GENERIC campaign template every other
  // one-off broadcast uses (EmailMessagesService.send()), so it's branded
  // consistently without needing its own dedicated template to configure.
  async sendPolicyEmail(id: string, email: string, actor: string): Promise<Policy> {
    const policy = await this.findOne(id);
    const current = policy.versions[policy.versions.length - 1];
    if (!current) {
      throw new BadRequestException('This policy has no published version yet.');
    }
    const meta = [
      policy.category,
      policy.reference,
      `v${current.version}`,
      `Published ${current.publishedAt.toLocaleDateString('en-GB')}`,
    ]
      .filter(Boolean)
      .join(' &middot; ');
    const bodyHtml = `<h2 style="margin:0 0 4px;">${escapeHtml(policy.name)}</h2><div style="color:#6f7d72;font-size:12px;margin-bottom:16px;">${meta}</div>${current.content}`;
    await this.settingsService.sendTemplatedEmail(
      EmailTrigger.GENERIC,
      email,
      { name: 'there', campaignSubject: policy.name },
      { emailBodyText: bodyHtml },
    );
    policy.auditLog.push({
      action: 'Emailed',
      changes: `Sent to ${email}`,
      actor,
      at: new Date(),
    });
    await policy.save();
    return policy;
  }

  // Discards every version after v1, keeping only the original content --
  // for undoing an unwanted burst of published versions without deleting the
  // policy itself. v1's own sign-offs are left exactly as they were;
  // nextReviewDate is recomputed the same way a first publish sets it.
  async resetToV1(id: string, actor: string): Promise<Policy> {
    const policy = await this.findOne(id);
    if (policy.versions.length <= 1) {
      return policy;
    }
    const removedFrom = policy.versions[1].version;
    const removedTo = policy.versions[policy.versions.length - 1].version;
    policy.versions = [policy.versions[0]];
    policy.reviewRoundFor = undefined;
    if (policy.reviewFrequency) {
      policy.nextReviewDate = addReviewInterval(policy.reviewFrequency);
      policy.reviewDueNotified = false;
    }
    policy.auditLog.push({
      action: 'Reset to v1',
      changes: removedFrom === removedTo ? `Removed v${removedFrom}` : `Removed v${removedFrom}–v${removedTo}`,
      actor,
      at: new Date(),
    });
    await policy.save();
    return policy;
  }

  // Hourly: once a published policy's review date arrives, opens a periodic
  // review round (everyone on the current version reviews it again) unless
  // one is already open, and sends the "review due" notification once.
  @Cron(CronExpression.EVERY_HOUR)
  async notifyDueReviews(): Promise<void> {
    const due = await this.policyModel
      .find({
        status: 'published',
        nextReviewDate: { $lte: today() },
        $or: [{ reviewDueNotified: { $ne: true } }, { reviewRoundFor: { $in: [null, ''] } }],
      })
      .exec();
    for (const policy of due) {
      if (!policy.reviewRoundFor) {
        this.openReviewRound(policy, 'System');
      }
      if (!policy.reviewDueNotified) {
        await this.notificationService.dispatch(
          'Policy review due',
          `"${policy.name}" is due for review.`,
          'policyReviewDue',
        );
        policy.reviewDueNotified = true;
      }
      // A policy with nobody to review it can't open a round; don't re-save
      // it every hour for nothing.
      if (policy.isModified()) await policy.save();
    }
  }
}
