import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export const SOCIAL_REQUEST_KINDS = [
  'friend',
  'chat_unlock',
  'cafe_date',
  'beach_date',
  'rooftop_date',
  'nightclub_date',
  'city_ride',
  'yacht_date',
  'relationship_upgrade',
] as const;

export const RELATIONSHIP_STAGES = [
  'friends',
  'getting_closer',
  'dating',
  'virtual_couple',
] as const;

export const REPORT_REASONS = [
  'harassment',
  'spam',
  'inappropriate_chat',
  'underage_concern',
  'position_spoofing',
  'other',
] as const;

export class CreateSocialRequestDto {
  @ApiProperty()
  @IsUUID()
  toUserId!: string;

  @ApiProperty({ enum: SOCIAL_REQUEST_KINDS })
  @IsEnum(SOCIAL_REQUEST_KINDS)
  kind!: (typeof SOCIAL_REQUEST_KINDS)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  venueId?: string;

  @ApiPropertyOptional({ enum: RELATIONSHIP_STAGES })
  @IsOptional()
  @IsEnum(RELATIONSHIP_STAGES)
  targetStage?: (typeof RELATIONSHIP_STAGES)[number];
}

export class RespondSocialRequestDto {
  @ApiProperty({ enum: ['accepted', 'declined', 'cancelled'] })
  @IsEnum(['accepted', 'declined', 'cancelled'])
  decision!: 'accepted' | 'declined' | 'cancelled';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  coupleTitle?: string;
}

export class CoupleActivityDto {
  @ApiProperty({
    enum: ['rooftop_sunset_toast', 'coastal_night_drive', 'yacht_stargazing', 'lounge_duet'],
  })
  @IsEnum(['rooftop_sunset_toast', 'coastal_night_drive', 'yacht_stargazing', 'lounge_duet'])
  activityType!: 'rooftop_sunset_toast' | 'coastal_night_drive' | 'yacht_stargazing' | 'lounge_duet';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  venueId?: string;
}

export class AddMemoryDto {
  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(240)
  description!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  venueId?: string;
}

export class BlockUserDto {
  @ApiProperty()
  @IsUUID()
  targetUserId!: string;
}

export class CreateReportDto {
  @ApiProperty()
  @IsUUID()
  reportedUserId!: string;

  @ApiProperty({ enum: REPORT_REASONS })
  @IsEnum(REPORT_REASONS)
  reason!: (typeof REPORT_REASONS)[number];

  @ApiProperty()
  @IsString()
  @MinLength(5)
  @MaxLength(400)
  details!: string;
}

export class ResolveReportDto {
  @ApiProperty({ enum: ['reviewing', 'resolved', 'dismissed'] })
  @IsEnum(['reviewing', 'resolved', 'dismissed'])
  status!: 'reviewing' | 'resolved' | 'dismissed';

  @ApiPropertyOptional({ enum: ['none', 'mute', 'temp_ban', 'perm_ban'] })
  @IsOptional()
  @IsEnum(['none', 'mute', 'temp_ban', 'perm_ban'])
  sanction?: 'none' | 'mute' | 'temp_ban' | 'perm_ban';
}
