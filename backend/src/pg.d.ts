declare module "pg" {
  export type QueryResultRow = Record<string, unknown>;
  export interface QueryResult<Row extends QueryResultRow> {
    rows: Row[];
  }
  export interface PoolClient {
    query<Row extends QueryResultRow = QueryResultRow>(
      text: string,
      values?: readonly unknown[],
    ): Promise<QueryResult<Row>>;
    release(): void;
  }
  export class Pool {
    constructor(config: {
      connectionString: string | undefined;
      max?: number;
      idleTimeoutMillis?: number;
    });
    query<Row extends QueryResultRow = QueryResultRow>(
      text: string,
      values?: readonly unknown[],
    ): Promise<QueryResult<Row>>;
    connect(): Promise<PoolClient>;
    on(event: "error", listener: (error: Error) => void): this;
    end(): Promise<void>;
  }
}
