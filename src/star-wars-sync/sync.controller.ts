import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
} from '@nestjs/common'
import { CommandBus, QueryBus } from '@nestjs/cqrs'
import {
  ApiBadGatewayResponse,
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiGatewayTimeoutResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { SyncTrigger, Role } from '@prisma/client'
import { Roles } from '../auth/decorators'
import { ErrorResponseDto } from '../errors/error-response.dto'
import { UpsertResult } from '../movies/domain/movie'
import { PaginationQueryDto } from '../shared/pagination-query.dto'
import { ListSyncRunsQuery } from './list-sync-runs'
import { SyncRunPageDto } from './sync-run.dto'
import { SyncMoviesCommand } from './sync-movies'

export class SyncResultDto {
  @ApiProperty({ example: 6, description: 'Movies that did not exist yet' })
  created!: number

  @ApiProperty({ example: 0, description: 'Movies that already existed' })
  updated!: number
}

@ApiTags('movies')
@Controller('movies/sync')
export class SyncController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @Roles(Role.ADMIN)
  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Synchronize movies with the Star Wars API (admin only)',
    description:
      'Idempotent: movies are matched by their external id, so running it twice does not create duplicates. The scheduled sync runs the same command.',
  })
  @ApiOkResponse({ type: SyncResultDto })
  @ApiUnauthorizedResponse({ type: ErrorResponseDto })
  @ApiForbiddenResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'SYNC_ALREADY_RUNNING.',
  })
  @ApiBadGatewayResponse({
    type: ErrorResponseDto,
    description:
      'EXTERNAL_BAD_RESPONSE. The external API sent an invalid response.',
  })
  @ApiServiceUnavailableResponse({
    type: ErrorResponseDto,
    description: 'EXTERNAL_UNAVAILABLE.',
  })
  @ApiGatewayTimeoutResponse({
    type: ErrorResponseDto,
    description: 'EXTERNAL_TIMEOUT.',
  })
  sync(): Promise<UpsertResult> {
    return this.commands.execute(new SyncMoviesCommand(SyncTrigger.MANUAL))
  }

  @Roles(Role.ADMIN)
  @Get('history')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'List past synchronizations (admin only)',
    description:
      'Newest first. Each run shows its origin (MANUAL or CRON), status, dates and counts.',
  })
  @ApiOkResponse({ type: SyncRunPageDto })
  @ApiBadRequestResponse({
    type: ErrorResponseDto,
    description: 'VALIDATION_FAILED. Invalid page or limit.',
  })
  @ApiUnauthorizedResponse({ type: ErrorResponseDto })
  @ApiForbiddenResponse({ type: ErrorResponseDto })
  history(@Query() { page, limit }: PaginationQueryDto) {
    return this.queries.execute(new ListSyncRunsQuery(page, limit))
  }
}
