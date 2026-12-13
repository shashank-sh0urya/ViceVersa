import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class EquipVehicleDto {
  @ApiPropertyOptional({ example: '#ec4899' })
  @IsOptional()
  @Matches(/^#[0-9a-fA-F]{6}$/)
  colorHex?: string;
}

export class CustomizeVehicleDto {
  @ApiPropertyOptional({ example: '#06b6d4' })
  @IsOptional()
  @Matches(/^#[0-9a-fA-F]{6}$/)
  paintHex?: string;

  @ApiPropertyOptional({ example: 'aero_chrome' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  rimStyle?: string;

  @ApiPropertyOptional({ example: '#a855f7' })
  @IsOptional()
  @Matches(/^#[0-9a-fA-F]{6}$/)
  neonUnderglowHex?: string;

  @ApiPropertyOptional({ example: 'VICE01' })
  @IsOptional()
  @Matches(/^[A-Za-z0-9]{2,8}$/)
  plateText?: string;
}
