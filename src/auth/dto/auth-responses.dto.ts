import { ApiProperty } from '@nestjs/swagger'
import { Role } from '@prisma/client'

export class RegisteredUserDto {
  @ApiProperty({ format: 'uuid' })
  id!: string

  @ApiProperty({ example: 'ana@example.com' })
  email!: string

  @ApiProperty({ enum: Role, example: Role.USER })
  role!: Role

  @ApiProperty()
  createdAt!: Date
}

export class AccessTokenDto {
  @ApiProperty({
    description: 'JWT to send as `Authorization: Bearer <token>`',
  })
  accessToken!: string

  @ApiProperty({ example: 'Bearer' })
  tokenType!: 'Bearer'

  @ApiProperty({
    description: 'Seconds until the token expires',
    example: 3600,
  })
  expiresIn!: number
}
