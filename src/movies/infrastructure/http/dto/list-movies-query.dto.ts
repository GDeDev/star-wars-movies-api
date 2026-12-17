import { ApiPropertyOptional } from '@nestjs/swagger'
import { Transform } from 'class-transformer'
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator'
import {
  MOVIE_SORT_FIELDS,
  MovieSortField,
  SORT_ORDERS,
  SortOrder,
} from '../../../domain/movie'
import { PaginationQueryDto } from '../../../../shared/pagination-query.dto'

export class ListMoviesQueryDto extends PaginationQueryDto {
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
