import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class SendMessageDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  body!: string;

  @ApiPropertyOptional({ enum: ['text', 'suggested', 'gift', 'date_moment'], default: 'text' })
  @IsOptional()
  @IsEnum(['text', 'suggested', 'gift', 'date_moment'])
  kind?: 'text' | 'suggested' | 'gift' | 'date_moment';
}

export class SuggestionQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  venueContext?: string;
}
