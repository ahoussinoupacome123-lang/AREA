import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class RegisterRequest {
  @ApiProperty({ format: 'email' })
  @IsEmail()
  @MaxLength(254)
  email!: string;

  // 12, which is what both clients tell the user on screen and what the fake
  // server has always enforced. The server was the one place still accepting
  // 8, so a password the hint called too short was created anyway.
  @ApiProperty({ minLength: 12, maxLength: 128 })
  @IsString()
  @MinLength(12)
  @MaxLength(128)
  password!: string;
}

export class ConfirmRequest {
  @ApiProperty({ format: 'email', description: 'The address the code was sent to' })
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({
    description: 'The six digits from the confirmation mail',
    pattern: '^[0-9]{6}$',
    example: '042913',
  })
  @IsString()
  // A fixed shape, so a code of the wrong length is refused before any
  // lookup and cannot be used to probe timing.
  @Matches(/^[0-9]{6}$/, { message: 'code must be six digits' })
  code!: string;
}

export class ResendConfirmationRequest {
  @ApiProperty({ format: 'email' })
  @IsEmail()
  @MaxLength(254)
  email!: string;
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
