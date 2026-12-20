/**
 * A tiny stand-in for PostgREST (the REST API in front of Supabase's database), just enough for
 * the queries the app sends: filters, ordering, paging, single rows, insert, update and delete on
 * in-memory tables. Embedded relations (`driver:family_members (...)`) are not resolved: fixture
 * rows already carry them in the shape the app reads.
 */

/** Filter operators PostgREST takes in the query string, e.g. `expense_date=gte.2026-01-01`. */
const OPERATORS = {
  eq: (value, arg) => String(value) === arg,
  neq: (value, arg) => String(value) !== arg,
  gt: (value, arg) => compare(value, arg) > 0,
  gte: (value, arg) => compare(value, arg) >= 0,
  lt: (value, arg) => compare(value, arg) < 0,
  lte: (value, arg) => compare(value, arg) <= 0,
  is: (value, arg) => (arg === 'null' ? value == null : String(value) === arg),
  in: (value, arg) => parseList(arg).includes(String(value)),
};

/** Query parameters that are not column filters. */
const RESERVED = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns']);

/**
 * Compares a stored value with a filter argument: numbers as numbers, anything else (dates,
 * timestamps, ids) as text, which orders ISO dates correctly.
 * @param {unknown} value - stored value
 * @param {string} arg - filter argument from the URL
 * @returns {number} negative, zero or positive
 */
function compare(value, arg) {
  if (value == null) return Number.NaN;
  if (typeof value === 'number') return value - Number(arg);
  return String(value).localeCompare(arg);
}

/** `(a,b,"c d")` -> `['a', 'b', 'c d']` */
function parseList(arg) {
  return arg
    .replace(/^\(|\)$/g, '')
    .split(',')
    .map((item) => item.replace(/^"|"$/g, ''));
}

/**
 * One filter from the query string as a predicate on a row.
 * @param {string} column - column name
 * @param {string} expression - e.g. `eq.abc`, `not.is.null`
 * @returns {(row: object) => boolean} the filter
 */
function toPredicate(column, expression) {
  const negated = expression.startsWith('not.');
  const rest = negated ? expression.slice('not.'.length) : expression;
  const dot = rest.indexOf('.');
  const operator = OPERATORS[rest.slice(0, dot)];
  if (!operator) throw new Error(`Unsupported filter: ${column}=${expression}`);
  const arg = rest.slice(dot + 1);
  return (row) => operator(row[column], arg) !== negated;
}

/**
 * Sorts rows by PostgREST's `order` parameter, e.g. `expense_date.desc,id.desc`.
 * @param {object[]} rows - rows to sort (a copy is returned)
 * @param {string | null} order - the parameter
 * @returns {object[]} sorted rows
 */
function sortRows(rows, order) {
  if (!order) return rows;
  const keys = order.split(',').map((part) => {
    const [column, direction] = part.split('.');
    return { column, sign: direction === 'desc' ? -1 : 1 };
  });
  return [...rows].sort((a, b) => {
    for (const { column, sign } of keys) {
      const left = a[column];
      const right = b[column];
      if (left === right) continue;
      if (left == null) return 1;
      if (right == null) return -1;
      return (left < right ? -1 : 1) * sign;
    }
    return 0;
  });
}

/**
 * Answers one PostgREST table request from the in-memory tables.
 * @param {object} request
 * @param {string} request.method - HTTP method
 * @param {string} request.table - table name from the path
 * @param {URLSearchParams} request.params - query string
 * @param {Record<string, string>} request.headers - request headers (lower-case names)
 * @param {unknown} request.body - parsed JSON body, for insert and update
 * @param {Record<string, object[]>} tables - the fake database, changed in place by writes
 * @param {() => string} newId - makes an id for an inserted row
 * @returns {{ status: number, body: unknown }} the response
 */
export function answerTable({ method, table, params, headers, body }, tables, newId) {
  const rows = tables[table];
  if (!rows) return { status: 404, body: { code: '42P01', message: `fake: no table ${table}` } };

  const predicates = [...params.entries()]
    .filter(([key]) => !RESERVED.has(key))
    .map(([key, value]) => toPredicate(key, value));
  const matches = (row) => predicates.every((predicate) => predicate(row));
  const wantsObject = (headers.accept ?? '').includes('vnd.pgrst.object');
  const shape = (result) => {
    if (!wantsObject) return { status: 200, body: result };
    if (result.length !== 1) return { status: 406, body: { code: 'PGRST116', message: 'fake' } };
    return { status: 200, body: result[0] };
  };

  if (method === 'GET' || method === 'HEAD') {
    const offset = Number(params.get('offset') ?? 0);
    const limit = params.has('limit') ? Number(params.get('limit')) : Infinity;
    const found = sortRows(rows.filter(matches), params.get('order'));
    return shape(found.slice(offset, offset + limit));
  }
  if (method === 'POST') {
    const inserted = (Array.isArray(body) ? body : [body]).map((values) => ({
      id: newId(),
      ...values,
    }));
    rows.push(...inserted);
    return shape(inserted);
  }
  if (method === 'PATCH') {
    const changed = rows.filter(matches);
    changed.forEach((row) => Object.assign(row, body));
    return shape(changed);
  }
  if (method === 'DELETE') {
    const removed = rows.filter(matches);
    tables[table] = rows.filter((row) => !removed.includes(row));
    return shape(removed);
  }
  return { status: 405, body: { message: `fake: ${method} not supported` } };
}
