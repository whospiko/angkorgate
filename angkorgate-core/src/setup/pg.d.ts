declare module 'pg' {
    export interface ClientConfig {
        host?: string;
        port?: number;
        user?: string;
        password?: string;
        database?: string;
        ssl?: boolean | { rejectUnauthorized?: boolean };
        connectionTimeoutMillis?: number;
        query_timeout?: number;
        statement_timeout?: number;
    }

    export interface QueryResultRow {
        [column: string]: unknown;
    }

    export interface QueryResult<R extends QueryResultRow = QueryResultRow> {
        rows: R[];
        rowCount: number | null;
    }

    export class Client {
        constructor(config?: ClientConfig);
        connect(): Promise<void>;
        query<R extends QueryResultRow = QueryResultRow>(text: string): Promise<QueryResult<R>>;
        end(): Promise<void>;
    }
}
