/**
 * Deterministic stand-in for a Cosmos DB container.
 *
 * It implements the subset of `Container` the models use and, unlike a hand-written
 * mock, it enforces the two Cosmos behaviors the API depends on: queries only see
 * documents in the requested partition, and a replace with a stale `IfMatch` ETag
 * fails with 412. A query with the wrong partition key therefore returns nothing
 * instead of silently passing.
 */

type TDocument = Record<string, any> & { id: string };

type TQuerySpec = {
  query: string;
  parameters?: { name: string; value: unknown }[];
};

type TQueryOptions = {
  partitionKey?: string;
  maxItemCount?: number;
  continuationToken?: string;
};

type TAccessCondition = {
  accessCondition?: { type: string; condition: string };
};

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

const encode_token = (offset: number): string =>
  Buffer.from(JSON.stringify({ offset }), 'utf8').toString('base64');

const decode_token = (token?: string): number => {
  if (!token) return 0;

  const parsed = JSON.parse(Buffer.from(token, 'base64').toString('utf8')) as { offset?: number };
  return typeof parsed.offset === 'number' ? parsed.offset : 0;
};

const COMPARISONS: Record<string, (comparison: number) => boolean> = {
  '>': (comparison) => comparison > 0,
  '<': (comparison) => comparison < 0,
  '>=': (comparison) => comparison >= 0,
  '<=': (comparison) => comparison <= 0,
};

const compare = (left: unknown, right: unknown): number => {
  if (typeof left === 'number' && typeof right === 'number') {
    return left - right;
  }

  return String(left).localeCompare(String(right));
};

const parse_operand = (raw: string): { parameter?: string; literal?: unknown } => {
  if (raw.startsWith('@')) {
    return { parameter: raw.slice(1) };
  }

  if (raw === 'true' || raw === 'false') {
    return { literal: raw === 'true' };
  }

  if (/^-?\d+(\.\d+)?$/.test(raw)) {
    return { literal: Number(raw) };
  }

  const quoted = /^'(.*)'$|^"(.*)"$/.exec(raw);

  if (quoted) {
    return { literal: quoted[1] ?? quoted[2] };
  }

  throw new Error(`Unsupported Cosmos query operand: ${raw}`);
};

const parse_condition = (condition: string) => {
  const match = /^c\.(\w+)\s*(>=|<=|=|>|<)\s*(.+)$/.exec(condition.trim());

  if (!match) {
    throw new Error(`Unsupported Cosmos query condition: ${condition}`);
  }

  return { field: match[1], operator: match[2], operand: parse_operand(match[3]) };
};

class InMemoryQueryIterator<T> {
  constructor(
    private readonly documents: T[],
    private readonly options: TQueryOptions = {}
  ) {}

  async fetchAll() {
    return { resources: clone(this.documents), continuationToken: undefined };
  }

  async fetchNext() {
    const offset = decode_token(this.options.continuationToken);
    const limit = this.options.maxItemCount ?? this.documents.length;
    const page = this.documents.slice(offset, offset + limit);
    const next = offset + page.length;

    return {
      resources: clone(page),
      continuationToken: next < this.documents.length ? encode_token(next) : undefined,
    };
  }
}

export class InMemoryContainer {
  private readonly partitions = new Map<string, Map<string, TDocument>>();
  private etag = 0;
  private id_counter = 0;

  /** Runs before a replace is checked, to simulate a competing writer. */
  beforeReplace?: () => void;

  /** When set, container reads fail as they would while Cosmos is unavailable. */
  private read_error?: Error;

  constructor(private readonly partitionKeyPath: string) {}

