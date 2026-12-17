import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common'
import { CommandBus, QueryBus } from '@nestjs/cqrs'
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { Role } from '@prisma/client'
import { Public, Roles } from '../../../auth/decorators'
import { AppException } from '../../../errors/app.exception'
import { ErrorResponseDto } from '../../../errors/error-response.dto'
import { CreateMovieCommand } from '../../application/commands/create-movie'
import { DeleteMovieCommand } from '../../application/commands/delete-movie'
import { UpdateMovieCommand } from '../../application/commands/update-movie'
import { GetMovieQuery } from '../../application/queries/get-movie'
import { ListMoviesQuery } from '../../application/queries/list-movies'
import { Movie, MovieChanges, Page } from '../../domain/movie'
import { CreateMovieDto, UpdateMovieDto } from './dto/movie-body.dto'
import { ListMoviesQueryDto } from './dto/list-movies-query.dto'
import { MovieDto, MoviePageDto } from './dto/movie-responses.dto'

const parseId = new ParseUUIDPipe({
  exceptionFactory: () =>
    new AppException('VALIDATION_FAILED', 'id must be a UUID.'),
})

const toChanges = (dto: UpdateMovieDto): MovieChanges => ({
  ...dto,
  releaseDate:
    dto.releaseDate === undefined ? undefined : new Date(dto.releaseDate),
})

@ApiTags('movies')
@Controller('movies')
export class MoviesController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @Public()
  @Get()
  @ApiOperation({
    summary: 'List movies',
    description:
      'Public: the assignment does not restrict the listing. Supports pagination, title search and sorting.',
  })
  @ApiOkResponse({ type: MoviePageDto })
  @ApiBadRequestResponse({
    type: ErrorResponseDto,
    description: 'VALIDATION_FAILED. Invalid page, limit, sortBy or order.',
  })
  list(@Query() query: ListMoviesQueryDto): Promise<Page<Movie>> {
    return this.queries.execute(new ListMoviesQuery(query))
  }

  @Roles(Role.USER)
  @Get(':id')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get a movie',
    description:
      'Regular users only, as the assignment states. An ADMIN receives 403.',
  })
  @ApiOkResponse({ type: MovieDto })
  @ApiUnauthorizedResponse({ type: ErrorResponseDto })
  @ApiForbiddenResponse({
    type: ErrorResponseDto,
    description: 'FORBIDDEN. Only the USER role can read a movie.',
  })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  get(@Param('id', parseId) id: string): Promise<Movie> {
    return this.queries.execute(new GetMovieQuery(id))
  }

  @Roles(Role.ADMIN)
  @Post()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a movie (admin only)' })
  @ApiCreatedResponse({ type: MovieDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiUnauthorizedResponse({ type: ErrorResponseDto })
  @ApiForbiddenResponse({ type: ErrorResponseDto })
  create(@Body() dto: CreateMovieDto): Promise<Movie> {
    return this.commands.execute(
      new CreateMovieCommand({
        ...dto,
        releaseDate: new Date(dto.releaseDate),
      }),
    )
  }

  @Roles(Role.ADMIN)
  @Patch(':id')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Update a movie (admin only)',
    description: 'Partial update. At least one field is required.',
  })
  @ApiOkResponse({ type: MovieDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiUnauthorizedResponse({ type: ErrorResponseDto })
  @ApiForbiddenResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  update(
    @Param('id', parseId) id: string,
    @Body() dto: UpdateMovieDto,
  ): Promise<Movie> {
    return this.commands.execute(new UpdateMovieCommand(id, toChanges(dto)))
  }

  @Roles(Role.ADMIN)
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete a movie (admin only)' })
  @ApiNoContentResponse()
  @ApiUnauthorizedResponse({ type: ErrorResponseDto })
  @ApiForbiddenResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  async remove(@Param('id', parseId) id: string): Promise<void> {
    await this.commands.execute(new DeleteMovieCommand(id))
  }
}
