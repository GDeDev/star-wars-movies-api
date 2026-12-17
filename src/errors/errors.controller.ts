import { Controller, Get } from '@nestjs/common'
import {
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiTags,
} from '@nestjs/swagger'
import { Public } from '../auth/decorators'
import { ERROR_CODES, ErrorCode } from './error-codes'

export class ErrorCodeDto {
  @ApiProperty({ example: 'VALIDATION_FAILED' })
  code!: string

  @ApiProperty({ example: 400 })
  statusCode!: number

  @ApiProperty({ example: 'One or more fields failed validation.' })
  description!: string
}

@ApiTags('errors')
@Public()
@Controller('errors')
export class ErrorsController {
  @Get()
  @ApiOperation({ summary: 'List every error code the API can return' })
  @ApiOkResponse({ type: ErrorCodeDto, isArray: true })
  list(): ErrorCodeDto[] {
    return (Object.keys(ERROR_CODES) as ErrorCode[]).map((code) => ({
      code,
      statusCode: ERROR_CODES[code].status,
      description: ERROR_CODES[code].description,
    }))
  }
}
