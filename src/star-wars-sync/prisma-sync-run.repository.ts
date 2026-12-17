import { Injectable } from '@nestjs/common'
import { SyncStatus, SyncTrigger } from '@prisma/client'
import { UpsertResult } from '../movies/domain/movie'
import { PrismaService } from '../prisma/prisma.service'
import { SyncRun, SyncRunRepository } from './sync-run.repository'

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

  async list({
    page,
    limit,
  }: {
    page: number
    limit: number
  }): Promise<{ items: SyncRun[]; total: number }> {
    const [total, items] = await this.prisma.$transaction([
      this.prisma.syncRun.count(),
      this.prisma.syncRun.findMany({
        orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ])

    return { items, total }
  }

  async fail(id: string, errorCode: string): Promise<void> {
    await this.prisma.syncRun.update({
      where: { id },
      data: { status: SyncStatus.FAILED, errorCode, finishedAt: new Date() },
    })
  }
}
