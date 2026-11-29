import { IsArray, IsIn, IsMongoId, IsOptional } from 'class-validator';

// POST /invoices/:id/bookings -- tick or untick bookings on an invoice.
export class SetInvoiceBookingsDto {
  @IsOptional()
  @IsArray()
  @IsMongoId({ each: true })
  link?: string[];

  @IsOptional()
  @IsArray()
  @IsMongoId({ each: true })
  unlink?: string[];

  // 'follow' (the default): a Draft or Scheduled invoice's lines follow the
  // bookings, and a sent one records the change. 'keep': only link them (for
  // Generate Invoices, which builds the lines itself).
  @IsOptional()
  @IsIn(['follow', 'keep'])
  lines?: 'follow' | 'keep';
}

// POST /invoices/:id/booking-changes -- deal with a sent invoice's changes.
export class ResolveBookingChangesDto {
  @IsIn(['update', 'difference', 'dismiss'])
  action: 'update' | 'difference' | 'dismiss';
}
