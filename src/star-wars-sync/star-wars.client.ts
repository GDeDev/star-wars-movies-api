import { ExternalMovie } from '../movies/domain/movie'

export abstract class StarWarsClient {
  /** Fetches every film from the Star Wars API, already mapped to movies. */
  abstract fetchFilms(): Promise<ExternalMovie[]>
}
