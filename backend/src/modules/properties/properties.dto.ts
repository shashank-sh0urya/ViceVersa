import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class UpdateApartmentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(48)
  customName?: string;

  @ApiPropertyOptional({ enum: ['coastal_modern', 'marina_modern', 'hills_luxury', 'neon_penthouse'] })
  @IsOptional()
  @IsEnum(['coastal_modern', 'marina_modern', 'hills_luxury', 'neon_penthouse'])
  interiorTheme?: 'coastal_modern' | 'marina_modern' | 'hills_luxury' | 'neon_penthouse';

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowPartnerAccess?: boolean;
}

export class PlaceFurnitureDto {
  @ApiProperty({ example: 'velvet_sofa' })
  @IsString()
  @MaxLength(40)
  furnitureItemId!: string;

  @ApiProperty()
  @IsNumber()
  @Min(-50)
  @Max(50)
  posX!: number;

  @ApiProperty()
  @IsNumber()
  @Min(-5)
  @Max(20)
  posY!: number;

  @ApiProperty()
  @IsNumber()
  @Min(-50)
  @Max(50)
  posZ!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(360)
  rotY?: number;

  @ApiPropertyOptional({ example: '#06b6d4' })
  @IsOptional()
  @Matches(/^#[0-9a-fA-F]{6}$/)
  colorHex?: string;
}

export class MoveFurnitureDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(-50)
  @Max(50)
  posX?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(-5)
  @Max(20)
  posY?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(-50)
  @Max(50)
  posZ?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(360)
  rotY?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^#[0-9a-fA-F]{6}$/)
  colorHex?: string;
}
