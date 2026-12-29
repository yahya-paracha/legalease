import type { Pool } from "pg";
import { resolveRelation } from "@/lib/db/relations";

export interface DbError {
  message: string;
  code?: string;
  details?: string;
  hint?: string;
}

export interface DbResponse<T = any> {
  data: T;
  error: DbError | null;
  count?: number | null;
}

interface ParsedRelation {
  alias: string;
  targetTable: string;
  fkHint?: string;
  inner: boolean;
  columns: string[];
}

interface FilterSpec {
  column: string;
  op:
    | "eq"
    | "neq"
    | "gt"
    | "gte"
    | "lt"
    | "lte"
    | "like"
    | "ilike"
    | "is"
    | "in"
    | "contains"
    | "overlaps"
    | "not"
    | "or";
  value: unknown;
  subOp?: string;
}

interface OrderSpec {
  column: string;
  ascending: boolean;
  nullsFirst?: boolean;
}

const IDENT_RE = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

function assertIdent(name: string, kind = "identifier"): string {
  const clean = name.trim();
  if (!IDENT_RE.test(clean)) {
    throw new Error(`Invalid SQL ${kind}: "${name}"`);
  }
  return `"${clean}"`;
}

function splitTopLevelCommas(input: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    if (ch === "," && depth === 0) {
      if (current.trim()) parts.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function parseSelectSpec(selectStr: string): {
  baseColumns: string[];
  relations: ParsedRelation[];
} {
  const baseColumns: string[] = [];
  const relations: ParsedRelation[] = [];

  for (const rawToken of splitTopLevelCommas(selectStr)) {
    const token = rawToken.trim();
    if (!token) continue;

    const parenIdx = token.indexOf("(");
    if (parenIdx !== -1 && token.endsWith(")")) {
      const header = token.slice(0, parenIdx).trim();
      const innerColsStr = token.slice(parenIdx + 1, -1).trim();
      const cols = splitTopLevelCommas(innerColsStr).map((c) => c.trim());

      // Header forms:
      // 1. "profiles"
      // 2. "profiles!inner"
      // 3. "citizen:profiles!appointments_citizen_id_fkey"
      // 4. "citizen:profiles!appointments_citizen_id_fkey!inner"
      let alias: string;
      let rest: string;
      const colonIdx = header.indexOf(":");
      if (colonIdx !== -1) {
        alias = header.slice(0, colonIdx).trim();
        rest = header.slice(colonIdx + 1).trim();
      } else {
        rest = header;
        alias = rest.split("!")[0].trim();
      }

      const bangParts = rest.split("!").map((p) => p.trim()).filter(Boolean);
      const targetTable = bangParts[0];
      let inner = false;
      let fkHint: string | undefined;

      for (let i = 1; i < bangParts.length; i++) {
        if (bangParts[i] === "inner") inner = true;
        else if (bangParts[i] !== "left") fkHint = bangParts[i];
      }

      relations.push({ alias, targetTable, fkHint, inner, columns: cols });
    } else {
      baseColumns.push(token);
    }
  }

  if (baseColumns.length === 0) {
    baseColumns.push("*");
  }

  return { baseColumns, relations };
}

function toDbError(err: unknown): DbError {
  if (err && typeof err === "object") {
    const e = err as Record<string, unknown>;
    return {
      message: typeof e.message === "string" ? e.message : "Database error",
      code: typeof e.code === "string" ? e.code : undefined,
      details: typeof e.detail === "string" ? e.detail : undefined,
      hint: typeof e.hint === "string" ? e.hint : undefined,
    };
  }
  return { message: String(err) };
}

export class PostgresTableQuery<T = any[]> implements PromiseLike<DbResponse<T>> {
  private op: "select" | "insert" | "update" | "upsert" | "delete" = "select";
  private selectStr = "*";
  private wantSelectAfterWrite = false;
  private countMode: "exact" | "planned" | "estimated" | null = null;
  private headOnly = false;
  private payload: Record<string, unknown> | Record<string, unknown>[] | null = null;
  private upsertConflict: string | null = null;
  private filters: FilterSpec[] = [];
  private orders: OrderSpec[] = [];
  private limitCount: number | null = null;
  private offsetCount: number | null = null;
  private resultMode: "many" | "single" | "maybeSingle" = "many";

  constructor(
    private readonly pool: Pool,
    private readonly table: string
  ) {
    assertIdent(table, "table");
  }

  select(
    columns = "*",
    options?: { count?: "exact" | "planned" | "estimated"; head?: boolean }
  ): this {
    if (this.op !== "select") {
      this.wantSelectAfterWrite = true;
    }
    this.selectStr = columns;
    if (options?.count) this.countMode = options.count;
    if (options?.head) this.headOnly = true;
    return this;
  }

  insert(values: Record<string, unknown> | Record<string, unknown>[]): this {
    this.op = "insert";
    this.payload = values;
    return this;
  }

  update(values: Record<string, unknown>): this {
    this.op = "update";
    this.payload = values;
    return this;
  }

  upsert(
    values: Record<string, unknown> | Record<string, unknown>[],
    options?: { onConflict?: string; ignoreDuplicates?: boolean }
  ): this {
    this.op = "upsert";
    this.payload = values;
    this.upsertConflict = options?.onConflict ?? "id";
    return this;
  }

  delete(): this {
    this.op = "delete";
    return this;
  }

  eq(column: string, value: unknown): this {
    this.filters.push({ column, op: "eq", value });
    return this;
  }

  neq(column: string, value: unknown): this {
    this.filters.push({ column, op: "neq", value });
    return this;
  }

  gt(column: string, value: unknown): this {
    this.filters.push({ column, op: "gt", value });
    return this;
  }

  gte(column: string, value: unknown): this {
    this.filters.push({ column, op: "gte", value });
    return this;
  }

  lt(column: string, value: unknown): this {
    this.filters.push({ column, op: "lt", value });
    return this;
  }

  lte(column: string, value: unknown): this {
    this.filters.push({ column, op: "lte", value });
    return this;
  }

  like(column: string, pattern: string): this {
    this.filters.push({ column, op: "like", value: pattern });
    return this;
  }

  ilike(column: string, pattern: string): this {
    this.filters.push({ column, op: "ilike", value: pattern });
    return this;
  }

  is(column: string, value: null | boolean): this {
    this.filters.push({ column, op: "is", value });
    return this;
  }

  in(column: string, values: unknown[]): this {
    this.filters.push({ column, op: "in", value: values });
    return this;
  }

  contains(column: string, value: unknown): this {
    this.filters.push({ column, op: "contains", value });
    return this;
  }

  overlaps(column: string, value: unknown[]): this {
    this.filters.push({ column, op: "overlaps", value });
    return this;
  }

  not(column: string, operator: string, value: unknown): this {
    this.filters.push({ column, op: "not", subOp: operator, value });
    return this;
  }

  or(expression: string): this {
    this.filters.push({ column: "", op: "or", value: expression });
    return this;
  }

  filter(column: string, operator: string, value: unknown): this {
    const op = operator.toLowerCase();
    if (op === "eq") return this.eq(column, value);
    if (op === "neq") return this.neq(column, value);
    if (op === "gt") return this.gt(column, value);
    if (op === "gte") return this.gte(column, value);
    if (op === "lt") return this.lt(column, value);
    if (op === "lte") return this.lte(column, value);
    if (op === "ilike") return this.ilike(column, String(value));
    if (op === "like") return this.like(column, String(value));
    if (op === "is") return this.is(column, value as null | boolean);
    if (op === "in" && Array.isArray(value)) return this.in(column, value);
    return this;
  }

  match(query: Record<string, unknown>): this {
    for (const [col, val] of Object.entries(query)) {
      this.eq(col, val);
    }
    return this;
  }

  order(
    column: string,
    options?: { ascending?: boolean; nullsFirst?: boolean }
  ): this {
    this.orders.push({
      column,
      ascending: options?.ascending ?? true,
      nullsFirst: options?.nullsFirst,
    });
    return this;
  }

  limit(count: number): this {
    this.limitCount = count;
    return this;
  }

  range(from: number, to: number): this {
    this.offsetCount = Math.max(0, from);
    this.limitCount = Math.max(0, to - from + 1);
    return this;
  }

  single(): PostgresTableQuery<any> {
    this.resultMode = "single";
    return this as unknown as PostgresTableQuery<any>;
  }

  maybeSingle(): PostgresTableQuery<any> {
    this.resultMode = "maybeSingle";
    return this as unknown as PostgresTableQuery<any>;
  }

  returns<U>(): PostgresTableQuery<U> {
    return this as unknown as PostgresTableQuery<U>;
  }

  then<TResult1 = DbResponse<T>, TResult2 = never>(
    onfulfilled?: ((value: DbResponse<T>) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }

  private resolveColumnRef(
    col: string,
    baseAlias: string,
    relAliases: Map<string, string>
  ): string {
    if (col.includes(".")) {
      const [prefix, field] = col.split(".", 2);
      const joinAlias = relAliases.get(prefix);
      if (joinAlias) {
        return `${joinAlias}.${assertIdent(field, "column")}`;
      }
      return `${baseAlias}.${assertIdent(field, "column")}`;
    }
    return `${baseAlias}.${assertIdent(col, "column")}`;
  }

  private buildWhere(
    params: unknown[],
    baseAlias: string,
    relAliases: Map<string, string>
  ): string {
    if (this.filters.length === 0) return "";
    const clauses: string[] = [];

    const pushParam = (val: unknown): string => {
      params.push(val);
      return `$${params.length}`;
    };

    const compileSingleFilter = (
      colRef: string,
      op: string,
      value: unknown
    ): string => {
      switch (op) {
        case "eq":
          if (value === null) return `${colRef} IS NULL`;
          return `${colRef} = ${pushParam(value)}`;
        case "neq":
          if (value === null) return `${colRef} IS NOT NULL`;
          return `${colRef} <> ${pushParam(value)}`;
        case "gt":
          return `${colRef} > ${pushParam(value)}`;
        case "gte":
          return `${colRef} >= ${pushParam(value)}`;
        case "lt":
          return `${colRef} < ${pushParam(value)}`;
        case "lte":
          return `${colRef} <= ${pushParam(value)}`;
        case "like":
          return `${colRef} LIKE ${pushParam(value)}`;
        case "ilike":
          return `${colRef} ILIKE ${pushParam(value)}`;
        case "is":
          if (value === null) return `${colRef} IS NULL`;
          if (value === true) return `${colRef} IS TRUE`;
          if (value === false) return `${colRef} IS FALSE`;
          return `${colRef} IS NULL`;
        case "in": {
          const arr = Array.isArray(value) ? value : [];
          if (arr.length === 0) return "FALSE";
          const placeholders = arr.map((v) => pushParam(v)).join(", ");
          return `${colRef} IN (${placeholders})`;
        }
        case "contains":
          return `${colRef} @> ${pushParam(value)}`;
        case "overlaps":
          return `${colRef} && ${pushParam(value)}`;
        default:
          return `${colRef} = ${pushParam(value)}`;
      }
    };

    const parseOrExpr = (expr: string): string => {
      const parts = splitTopLevelCommas(expr);
      const subClauses: string[] = [];
      for (const raw of parts) {
        const part = raw.trim();
        if (!part) continue;
        // Format: col.op.value (value may contain dots, e.g. emails or timestamps)
        const firstDot = part.indexOf(".");
        if (firstDot === -1) continue;
        const rest1 = part.slice(firstDot + 1);
        const secondDot = rest1.indexOf(".");
        if (secondDot === -1) continue;

        const col = part.slice(0, firstDot).trim();
        const op = rest1.slice(0, secondDot).trim().toLowerCase();
        let val: unknown = rest1.slice(secondDot + 1).trim();

        const colRef = this.resolveColumnRef(col, baseAlias, relAliases);
        if (op === "is" && val === "null") {
          subClauses.push(`${colRef} IS NULL`);
        } else if (op === "in" && typeof val === "string") {
          const inner = val.replace(/^\(/, "").replace(/\)$/, "");
          const items = inner.split(",").map((s) => s.trim().replace(/^"|"$/g, ""));
          subClauses.push(compileSingleFilter(colRef, "in", items));
        } else if (op === "cs" && typeof val === "string") {
          const inner = val.replace(/^\{/, "").replace(/\}$/, "");
          const items = inner ? inner.split(",").map((s) => s.trim()) : [];
          subClauses.push(`${colRef} @> ${pushParam(items)}`);
        } else {
          if (typeof val === "string" && val.startsWith('"') && val.endsWith('"')) {
            val = val.slice(1, -1);
          }
          subClauses.push(compileSingleFilter(colRef, op, val));
        }
      }
      return subClauses.length > 0 ? `(${subClauses.join(" OR ")})` : "TRUE";
    };

    for (const f of this.filters) {
      if (f.op === "or") {
        clauses.push(parseOrExpr(String(f.value ?? "")));
        continue;
      }

      const colRef = this.resolveColumnRef(f.column, baseAlias, relAliases);

      if (f.op === "not") {
        const subOp = (f.subOp ?? "eq").toLowerCase();
        if (subOp === "is" && f.value === null) {
          clauses.push(`${colRef} IS NOT NULL`);
        } else if (subOp === "in") {
          const raw = f.value;
          const arr = Array.isArray(raw)
            ? raw
            : typeof raw === "string"
              ? raw
                  .replace(/^\(/, "")
                  .replace(/\)$/, "")
                  .split(",")
                  .map((s) => s.trim().replace(/^"|"$/g, ""))
                  .filter(Boolean)
              : [];
          if (arr.length === 0) {
            clauses.push("TRUE");
          } else {
            const placeholders = arr.map((v) => pushParam(v)).join(", ");
            clauses.push(`${colRef} NOT IN (${placeholders})`);
          }
        } else {
          clauses.push(`NOT (${compileSingleFilter(colRef, subOp, f.value)})`);
        }
        continue;
      }

      clauses.push(compileSingleFilter(colRef, f.op, f.value));
    }

    return clauses.length > 0 ? ` WHERE ${clauses.join(" AND ")}` : "";
  }

  private async execute(): Promise<DbResponse<T>> {
    try {
      if (this.op === "select") return await this.executeSelect();
      if (this.op === "insert") return await this.executeInsert(false);
      if (this.op === "upsert") return await this.executeInsert(true);
      if (this.op === "update") return await this.executeUpdate();
      if (this.op === "delete") return await this.executeDelete();
      return { data: null as T, error: { message: "Unsupported query operation" } };
    } catch (err) {
      return { data: null as T, error: toDbError(err) };
    }
  }

  private formatResult(rows: any[], count?: number | null): DbResponse<T> {
    if (this.headOnly) {
      return { data: null as T, error: null, count: count ?? rows.length };
    }
    if (this.resultMode === "single") {
      if (rows.length === 0) {
        return {
          data: null as T,
          error: { message: "No rows returned", code: "PGRST116" },
          count,
        };
      }
      return { data: rows[0] as T, error: null, count };
    }
    if (this.resultMode === "maybeSingle") {
      return { data: (rows[0] ?? null) as T, error: null, count };
    }
    return { data: rows as T, error: null, count };
  }

  private async executeSelect(): Promise<DbResponse<T>> {
    const baseTableSql = `public.${assertIdent(this.table, "table")}`;
    const baseAlias = "_t";
    const { baseColumns, relations } = parseSelectSpec(this.selectStr);

    const selectExprs: string[] = [];
    for (const col of baseColumns) {
      if (col === "*") {
        selectExprs.push(`${baseAlias}.*`);
      } else {
        selectExprs.push(`${baseAlias}.${assertIdent(col, "column")}`);
      }
    }

    const joinClauses: string[] = [];
    const relAliases = new Map<string, string>();

    relations.forEach((rel, idx) => {
      const joinAlias = `_r${idx}`;
      const def = resolveRelation(this.table, rel.targetTable, rel.fkHint);
      const joinType = rel.inner ? "INNER JOIN" : "LEFT JOIN";
      const targetSql = `public.${assertIdent(def.targetTable, "table")}`;

      joinClauses.push(
        `${joinType} ${targetSql} ${joinAlias} ON ${baseAlias}.${assertIdent(def.localColumn, "column")} = ${joinAlias}.${assertIdent(def.foreignColumn, "column")}`
      );
      relAliases.set(rel.alias, joinAlias);
      relAliases.set(rel.targetTable, joinAlias);

      const aliasIdent = assertIdent(rel.alias, "alias");
      if (rel.columns.length === 1 && rel.columns[0] === "*") {
        selectExprs.push(
          `CASE WHEN ${joinAlias}.${assertIdent(def.foreignColumn, "column")} IS NULL THEN NULL ELSE to_jsonb(${joinAlias}.*) END AS ${aliasIdent}`
        );
      } else {
        const pairs = rel.columns
          .filter((c) => c !== "*")
          .map((c) => `'${c.replace(/'/g, "''")}', ${joinAlias}.${assertIdent(c, "column")}`)
          .join(", ");
        selectExprs.push(
          `CASE WHEN ${joinAlias}.${assertIdent(def.foreignColumn, "column")} IS NULL THEN NULL ELSE jsonb_build_object(${pairs}) END AS ${aliasIdent}`
        );
      }
    });

    const baseParams: unknown[] = [];
    const whereSql = this.buildWhere(baseParams, baseAlias, relAliases);
    const joinsSql = joinClauses.length > 0 ? ` ${joinClauses.join(" ")}` : "";

    if (this.headOnly) {
      const countSql = `SELECT COUNT(*)::int AS _cnt FROM ${baseTableSql} ${baseAlias}${joinsSql}${whereSql}`;
      const countRes = await this.pool.query(countSql, baseParams);
      const totalCount = Number(countRes.rows[0]?._cnt ?? 0);
      return { data: null as T, error: null, count: totalCount };
    }

    let orderSql = "";
    if (this.orders.length > 0) {
      const parts = this.orders.map((o) => {
        const colRef = this.resolveColumnRef(o.column, baseAlias, relAliases);
        const dir = o.ascending ? "ASC" : "DESC";
        const nulls =
          o.nullsFirst === true
            ? " NULLS FIRST"
            : o.nullsFirst === false
              ? " NULLS LAST"
              : "";
        return `${colRef} ${dir}${nulls}`;
      });
      orderSql = ` ORDER BY ${parts.join(", ")}`;
    }

    const selectParams = [...baseParams];
    let limitSql = "";
    if (this.limitCount !== null) {
      selectParams.push(this.limitCount);
      limitSql += ` LIMIT $${selectParams.length}`;
    }
    if (this.offsetCount !== null) {
      selectParams.push(this.offsetCount);
      limitSql += ` OFFSET $${selectParams.length}`;
    }

    const sql = `SELECT ${selectExprs.join(", ")} FROM ${baseTableSql} ${baseAlias}${joinsSql}${whereSql}${orderSql}${limitSql}`;

    if (this.countMode) {
      const countSql = `SELECT COUNT(*)::int AS _cnt FROM ${baseTableSql} ${baseAlias}${joinsSql}${whereSql}`;
      const [countRes, res] = await Promise.all([
        this.pool.query(countSql, baseParams),
        this.pool.query(sql, selectParams),
      ]);
      const totalCount = Number(countRes.rows[0]?._cnt ?? 0);
      return this.formatResult(res.rows, totalCount);
    }

    const res = await this.pool.query(sql, selectParams);
    return this.formatResult(res.rows, null);
  }

  private async executeInsert(isUpsert: boolean): Promise<DbResponse<T>> {
    const rows = Array.isArray(this.payload)
      ? this.payload
      : this.payload
        ? [this.payload]
        : [];
    if (rows.length === 0) {
      return { data: (this.resultMode === "many" ? [] : null) as T, error: null };
    }

    // Union of all keys across inserted rows
    const colSet = new Set<string>();
    for (const r of rows) {
      for (const k of Object.keys(r)) {
        if (r[k] !== undefined) colSet.add(k);
      }
    }
    const cols = [...colSet];
    const colIdents = cols.map((c) => assertIdent(c, "column"));

    const params: unknown[] = [];
    const valueTuples: string[] = [];

    for (const r of rows) {
      const tuple: string[] = [];
      for (const c of cols) {
        const val = r[c];
        if (val === undefined) {
          tuple.push("DEFAULT");
        } else {
          const boundVal =
            Array.isArray(val) &&
            val.some((item) => item !== null && typeof item === "object")
              ? JSON.stringify(val)
              : val;
          params.push(boundVal);
          tuple.push(`$${params.length}`);
        }
      }
      valueTuples.push(`(${tuple.join(", ")})`);
    }

    const tableSql = `public.${assertIdent(this.table, "table")}`;
    let conflictSql = "";
    if (isUpsert) {
      const conflictCols = (this.upsertConflict ?? "id")
        .split(",")
        .map((c) => assertIdent(c.trim(), "column"))
        .join(", ");
      const conflictSet = new Set(
        (this.upsertConflict ?? "id").split(",").map((c) => c.trim())
      );
      const updateCols = cols.filter((c) => !conflictSet.has(c));
      if (updateCols.length > 0) {
        const assignments = updateCols
          .map((c) => `${assertIdent(c, "column")} = EXCLUDED.${assertIdent(c, "column")}`)
          .join(", ");
        conflictSql = ` ON CONFLICT (${conflictCols}) DO UPDATE SET ${assignments}`;
      } else {
        conflictSql = ` ON CONFLICT (${conflictCols}) DO NOTHING`;
      }
    }

    const returningSql = this.wantSelectAfterWrite ? " RETURNING *" : "";
    const sql = `INSERT INTO ${tableSql} (${colIdents.join(", ")}) VALUES ${valueTuples.join(", ")}${conflictSql}${returningSql}`;
    const res = await this.pool.query(sql, params);

    if (!this.wantSelectAfterWrite) {
      return { data: null as T, error: null };
    }

    // If caller requested embedded relations in .select(...) after insert, hydrate via select
    const { relations } = parseSelectSpec(this.selectStr);
    if (relations.length > 0 && res.rows.length > 0 && res.rows[0].id) {
      const ids = res.rows.map((r) => r.id);
      const hydrated = await new PostgresTableQuery<T>(this.pool, this.table)
        .select(this.selectStr)
        .in("id", ids);
      if (hydrated.error) return hydrated;
      const hydratedRows = Array.isArray(hydrated.data) ? hydrated.data : [];
      return this.formatResult(hydratedRows);
    }

    return this.formatResult(res.rows);
  }

  private async executeUpdate(): Promise<DbResponse<T>> {
    const obj = (this.payload ?? {}) as Record<string, unknown>;
    const entries = Object.entries(obj).filter(([, v]) => v !== undefined);
    if (entries.length === 0) {
      return { data: null as T, error: null };
    }

    const params: unknown[] = [];
    const setParts = entries.map(([k, v]) => {
      const boundVal =
        Array.isArray(v) &&
        v.some((item) => item !== null && typeof item === "object")
          ? JSON.stringify(v)
          : v;
      params.push(boundVal);
      return `${assertIdent(k, "column")} = $${params.length}`;
    });

    const tableSql = `public.${assertIdent(this.table, "table")}`;
    const whereSql = this.buildWhere(params, "_t", new Map());
    const returningSql = this.wantSelectAfterWrite ? " RETURNING *" : "";
    const sql = `UPDATE ${tableSql} _t SET ${setParts.join(", ")}${whereSql}${returningSql}`;
    const res = await this.pool.query(sql, params);

    if (!this.wantSelectAfterWrite) {
      return { data: null as T, error: null };
    }
    return this.formatResult(res.rows);
  }

  private async executeDelete(): Promise<DbResponse<T>> {
    const params: unknown[] = [];
    const tableSql = `public.${assertIdent(this.table, "table")}`;
    const whereSql = this.buildWhere(params, "_t", new Map());
    const returningSql = this.wantSelectAfterWrite ? " RETURNING *" : "";
    const sql = `DELETE FROM ${tableSql} _t${whereSql}${returningSql}`;
    const res = await this.pool.query(sql, params);

    if (!this.wantSelectAfterWrite) {
      return { data: null as T, error: null };
    }
    return this.formatResult(res.rows);
  }
}
