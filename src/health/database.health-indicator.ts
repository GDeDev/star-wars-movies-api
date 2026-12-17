import { Injectable } from '@nestjs/common'
import { HealthIndicatorResult, HealthIndicatorService } from '@nestjs/terminus'
import { PrismaService } from '../prisma/prisma.service'

const DEFAULT_TIMEOUT_MS = 1000

@Injectable()
export class DatabaseHealthIndicator {
  constructor(
    private readonly indicators: HealthIndicatorService,
    private readonly prisma: PrismaService,
  ) {}

  async check(
    key: string,
    timeoutMs = DEFAULT_TIMEOUT_MS,
  ): Promise<HealthIndicatorResult> {
    const indicator = this.indicators.check(key)
    let timer: NodeJS.Timeout | undefined

    try {
      await Promise.race([
        this.prisma.$queryRaw`SELECT 1`,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('timeout')), timeoutMs)
        }),
      ])
      return indicator.up()
    } catch {
      return indicator.down()
    } finally {
      clearTimeout(timer)
    }
  }
}
