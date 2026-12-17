import { ApiProperty } from '@nestjs/swagger'
import { SyncStatus, SyncTrigger } from '@prisma/client'
import { PageMetaDto } from '../movies/infrastructure/http/dto/movie-responses.dto'

export class SyncRunDto {
  @ApiProperty({ format: 'uuid' })
  id!: string

  @ApiProperty({
    enum: SyncTrigger,
    description: 'MANUAL for the endpoint, CRON for the scheduled run',
  })
  trigger!: SyncTrigger

  @ApiProperty({ enum: SyncStatus })
  status!: SyncStatus

  @ApiProperty({
    nullable: true,
    type: String,
    example: 'EXTERNAL_TIMEOUT',
    description: 'Error code of a failed run',
  })
  errorCode!: string | null

  @ApiProperty({ example: 6 })
  created!: number

  @ApiProperty({ example: 0 })
  updated!: number

  @ApiProperty()
  startedAt!: Date

  @ApiProperty({ nullable: true, type: Date })
  finishedAt!: Date | null
}

export class SyncRunPageDto {
  @ApiProperty({ type: [SyncRunDto] })
  data!: SyncRunDto[]

  @ApiProperty({ type: PageMetaDto })
  meta!: PageMetaDto
}
