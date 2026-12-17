import { Injectable } from '@nestjs/common'

/** In-memory lock: it only protects a single running instance. */
@Injectable()
export class SyncLock {
  private running = false

  tryAcquire(): boolean {
    if (this.running) return false
    this.running = true
    return true
  }

  release(): void {
    this.running = false
  }
}
