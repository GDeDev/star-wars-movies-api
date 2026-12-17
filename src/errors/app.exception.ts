import { HttpException } from '@nestjs/common'
import { ERROR_CODES, ErrorCode } from './error-codes'

export class AppException extends HttpException {
  constructor(
    readonly code: ErrorCode,
    message: string = ERROR_CODES[code].description,
    readonly details?: unknown,
  ) {
    super(message, ERROR_CODES[code].status)
  }
}