  private get partition_key_field(): string {
    return this.partitionKeyPath.replace(/^\//, '');
  }

  private partition(partitionKey: string): Map<string, TDocument> {
    let map = this.partitions.get(partitionKey);

    if (!map) {
      map = new Map();
      this.partitions.set(partitionKey, map);
    }

    return map;
  }

  private next_etag(): string {
    this.etag += 1;
    return `"etag-${this.etag}"`;
  }

  private write(partitionKey: string, document: TDocument): TDocument {
    const id = document.id ?? this.next_id();
    const stored = { ...clone(document), id, _etag: this.next_etag() };
    this.partition(partitionKey).set(id, stored);
    return clone(stored);
  }

  private next_id(): string {
    this.id_counter += 1;
    return `generated-${this.id_counter}`;
  }

  private matches(
    document: TDocument,
    condition: ReturnType<typeof parse_condition>,
    parameters: Record<string, unknown>
  ): boolean {
    const left = document[condition.field];
    const right =
      condition.operand.parameter === undefined
        ? condition.operand.literal
        : parameters[condition.operand.parameter];

    if (condition.operator === '=') {
      return left === right;
    }

    return COMPARISONS[condition.operator](compare(left, right));
  }

  private run_query<T>(spec: TQuerySpec, options: TQueryOptions): InMemoryQueryIterator<T> {
    const parameters = Object.fromEntries(
      (spec.parameters ?? []).map(({ name, value }) => [name.replace(/^@/, ''), value])
    );
    const where = /WHERE (.*?)(?: ORDER BY |$)/i.exec(spec.query)?.[1];
    const order = /ORDER BY c\.(\w+) (ASC|DESC)/i.exec(spec.query);
    const projection = /^SELECT (.+?) FROM/i.exec(spec.query)?.[1]?.trim();

    const source =
      options.partitionKey !== undefined
        ? [...(this.partitions.get(String(options.partitionKey))?.values() ?? [])]
        : [...this.partitions.values()].flatMap((documents) => [...documents.values()]);

    const conditions = where ? where.split(/\s+AND\s+/i).map(parse_condition) : [];
    const matched = source.filter((document) =>
      conditions.every((condition) => this.matches(document, condition, parameters))
    );

    if (order) {
      const field = order[1];
      const direction = order[2].toUpperCase() === 'DESC' ? -1 : 1;

      matched.sort((left, right) => {
        if (left[field] === right[field]) return 0;
        return (left[field] > right[field] ? 1 : -1) * direction;
      });
    }

    const documents =
      projection && projection !== '*' && projection !== 'c'
        ? matched.map((document) => {
            const field = projection.replace(/^c\./, '');
            return { [field]: document[field] };
          })
        : matched;

    return new InMemoryQueryIterator(documents as T[], options);
  }

  async read(_options?: unknown) {
    if (this.read_error) {
      throw this.read_error;
    }

    return { resource: { id: 'in-memory' } };
  }

  /** Simulates Cosmos being unavailable for readiness checks. */
  setReadError(error?: Error): void {
    this.read_error = error;
  }

  readonly items = {
    create: async (document: TDocument) => {
      const partitionKey = String(document[this.partition_key_field]);

      if (this.partition(partitionKey).has(document.id)) {
        throw { code: 409, statusCode: 409, message: 'Conflict' };
      }

      return { resource: this.write(partitionKey, document) };
    },

    upsert: async (document: TDocument) => {
      const partitionKey = String(document[this.partition_key_field]);
      return { resource: this.write(partitionKey, document) };
    },

    query: <T>(spec: TQuerySpec, options: TQueryOptions = {}) => this.run_query<T>(spec, options),
  };

  item = (id: string, partitionKey: string) => ({
    read: async () => {
      const document = this.partitions.get(String(partitionKey))?.get(id);
      return { resource: document ? clone(document) : undefined };
    },

    replace: async (document: TDocument, options?: TAccessCondition) => {
      const partition = this.partitions.get(String(partitionKey));

      if (!partition?.has(id)) {
        throw { code: 404, statusCode: 404, message: 'NotFound' };
      }

      this.beforeReplace?.();

      const current = partition.get(id) as TDocument;
      const condition = options?.accessCondition;

      if (condition?.type === 'IfMatch' && condition.condition !== current._etag) {
        throw { code: 412, statusCode: 412, message: 'PreconditionFailed' };
      }

      return { resource: this.write(String(partitionKey), { ...document, id }) };
    },

    delete: async () => {
      const partition = this.partitions.get(String(partitionKey));

      if (!partition?.has(id)) {
        throw { code: 404, statusCode: 404, message: 'NotFound' };
      }

      partition.delete(id);
      return {};
    },
  });

  /** Rewrites a document with a fresh ETag, as a competing writer would. */
  touch(id: string, partitionKey: string): void {
    const document = this.partitions.get(partitionKey)?.get(id);

    if (document) {
      this.write(partitionKey, document);
    }
  }

  get(id: string, partitionKey: string): TDocument | undefined {
    const document = this.partitions.get(partitionKey)?.get(id);
    return document ? clone(document) : undefined;
  }

  count(partitionKey?: string): number {
    if (partitionKey === undefined) {
      return [...this.partitions.values()].reduce((total, documents) => total + documents.size, 0);
    }

    return this.partitions.get(partitionKey)?.size ?? 0;
  }

  reset(): void {
    this.partitions.clear();
    this.beforeReplace = undefined;
    this.read_error = undefined;
    this.etag = 0;
    this.id_counter = 0;
  }
}
