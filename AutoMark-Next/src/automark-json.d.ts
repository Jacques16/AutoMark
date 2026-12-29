type JsonValue =
  null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };
interface JsonSpec {
  version: 1;
  data: Record<string, JsonValue>;
  frames: Record<string, JsonValue>;
}
interface JsonIssue {
  path: string;
  code: string;
  hint: string;
}
interface JsonOptions {
  el: string | HTMLElement;
  level?: 1 | 2 | 3;
  dataMerge?: "keep" | "reset";
  capabilities?: Record<
    string,
    {
      params?: Record<string, string>;
      run(
        args: Record<string, JsonValue>,
      ): JsonValue | void | Promise<JsonValue | void>;
    }
  >;
  classes?: string[];
  urls?: { origins?: string[]; images?: boolean };
  limits?: Partial<
    Record<
      "nodes" | "depth" | "bytes" | "rows" | "expression" | "operations",
      number
    >
  >;
  onInvalid?(errors: JsonIssue[]): void;
}
interface JsonView {
  errors: JsonIssue[];
  update(
    spec: JsonSpec | string,
    config?: Pick<JsonOptions, "dataMerge">,
  ): JsonView;
  getData(): JsonSpec["data"] | undefined;
  destroy(): void;
}
declare namespace AutoMark {
  function json(spec: JsonSpec | string, options: JsonOptions): JsonView;
  function schema(options?: Partial<JsonOptions>): object;
  function promptGuide(options?: Partial<JsonOptions>): string;
}
