import { HttpService } from '@nestjs/axios'
import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import axios from 'axios'
import { firstValueFrom } from 'rxjs'
import { AppException } from '../errors/app.exception'
import { ExternalMovie } from '../movies/domain/movie'
import { StarWarsClient } from './star-wars.client'

const MAX_RESPONSE_BYTES = 1_000_000
const MAX_PAGES = 10
const TIMEOUT_CODES = new Set(['ECONNABORTED', 'ETIMEDOUT'])
const OVERSIZE_CODES = new Set(['ERR_FR_MAX_BODY_LENGTH_EXCEEDED'])

const badResponse = () => new AppException('EXTERNAL_BAD_RESPONSE')

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

function text(record: Record<string, unknown>, key: string): string {
  const value = record[key]
  if (typeof value !== 'string' || value.length === 0) throw badResponse()
  return value
}

function parseFilm(raw: unknown): ExternalMovie {
  if (!isRecord(raw)) throw badResponse()

  const episodeId = raw['episode_id']
  const releaseDate = new Date(text(raw, 'release_date'))
  if (!Number.isInteger(episodeId) || Number.isNaN(releaseDate.getTime())) {
    throw badResponse()
  }

  return {
    externalId: text(raw, 'url'),
    title: text(raw, 'title'),
    episodeId: episodeId as number,
    openingCrawl: text(raw, 'opening_crawl'),
    director: text(raw, 'director'),
    producer: text(raw, 'producer'),
    releaseDate,
  }
}

function parsePage(body: unknown): {
  films: ExternalMovie[]
  next: string | null
} {
  if (!isRecord(body) || !Array.isArray(body['results'])) throw badResponse()

  const next = body['next']
  if (next !== null && typeof next !== 'string') throw badResponse()

  return { films: body['results'].map(parseFilm), next }
}

@Injectable()
export class HttpStarWarsClient extends StarWarsClient {
  private readonly logger = new Logger(HttpStarWarsClient.name)
  private readonly baseUrl: URL
  private readonly timeoutMs: number

  constructor(
    private readonly http: HttpService,
    config: ConfigService,
  ) {
    super()
    this.baseUrl = new URL(config.getOrThrow<string>('SWAPI_BASE_URL'))
    this.timeoutMs = config.getOrThrow<number>('SWAPI_TIMEOUT_MS')
  }

  async fetchFilms(): Promise<ExternalMovie[]> {
    const films: ExternalMovie[] = []
    let url: string | null = `${this.baseUrl.href.replace(/\/$/, '')}/films/`

    for (let page = 1; url; page++) {
      if (page > MAX_PAGES) throw badResponse()

      const { films: pageFilms, next } = parsePage(await this.get(url))
      films.push(...pageFilms)
      url = next && this.sameOrigin(next) ? next : this.rejectForeign(next)
    }

    return films
  }

  private sameOrigin(url: string): boolean {
    try {
      return new URL(url).origin === this.baseUrl.origin
    } catch {
      return false
    }
  }

  private rejectForeign(next: string | null): null {
    if (next) throw badResponse()
    return null
  }

  private async get(url: string): Promise<unknown> {
    try {
      const response = await firstValueFrom(
        this.http.get<unknown>(url, {
          timeout: this.timeoutMs,
          maxRedirects: 0,
          maxContentLength: MAX_RESPONSE_BYTES,
          maxBodyLength: MAX_RESPONSE_BYTES,
          responseType: 'json',
        }),
      )
      return response.data
    } catch (error) {
      throw this.translate(error)
    }
  }

  private translate(error: unknown): AppException {
    if (error instanceof AppException) return error

    if (!axios.isAxiosError(error)) {
      this.logger.warn('Star Wars API request failed unexpectedly')
      return new AppException('EXTERNAL_UNAVAILABLE')
    }

    const status = error.response?.status
    const reason = status ?? error.code ?? 'unknown'
    this.logger.warn(`Star Wars API request failed: ${reason}`)

    if (error.code && TIMEOUT_CODES.has(error.code)) {
      return new AppException('EXTERNAL_TIMEOUT')
    }
    if (status !== undefined) {
      const unavailable = status >= 500 || status === 429
      return new AppException(
        unavailable ? 'EXTERNAL_UNAVAILABLE' : 'EXTERNAL_BAD_RESPONSE',
      )
    }
    if (
      error.code === 'ERR_BAD_RESPONSE' ||
      (error.code && OVERSIZE_CODES.has(error.code)) ||
      /maxContentLength/i.test(error.message)
    ) {
      return badResponse()
    }
    return new AppException('EXTERNAL_UNAVAILABLE')
  }
}
