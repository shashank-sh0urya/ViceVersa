import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

export class PurchaseItemDto {
  @ApiProperty({ example: 'solaris_gt' })
  @IsString()
  @MaxLength(40)
  itemId!: string;
}

export class SendGiftDto {
  @ApiProperty()
  @IsUUID()
  toUserId!: string;

  @ApiProperty({ example: 'sunset_rose' })
  @IsString()
  @MaxLength(40)
  giftItemId!: string;
}

export class AdminGrantCoinsDto {
  @ApiProperty()
  @IsUUID()
  targetUserId!: string;

  @ApiProperty({ example: 500 })
  @IsInt()
  @Min(1)
  @Max(100000)
  amount!: number;

  @ApiProperty()
  @IsString()
  @MaxLength(120)
  reason!: string;
}

export class CatalogFilterDto {
  @ApiPropertyOptional({ enum: ['outfit', 'vehicle', 'emote', 'apartment', 'furniture', 'gift'] })
  @IsOptional()
  @IsIn(['outfit', 'vehicle', 'emote', 'apartment', 'furniture', 'gift'])
  category?: string;
}
