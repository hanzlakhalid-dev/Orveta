export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

export interface ParseSuccess {
  success: true;
  value: JsonValue;
}

export interface ParseFailure {
  success: false;
  message: string;
  line: number | null;
  column: number | null;
}

export type ParseResult = ParseSuccess | ParseFailure;

function positionToLineColumn(input: string, position: number): { line: number; column: number } {
  const upToPosition = input.slice(0, position);
  const lines = upToPosition.split("\n");
  return { line: lines.length, column: lines[lines.length - 1].length + 1 };
}

export function parseJson(input: string): ParseResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return { success: false, message: "Enter some JSON to validate.", line: null, column: null };
  }

  try {
    const value = JSON.parse(trimmed) as JsonValue;
    return { success: true, value };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid JSON.";
    const positionMatch = message.match(/position (\d+)/);
    if (positionMatch) {
      const position = Number(positionMatch[1]);
      const { line, column } = positionToLineColumn(trimmed, position);
      return { success: false, message, line, column };
    }
    return { success: false, message, line: null, column: null };
  }
}

export function formatJson(value: JsonValue, indent = 2): string {
  return JSON.stringify(value, null, indent);
}

export function minifyJson(value: JsonValue): string {
  return JSON.stringify(value);
}

/** Counts every key in every object. Uses a loop instead of recursion so very deep or very large data can't crash the page. */
export function countKeys(value: JsonValue): number {
  let total = 0;
  const stack: JsonValue[] = [value];
  while (stack.length > 0) {
    const current = stack.pop() as JsonValue;
    if (current === null || typeof current !== "object") continue;
    if (Array.isArray(current)) {
      for (const item of current) stack.push(item);
    } else {
      const keys = Object.keys(current);
      total += keys.length;
      for (const key of keys) stack.push((current as Record<string, JsonValue>)[key]);
    }
  }
  return total;
}

/** How many levels of arrays and objects are nested. Uses a loop, so very deep or very large data can't crash the page. */
export function maxDepth(value: JsonValue): number {
  let deepest = 0;
  const stack: Array<{ node: JsonValue; depth: number }> = [{ node: value, depth: 0 }];
  while (stack.length > 0) {
    const { node, depth } = stack.pop() as { node: JsonValue; depth: number };
    if (node === null || typeof node !== "object") continue;
    const level = depth + 1;
    if (level > deepest) deepest = level;
    const children = Array.isArray(node) ? node : Object.values(node);
    for (const child of children) stack.push({ node: child as JsonValue, depth: level });
  }
  return deepest;
}

export const sampleJson = `{
  "id": "usr_8842",
  "name": "Jordan Lee",
  "active": true,
  "roles": ["admin", "editor"],
  "address": {
    "city": "Austin",
    "zip": "78701"
  },
  "lastLogin": null
}`;
