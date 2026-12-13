import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class AvatarConfigDto {
  @IsIn(['female', 'male'])
  gender!: 'female' | 'male';

  @Matches(/^#[0-9a-fA-F]{6}$/)
  skinTone!: string;

  @IsIn(['waves', 'bob', 'pompadour', 'fade', 'ponytail', 'afro'])
  hairStyle!: string;

  @Matches(/^#[0-9a-fA-F]{6}$/)
  hairColor!: string;

  @IsIn(['resort_linen', 'neon_jacket', 'evening_silk', 'street_hoodie', 'yacht_blazer'])
  outfit!: string;

  @Matches(/^#[0-9a-fA-F]{6}$/)
  outfitColor!: string;

  @IsIn(['none', 'aviators', 'neon_visor', 'gold_chain'])
  accessory!: string;

  @IsIn(['warm', 'sharp', 'playful'])
  facePreset!: string;
}

export class UpdateProfileDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(24)
  @Matches(/^[a-zA-Z0-9_ ]+$/)
  username?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  bio?: string;

  @ApiPropertyOptional({ type: AvatarConfigDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => AvatarConfigDto)
  avatarConfig?: AvatarConfigDto;
}

export class UpdatePrivacyDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  privacyAllowInvites?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  privacyShowOnline?: boolean;

  @ApiPropertyOptional({ enum: ['low', 'medium', 'high'] })
  @IsOptional()
  @IsIn(['low', 'medium', 'high'])
  qualityPreset?: 'low' | 'medium' | 'high';
}
