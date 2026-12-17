import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { Request, Response } from 'express'
import { AppException } from './app.exception'
import { ERROR_CODES, ErrorCode, errorCodeForStatus } from './error-codes'
import { TRACE_ID_HEADER } from './trace-id.middleware'

export interface ErrorBody {
  statusCode: number
  code: ErrorCode
  message: string
  details?: unknown
  traceId: string
}

interface ResolvedError {
  code: ErrorCode
  message: string
  details?: unknown
}

const PRISMA_ERROR_CODES: Record<string, ErrorCode> = {
  P2002: 'CONFLICT',
  P2025: 'NOT_FOUND',
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name)

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp()
    const request = http.getRequest<Request>()
    const response = http.getResponse<Response>()

    const resolved = this.resolve(exception)
    const statusCode = ERROR_CODES[resolved.code].status
    const traceId = String(response.getHeader(TRACE_ID_HEADER) ?? '')

    if (statusCode >= 500) {
      this.logger.error(
        `${request.method} ${request.path} -> ${statusCode} ${resolved.code} traceId=${traceId}`,
        exception instanceof Error ? exception.stack : undefined,
      )
    }

    const body: ErrorBody = {
      statusCode,
      code: resolved.code,
      message: resolved.message,
      ...(resolved.details !== undefined && { details: resolved.details }),
      traceId,
    }

    response.status(statusCode).json(body)
  }

  private resolve(exception: unknown): ResolvedError {
    if (exception instanceof AppException) {
      if (ERROR_CODES[exception.code].status >= 500) {
        return {
          code: exception.code,
          message: ERROR_CODES[exception.code].description,
        }
      }
      return {
        code: exception.code,
        message: exception.message,
        details: exception.details,
      }
    }

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      const code = PRISMA_ERROR_CODES[exception.code] ?? 'INTERNAL_ERROR'
      return { code, message: ERROR_CODES[code].description }
    }

    if (exception instanceof HttpException) {
      const code = errorCodeForStatus(exception.getStatus())
      return {
        code,
        message: this.isClientError(code)
          ? exception.message
          : ERROR_CODES[code].description,
      }
    }

    const status = this.statusOf(exception)
    if (status !== undefined && status >= 400 && status < 500) {
      const code = errorCodeForStatus(status)
      return { code, message: ERROR_CODES[code].description }
    }

    return {
      code: 'INTERNAL_ERROR',
      message: ERROR_CODES.INTERNAL_ERROR.description,
    }
  }

  private isClientError(code: ErrorCode): boolean {
    return ERROR_CODES[code].status < 500
  }

  private statusOf(exception: unknown): number | undefined {
    if (typeof exception !== 'object' || exception === null) return undefined
    const { status } = exception as { status?: unknown }
    return typeof status === 'number' ? status : undefined
  }
}
