import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator';
import type { CurrentUserShape } from '../auth/current-user.decorator';
import { RequirePermission } from '../auth/require-permission.decorator';
import { AssignUsersDto } from './dto/assign-users.dto';
import { CreatePolicyDto } from './dto/create-policy.dto';
import { PublishVersionDto } from './dto/publish-version.dto';
import { SendPolicyEmailDto } from './dto/send-policy-email.dto';
import { SignPolicyDto } from './dto/sign-policy.dto';
import { UpdatePolicyDto } from './dto/update-policy.dto';
import { PoliciesService } from './policies.service';

@Controller('policies')
export class PoliciesController {
  constructor(private readonly policiesService: PoliciesService) {}

  @Get()
  findAll() {
    return this.policiesService.findAll();
  }

  // Ungated, and declared before ':id' so "staff" isn't swallowed as an id --
  // any staff member composing a policy/version needs this for the sign-off
  // picker, not just those with staff.manage.
  @Get('staff')
  listStaffOptions() {
    return this.policiesService.listStaffOptions();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.policiesService.findOne(id);
  }

  @RequirePermission('bookings.manage')
  @Post()
  create(@Body() dto: CreatePolicyDto, @CurrentUser() user: CurrentUserShape) {
    return this.policiesService.create(dto, user.name);
  }

  @RequirePermission('bookings.manage')
  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdatePolicyDto, @CurrentUser() user: CurrentUserShape) {
    return this.policiesService.update(id, dto, user.name);
  }

  @RequirePermission('bookings.manage')
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.policiesService.remove(id);
  }

  @RequirePermission('bookings.manage')
  @Post(':id/versions')
  publishVersion(
    @Param('id') id: string,
    @Body() dto: PublishVersionDto,
    @CurrentUser() user: CurrentUserShape,
  ) {
    return this.policiesService.publishVersion(id, dto, user.name);
  }

  // No @RequirePermission -- any logged-in staff member completes their own
  // Policy Review.
  @Post(':id/sign')
  signOff(@Param('id') id: string, @Body() dto: SignPolicyDto, @CurrentUser() user: CurrentUserShape) {
    return this.policiesService.signOff(id, user.id, user.name, dto.signedName);
  }

  // Opens a periodic review round now -- every reviewer of the current
  // version has to complete Policy Review again.
  @RequirePermission('bookings.manage')
  @Post(':id/start-review')
  startReview(@Param('id') id: string, @CurrentUser() user: CurrentUserShape) {
    return this.policiesService.startReview(id, user.name);
  }

  @RequirePermission('bookings.manage')
  @Post(':id/remind')
  sendReminder(@Param('id') id: string, @CurrentUser() user: CurrentUserShape) {
    return this.policiesService.sendReminder(id, user.name);
  }

  @RequirePermission('bookings.manage')
  @Post(':id/reset-to-v1')
  resetToV1(@Param('id') id: string, @CurrentUser() user: CurrentUserShape) {
    return this.policiesService.resetToV1(id, user.name);
  }

  @RequirePermission('bookings.manage')
  @Post(':id/send-email')
  sendEmail(@Param('id') id: string, @Body() dto: SendPolicyEmailDto, @CurrentUser() user: CurrentUserShape) {
    return this.policiesService.sendPolicyEmail(id, dto.email, user.name);
  }

  @RequirePermission('bookings.manage')
  @Patch(':id/assign-users')
  assignUsers(@Param('id') id: string, @Body() dto: AssignUsersDto, @CurrentUser() user: CurrentUserShape) {
    return this.policiesService.assignUsers(id, dto.staffIds, user.name);
  }
}
