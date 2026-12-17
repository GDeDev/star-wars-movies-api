import { ApiProperty } from '@nestjs/swagger'

export class MovieDto {
  @ApiProperty({ format: 'uuid' })
  id!: string

  @ApiProperty({
    nullable: true,
    type: String,
    description:
      'Identifier in the Star Wars API. Null for movies created by hand.',
  })
  externalId!: string | null

  @ApiProperty({ example: 'A New Hope' })
  title!: string

  @ApiProperty({ example: 4 })
  episodeId!: number

  @ApiProperty()
  openingCrawl!: string

  @ApiProperty({ example: 'George Lucas' })
  director!: string

  @ApiProperty({ example: 'Gary Kurtz, Rick McCallum' })
  producer!: string

  @ApiProperty({ example: '1977-05-25T00:00:00.000Z' })
  releaseDate!: Date

  @ApiProperty()
  createdAt!: Date

  @ApiProperty()
  updatedAt!: Date
}

export class PageMetaDto {
  @ApiProperty({ example: 1 })
  page!: number

  @ApiProperty({ example: 10 })
  limit!: number

  @ApiProperty({ example: 6 })
  total!: number

  @ApiProperty({ example: 1 })
  totalPages!: number
}

export class MoviePageDto {
  @ApiProperty({ type: [MovieDto] })
  data!: MovieDto[]

  @ApiProperty({ type: PageMetaDto })
  meta!: PageMetaDto
}
