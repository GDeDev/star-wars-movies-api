import { ValidationError, ValidationPipe } from '@nestjs/common'
import { AppException } from '../errors/app.exception'

interface FieldError {
  field: string
  messages: string[]
}

function flatten(errors: ValidationError[], parent = ''): FieldError[] {
  return errors.flatMap((error) => {
    const field = parent ? `${parent}.${error.property}` : error.property
    const own = error.constraints
      ? [{ field, messages: Object.values(error.constraints) }]
      : []
    return [...own, ...flatten(error.children ?? [], field)]
  })
}

export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: (errors) =>
      new AppException(
        'VALIDATION_FAILED',
        'One or more fields failed validation.',
        flatten(errors),
      ),
  })
}
