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
  INVALID_CREDENTIALS: {
    status: HttpStatus.UNAUTHORIZED,
    description: 'The email or password is incorrect.',
  },
  EMAIL_ALREADY_EXISTS: {
    status: HttpStatus.CONFLICT,
    description: 'A user with this email already exists.',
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

const CODE_BY_STATUS: Partial<Record<number, ErrorCode>> = {
  [HttpStatus.BAD_REQUEST]: 'BAD_REQUEST',
  [HttpStatus.UNAUTHORIZED]: 'UNAUTHORIZED',
  [HttpStatus.FORBIDDEN]: 'FORBIDDEN',
  [HttpStatus.NOT_FOUND]: 'NOT_FOUND',
  [HttpStatus.CONFLICT]: 'CONFLICT',
  [HttpStatus.PAYLOAD_TOO_LARGE]: 'PAYLOAD_TOO_LARGE',
  [HttpStatus.TOO_MANY_REQUESTS]: 'RATE_LIMITED',
}

export function errorCodeForStatus(status: number): ErrorCode {
  const code = CODE_BY_STATUS[status]
  if (code) return code
  return status >= 500 ? 'INTERNAL_ERROR' : 'BAD_REQUEST'
}
