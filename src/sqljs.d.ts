declare module 'sql.js' {
  export default function initSqlJs(config?: { locateFile?: (file: string) => string }): Promise<{
    Database: new (data?: ArrayLike<number> | Buffer) => SqlJsDatabase;
  }>;

  export type SqlJsDatabase = {
    prepare(sql: string): SqlJsStatement;
    exec(sql: string): void;
    run(sql: string, params?: unknown[]): void;
    export(): Uint8Array;
  };

  export type SqlJsStatement = {
    bind(params: unknown[]): void;
    step(): boolean;
    getAsObject(): Record<string, unknown>;
    free(): void;
  };
}
