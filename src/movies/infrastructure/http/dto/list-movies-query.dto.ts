import { ApiPropertyOptional } from '@nestjs/swagger'
import { Transform, Type } from 'class-transformer'
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator'
import {
  MOVIE_SORT_FIELDS,
  MovieSortField,
  SORT_ORDERS,
  SortOrder,
} from '../../../domain/movie'

export const DEFAULT_PAGE_SIZE = 10
export const MAX_PAGE_SIZE = 100

export class ListMoviesQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1

  @ApiPropertyOptional({
    default: DEFAULT_PAGE_SIZE,
    minimum: 1,
    maximum: MAX_PAGE_SIZE,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  limit: number = DEFAULT_PAGE_SIZE

  @ApiPropertyOptional({ description: 'Case-insensitive match on the title' })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || undefined : value,
  )
  @IsString()
  @MaxLength(100)
  search?: string

  @ApiPropertyOptional({ enum: MOVIE_SORT_FIELDS, default: 'releaseDate' })
  @IsOptional()
  @IsIn(MOVIE_SORT_FIELDS)
  sortBy: MovieSortField = 'releaseDate'

  @ApiPropertyOptional({ enum: SORT_ORDERS, default: 'asc' })
  @IsOptional()
  @IsIn(SORT_ORDERS)
  order: SortOrder = 'asc'
}
