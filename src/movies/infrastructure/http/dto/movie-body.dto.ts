import { ApiProperty, PartialType } from '@nestjs/swagger'
import {
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsString,
  MaxLength,
  Min,
} from 'class-validator'
import { Transform } from 'class-transformer'

const trimmed = Transform(({ value }) =>
  typeof value === 'string' ? value.trim() : value,
)

export class CreateMovieDto {
  @ApiProperty({ example: 'A New Hope', maxLength: 200 })
  @trimmed
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title!: string

  @ApiProperty({ example: 4, minimum: 1 })
  @IsInt()
  @Min(1)
  episodeId!: number

  @ApiProperty({ example: 'It is a period of civil war...' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  openingCrawl!: string

  @ApiProperty({ example: 'George Lucas', maxLength: 200 })
  @trimmed
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  director!: string

  @ApiProperty({ example: 'Gary Kurtz, Rick McCallum', maxLength: 200 })
  @trimmed
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  producer!: string

  @ApiProperty({ example: '1977-05-25', description: 'ISO 8601 date' })
  @IsISO8601({ strict: true })
  releaseDate!: string
}

export class UpdateMovieDto extends PartialType(CreateMovieDto) {}
