import { HttpService } from '@nestjs/axios'
import { Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { AxiosError, AxiosResponse } from 'axios'
import { Observable, of, throwError } from 'rxjs'
import { HttpStarWarsClient } from './http-star-wars.client'

const BASE_URL = 'https://swapi.test/api'

const film = (n: number) => ({
  title: `Film ${n}`,
  episode_id: n,
  opening_crawl: `Crawl ${n}`,
  director: 'George Lucas',
  producer: 'Gary Kurtz',
  release_date: '1977-05-25',
  url: `${BASE_URL}/films/${n}/`,
})

const page = (results: unknown[], next: string | null = null) => ({
  count: results.length,
  next,
  previous: null,
  results,
})

const ok = (data: unknown) => of({ data } as AxiosResponse)

function axiosError(code?: string, status?: number, message = 'failed') {
  return new AxiosError(
    message,
    code,
    undefined,
    undefined,
    status === undefined
      ? undefined
      : ({ status, data: {}, headers: {} } as AxiosResponse),
  )
}

function setup(...responses: Observable<AxiosResponse>[]) {
  const get = jest.fn()
  responses.forEach((response) => get.mockReturnValueOnce(response))
  const config = {
    getOrThrow: (key: string) =>
      ({ SWAPI_BASE_URL: BASE_URL, SWAPI_TIMEOUT_MS: 1500 })[key],
  } as unknown as ConfigService

  return {
    get,
    client: new HttpStarWarsClient({ get } as unknown as HttpService, config),
  }
}

describe('HttpStarWarsClient', () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation()
  })

  afterEach(() => jest.restoreAllMocks())

  it('maps every film and uses its url as external id', async () => {
    const { client } = setup(ok(page([film(4), film(5)])))

    await expect(client.fetchFilms()).resolves.toEqual([
      {
        externalId: `${BASE_URL}/films/4/`,
        title: 'Film 4',
        episodeId: 4,
        openingCrawl: 'Crawl 4',
        director: 'George Lucas',
        producer: 'Gary Kurtz',
        releaseDate: new Date('1977-05-25'),
      },
      expect.objectContaining({ externalId: `${BASE_URL}/films/5/` }),
    ])
  })

  it('calls the API with a timeout, no redirects and a response size limit', async () => {
    const { client, get } = setup(ok(page([film(4)])))

    await client.fetchFilms()

    expect(get).toHaveBeenCalledWith(
      `${BASE_URL}/films/`,
      expect.objectContaining({
        timeout: 1500,
        maxRedirects: 0,
        maxContentLength: 1_000_000,
        maxBodyLength: 1_000_000,
      }),
    )
  })

  it('follows pagination on the same origin', async () => {
    const { client, get } = setup(
      ok(page([film(1)], `${BASE_URL}/films/?page=2`)),
      ok(page([film(2)])),
    )

    const films = await client.fetchFilms()

    expect(films.map((f) => f.episodeId)).toEqual([1, 2])
    expect(get.mock.calls[1][0]).toBe(`${BASE_URL}/films/?page=2`)
  })

  it('refuses a next page on another origin', async () => {
    const { client } = setup(
      ok(page([film(1)], 'https://evil.test/films/?page=2')),
    )

    await expect(client.fetchFilms()).rejects.toMatchObject({
      code: 'EXTERNAL_BAD_RESPONSE',
    })
  })

  it('stops after the maximum number of pages', async () => {
    const endless = Array.from({ length: 11 }, () =>
      ok(page([film(1)], `${BASE_URL}/films/?page=2`)),
    )
    const { client } = setup(...endless)

    await expect(client.fetchFilms()).rejects.toMatchObject({
      code: 'EXTERNAL_BAD_RESPONSE',
    })
  })

  it.each([
    ['a body that is not an object', 'oops'],
    ['a body without results', { count: 0 }],
    ['a film without title', page([{ ...film(4), title: undefined }])],
    [
      'a film with a non integer episode',
      page([{ ...film(4), episode_id: 'IV' }]),
    ],
    [
      'a film with an invalid date',
      page([{ ...film(4), release_date: 'nope' }]),
    ],
    ['a film that is not an object', page([42])],
    ['a next link that is not a string', { ...page([film(4)]), next: 7 }],
  ])('rejects %s with EXTERNAL_BAD_RESPONSE', async (_label, body) => {
    const { client } = setup(ok(body))

    await expect(client.fetchFilms()).rejects.toMatchObject({
      code: 'EXTERNAL_BAD_RESPONSE',
    })
  })

  it.each([
    ['a timeout', axiosError('ECONNABORTED'), 'EXTERNAL_TIMEOUT'],
    ['an ETIMEDOUT', axiosError('ETIMEDOUT'), 'EXTERNAL_TIMEOUT'],
    [
      'a refused connection',
      axiosError('ECONNREFUSED'),
      'EXTERNAL_UNAVAILABLE',
    ],
    ['a 500', axiosError('ERR_BAD_RESPONSE', 500), 'EXTERNAL_UNAVAILABLE'],
    ['a 503', axiosError('ERR_BAD_RESPONSE', 503), 'EXTERNAL_UNAVAILABLE'],
    ['a 429', axiosError('ERR_BAD_REQUEST', 429), 'EXTERNAL_UNAVAILABLE'],
    [
      'a redirect',
      axiosError('ERR_BAD_RESPONSE', 301),
      'EXTERNAL_BAD_RESPONSE',
    ],
    ['a 404', axiosError('ERR_BAD_REQUEST', 404), 'EXTERNAL_BAD_RESPONSE'],
    [
      'an oversized response',
      axiosError(
        'ERR_BAD_RESPONSE',
        undefined,
        'maxContentLength size exceeded',
      ),
      'EXTERNAL_BAD_RESPONSE',
    ],
  ])('translates %s to %s', async (_label, error, code) => {
    const { client } = setup(throwError(() => error))

    await expect(client.fetchFilms()).rejects.toMatchObject({ code })
  })

  it('treats an unknown failure as EXTERNAL_UNAVAILABLE without leaking it', async () => {
    const { client } = setup(
      throwError(() => new Error('secret internal detail')),
    )

    const error = await client.fetchFilms().catch((e: Error) => e)

    expect(error).toMatchObject({ code: 'EXTERNAL_UNAVAILABLE' })
    expect((error as Error).message).not.toContain('secret')
  })
})
