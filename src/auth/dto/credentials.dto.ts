import { ApiProperty } from '@nestjs/swagger'
import { Transform } from 'class-transformer'
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator'

const MAX_PASSWORD_LENGTH = 72
export const MIN_PASSWORD_LENGTH = 8

const normalizeEmail = Transform(({ value }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value,
)

export class SignUpDto {
  @ApiProperty({ example: 'ana@example.com' })
  @normalizeEmail
  @IsEmail()
  @MaxLength(254)
  email!: string

  @ApiProperty({
    minLength: MIN_PASSWORD_LENGTH,
    maxLength: MAX_PASSWORD_LENGTH,
    example: 'a-long-password',
  })
  @IsString()
  @MinLength(MIN_PASSWORD_LENGTH)
  @MaxLength(MAX_PASSWORD_LENGTH)
  password!: string
}

export class LoginDto {
  @ApiProperty({ example: 'ana@example.com' })
  @normalizeEmail
  @IsEmail()
  @MaxLength(254)
  email!: string

  @ApiProperty({ example: 'a-long-password' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_PASSWORD_LENGTH)
  password!: string
}
