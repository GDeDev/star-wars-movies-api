import { AppException } from '../../errors/app.exception'

export function movieNotFound(): AppException {
  return new AppException('NOT_FOUND', 'Movie not found.')
}
