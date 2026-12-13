import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

export const DISTRICT_IDS = [
  'ocean_blvd',
  'downtown_skyline',
  'neon_district',
  'sunset_beach',
  'marina_harbor',
  'racing_circuit',
  'luxury_hills',
  'romance_island',
] as const;

export class EnterWorldDto {
  @ApiProperty({ enum: DISTRICT_IDS })
  @IsEnum(DISTRICT_IDS)
  districtId!: (typeof DISTRICT_IDS)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  preferredShardId?: string;
}

export class TransferDistrictDto {
  @ApiProperty({ enum: DISTRICT_IDS })
  @IsEnum(DISTRICT_IDS)
  targetDistrictId!: (typeof DISTRICT_IDS)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  fromShardId?: string;
}

export class ShardHeartbeatDto {
  @ApiProperty()
  @IsString()
  @MaxLength(64)
  shardId!: string;

  @ApiProperty({ enum: DISTRICT_IDS })
  @IsEnum(DISTRICT_IDS)
  districtId!: (typeof DISTRICT_IDS)[number];

  @ApiProperty()
  @IsString()
  @MaxLength(64)
  sessionName!: string;

  @ApiProperty()
  @IsInt()
  @Min(0)
  @Max(500)
  playerCount!: number;

  @ApiProperty()
  @IsInt()
  @Min(4)
  @Max(500)
  maxPlayers!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(48)
  region?: string;
}

export class ValidateInteractionDto {
  @ApiProperty()
  @IsUUID()
  actorUserId!: string;

  @ApiProperty({
    enum: ['vehicle_enter', 'vehicle_passenger', 'venue_seat', 'apartment_enter', 'emote_trigger'],
  })
  @IsEnum(['vehicle_enter', 'vehicle_passenger', 'venue_seat', 'apartment_enter', 'emote_trigger'])
  action!: 'vehicle_enter' | 'vehicle_passenger' | 'venue_seat' | 'apartment_enter' | 'emote_trigger';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  targetId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  peerUserId?: string;
}
