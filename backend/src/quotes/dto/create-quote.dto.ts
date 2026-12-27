import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEmail,
  IsIn,
  IsMongoId,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

export class LineItemDto {
  @IsNotEmpty()
  @IsString()
  description: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  quantity: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  unitPrice: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  discountPercent?: number;
}

// One calendar-picked Visits day (see QuoteVisitDay in ../schemas/quote.schema.ts).
export class QuoteVisitDayDto {
  @IsDateString()
  date: string;

  @IsIn(['1', '2'])
  visits: string;

  @IsIn(['20', '30', '40'])
  duration: string;

  // A 2-visit day's PM visit length when it differs from `duration` (then
  // the AM length); see QuoteVisitDay.
  @IsOptional()
  @IsIn(['20', '30', '40'])
  pmDuration?: string;

  @IsOptional()
  @IsIn(['AM', 'PM'])
  visitTime?: string;
}

// One calendar-picked Day Care day (see QuoteDayCareDay).
export class QuoteDayCareDayDto {
  @IsDateString()
  date: string;

  @IsIn(['AM', 'PM'])
  dropOffPeriod: string;

  @IsIn(['AM', 'PM'])
  collectionPeriod: string;
}

// See QuoteVisitPlan in ../schemas/quote.schema.ts -- the Visits section of
// the admin quote form, persisted so accepting the quote can create the
// matching DayBookings.
export class QuoteVisitPlanDto {
  @IsArray()
  @ArrayMinSize(1)
  @IsMongoId({ each: true })
  animals: string[];

  @IsDateString()
  startDate: string;

  @IsDateString()
  endDate: string;

  @IsIn(['1', '2'])
  visitsPerDay: string;

  @IsIn(['1', '2'])
  visitsFirstDay: string;

  @IsIn(['1', '2'])
  visitsLastDay: string;

  @IsOptional()
  @IsIn(['20', '30', '40'])
  visitDuration?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(366)
  @ValidateNested({ each: true })
  @Type(() => QuoteVisitDayDto)
  days?: QuoteVisitDayDto[];
}

// See QuoteDayCarePlan in ../schemas/quote.schema.ts.
export class QuoteDayCarePlanDto {
  @IsArray()
  @ArrayMinSize(1)
  @IsMongoId({ each: true })
  animals: string[];

  @IsDateString()
  date: string;

  @IsIn(['AM', 'PM'])
  dropOffPeriod: string;

  @IsString()
  dropOffTime: string;

  @IsIn(['AM', 'PM'])
  collectionPeriod: string;

  @IsString()
  collectionTime: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(366)
  @ValidateNested({ each: true })
  @Type(() => QuoteDayCareDayDto)
  days?: QuoteDayCareDayDto[];
}

// See QuoteBoardingPlan in ../schemas/quote.schema.ts.
export class QuoteBoardingPlanDto {
  @IsArray()
  @ArrayMinSize(1)
  @IsMongoId({ each: true })
  animals: string[];

  @IsDateString()
  startDate: string;

  @IsString()
  dropOffTime: string;

  @IsDateString()
  endDate: string;

  @IsString()
  pickUpTime: string;
}

export class CreateQuoteDto {
  // Exactly one of `customer` or manualCustomerName+manualCustomerEmail is
  // required -- enforced in QuotesService.create() (a "one of" constraint
  // isn't easily declarative with class-validator).
  @IsOptional()
  @IsMongoId()
  customer?: string;

  @IsOptional()
  @IsString()
  manualCustomerName?: string;

  @IsOptional()
  @IsEmail()
  manualCustomerEmail?: string;

  @IsOptional()
  @IsMongoId()
  booking?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => LineItemDto)
  lineItems: LineItemDto[];

  @IsDateString()
  issueDate: string;

  // Ignored on create — quotes are always valid for 7 days from the issue date
  // (set in QuotesService.create). Optional so clients needn't send it.
  @IsOptional()
  @IsDateString()
  validUntil?: string;

  @IsOptional()
  @IsString()
  paymentTerms?: string;

  @IsOptional()
  @IsString()
  subject?: string;

  // null explicitly clears a previously-saved plan (e.g. staff emptied the
  // Visits section while editing the quote). A quote only ever carries one of
  // visitPlan/dayCarePlan/boardingPlan -- the admin form's toggles are
  // mutually exclusive -- but the backend doesn't enforce that itself, same
  // as it doesn't enforce the customer/manual-customer "one of" either.
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @ValidateNested()
  @Type(() => QuoteVisitPlanDto)
  visitPlan?: QuoteVisitPlanDto | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @ValidateNested()
  @Type(() => QuoteDayCarePlanDto)
  dayCarePlan?: QuoteDayCarePlanDto | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @ValidateNested()
  @Type(() => QuoteBoardingPlanDto)
  boardingPlan?: QuoteBoardingPlanDto | null;
}
