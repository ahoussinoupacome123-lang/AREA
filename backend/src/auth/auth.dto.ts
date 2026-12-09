import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class RegisterRequest {
  @ApiProperty({ format: 'email' })
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({ minLength: 8, maxLength: 128 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;
}

export class ConfirmRequest {
  @ApiProperty({ description: 'The token from the confirmation link' })
  @IsString()
  @MinLength(1)
  token!: string;
}

export class LoginRequest {
  @ApiProperty({ format: 'email' })
  @IsEmail()
  email!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(128)
  password!: string;

  @ApiPropertyOptional({
    enum: ['web', 'android'],
    default: 'web',
    description:
      'Which client is signing in. `web` receives the refresh token as an httpOnly cookie; ' +
      '`android` receives it in the body (contract 8.1).',
  })
  @IsOptional()
  @IsIn(['web', 'android'])
  client?: 'web' | 'android';
}

export class RefreshRequest {
  @ApiPropertyOptional({ description: 'Android only. The web client sends the cookie instead.' })
  @IsOptional()
  @IsString()
  refresh_token?: string;
}

export class User {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'email' })
  email!: string;

  @ApiProperty()
  confirmed!: boolean;
}

export class Session {
  @ApiProperty()
  access_token!: string;

  @ApiProperty({ format: 'date-time', description: '15 minutes out (contract 8.1)' })
  expires_at!: string;

  @ApiPropertyOptional({
    description:
      'Android only. The web client receives it as an httpOnly cookie and this field is ' +
      'omitted: absent means "does not apply here" (contract section 3).',
  })
  refresh_token?: string;

  @ApiProperty({ type: User })
  user!: User;
}
