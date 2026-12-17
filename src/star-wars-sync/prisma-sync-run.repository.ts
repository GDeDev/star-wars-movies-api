import { Injectable } from '@nestjs/common'
import { SyncStatus, SyncTrigger } from '@prisma/client'
import { UpsertResult } from '../movies/domain/movie'
import { PrismaService } from '../prisma/prisma.service'
import { SyncRunRepository } from './sync-run.repository'

@Injectable()
export class PrismaSyncRunRepository extends SyncRunRepository {
  constructor(private readonly prisma: PrismaService) {
    super()
  }

  start(trigger: SyncTrigger): Promise<{ id: string }> {
    return this.prisma.syncRun.create({
      data: { trigger, status: SyncStatus.RUNNING },
      select: { id: true },
    })
  }

  async complete(
    id: string,
    { created, updated }: UpsertResult,
  ): Promise<void> {
    await this.prisma.syncRun.update({
      where: { id },
      data: {
        status: SyncStatus.COMPLETED,
        created,
        updated,
        finishedAt: new Date(),
      },
    })
  }

  async fail(id: string, errorCode: string): Promise<void> {
    await this.prisma.syncRun.update({
      where: { id },
      data: { status: SyncStatus.FAILED, errorCode, finishedAt: new Date() },
    })
  }
}
