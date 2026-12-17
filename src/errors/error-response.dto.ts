import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'

export class ErrorResponseDto {
  @ApiProperty({ example: 400 })
  statusCode!: number

  @ApiProperty({
    example: 'VALIDATION_FAILED',
    description: 'Stable code. See GET /api/v1/errors for the full list.',
  })
  code!: string

  @ApiProperty({ example: 'One or more fields failed validation.' })
  message!: string

  @ApiPropertyOptional({
    description: 'Extra context, such as the fields that failed validation.',
  })
  details?: unknown

  @ApiProperty({ description: 'Same value as the X-Trace-Id response header.' })
  traceId!: string
}
