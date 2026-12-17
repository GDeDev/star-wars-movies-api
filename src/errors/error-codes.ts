import { HttpStatus } from '@nestjs/common'

export const ERROR_CODES = {
  BAD_REQUEST: {
    status: HttpStatus.BAD_REQUEST,
    description: 'The request is malformed.',
  },
  VALIDATION_FAILED: {
    status: HttpStatus.BAD_REQUEST,
    description: 'One or more fields failed validation.',
  },
  UNAUTHORIZED: {
    status: HttpStatus.UNAUTHORIZED,
    description: 'Authentication is missing or invalid.',
  },
  FORBIDDEN: {
    status: HttpStatus.FORBIDDEN,
    description:
      'The authenticated user is not allowed to perform this action.',
  },
  NOT_FOUND: {
    status: HttpStatus.NOT_FOUND,
    description: 'The requested resource does not exist.',
  },
  CONFLICT: {
    status: HttpStatus.CONFLICT,
    description: 'The request conflicts with the current state of a resource.',
  },
  PAYLOAD_TOO_LARGE: {
    status: HttpStatus.PAYLOAD_TOO_LARGE,
    description: 'The request body exceeds the allowed size.',
  },
  RATE_LIMITED: {
    status: HttpStatus.TOO_MANY_REQUESTS,
    description: 'Too many requests. Retry later.',
  },
  INTERNAL_ERROR: {
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    description: 'An unexpected error occurred.',
  },
} as const satisfies Record<string, { status: number; description: string }>

export type ErrorCode = keyof typeof ERROR_CODES

export function errorCodeForStatus(status: number): ErrorCode {
  const match = (Object.keys(ERROR_CODES) as ErrorCode[]).find(
    (code) =>
      ERROR_CODES[code].status === status && code !== 'VALIDATION_FAILED',
  )
  if (match) return match
  return status >= 500 ? 'INTERNAL_ERROR' : 'BAD_REQUEST'
}
