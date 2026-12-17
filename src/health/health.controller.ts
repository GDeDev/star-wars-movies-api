import { Controller, Get, VERSION_NEUTRAL } from '@nestjs/common'
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger'
import {
  HealthCheck,
  HealthCheckResult,
  HealthCheckService,
} from '@nestjs/terminus'
import { SkipThrottle } from '@nestjs/throttler'
import { Public } from '../auth/decorators'
import { ErrorResponseDto } from '../errors/error-response.dto'
import { DatabaseHealthIndicator } from './database.health-indicator'

@ApiTags('health')
@Public()
@SkipThrottle()
@Controller({ path: 'health', version: VERSION_NEUTRAL })
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly database: DatabaseHealthIndicator,
  ) {}

  @Get()
  @HealthCheck()
  @ApiOperation({
    summary: 'Health check',
    description:
      'Reports the state of the app and its database. It is served outside /api/v1 and is exempt from rate limiting.',
  })
  @ApiOkResponse({
    description: 'The app and the database are up.',
    schema: {
      example: {
        status: 'ok',
        info: { database: { status: 'up' } },
        error: {},
        details: { database: { status: 'up' } },
      },
    },
  })
  @ApiServiceUnavailableResponse({
    type: ErrorResponseDto,
    description: 'SERVICE_UNAVAILABLE. The database does not respond.',
  })
  check(): Promise<HealthCheckResult> {
    return this.health.check([() => this.database.check('database')])
  }
}
