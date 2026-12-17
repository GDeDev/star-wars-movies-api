import { Injectable } from '@nestjs/common'
import { compare, hash } from 'bcryptjs'

const COST_FACTOR = 10

@Injectable()
export class PasswordHasher {
  hash(password: string): Promise<string> {
    return hash(password, COST_FACTOR)
  }

  compare(password: string, passwordHash: string): Promise<boolean> {
    return compare(password, passwordHash)
  }
}
