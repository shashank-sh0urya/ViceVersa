import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class RegisterDto {
  @ApiProperty({ example: 'elena@viceverse.gg' })
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @ApiProperty({ example: 'S3cure!MiamiNights99', minLength: 10 })
  @IsString()
  @MinLength(10)
  @MaxLength(128)
  password!: string;

  @ApiProperty({ example: 'Elena_Bay' })
  @IsString()
  @MinLength(2)
  @MaxLength(24)
  @Matches(/^[a-zA-Z0-9_ ]+$/)
  username!: string;

  @ApiProperty({ example: '1998-06-15' })
  @IsDateString()
  birthDate!: string;

  @ApiProperty({ example: true })
  @IsBoolean()
  adultConfirmed!: boolean;

  @ApiPropertyOptional({ example: 'android-pixel9-01' })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  deviceId?: string;
}

export class LoginDto {
  @ApiProperty({ example: 'elena@viceverse.gg' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'S3cure!MiamiNights99' })
  @IsString()
  @IsNotEmpty()
  password!: string;

  @ApiPropertyOptional({ example: 'android-pixel9-01' })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  deviceId?: string;
}

export class OidcExchangeDto {
  @ApiProperty({ description: 'Firebase or Identity Platform ID Token' })
  @IsString()
  @IsNotEmpty()
  idToken!: string;

  @ApiPropertyOptional({ example: 'Elena_Bay' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(24)
  @Matches(/^[a-zA-Z0-9_ ]+$/)
  username?: string;

  @ApiPropertyOptional({ example: '1998-06-15' })
  @IsOptional()
  @IsDateString()
  birthDate?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  adultConfirmed?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(128)
  deviceId?: string;
}

export class RefreshTokenDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  refreshToken!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(128)
  deviceId?: string;
}
