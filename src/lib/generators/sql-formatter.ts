const KEYWORDS = new Set([
  "WITH", "RECURSIVE",
  "SELECT", "FROM", "WHERE", "AND", "OR", "NOT", "IN", "IS", "NULL", "AS", "ON",
  "JOIN", "INNER", "LEFT", "RIGHT", "FULL", "OUTER", "CROSS",
  "GROUP", "BY", "ORDER", "HAVING", "LIMIT", "OFFSET",
  "INSERT", "INTO", "VALUES", "UPDATE", "SET", "DELETE", "UNION", "ALL", "DISTINCT",
  "ASC", "DESC", "BETWEEN", "LIKE", "EXISTS", "CASE", "WHEN", "THEN", "ELSE", "END",
  "COUNT", "SUM", "AVG", "MIN", "MAX",
  "CREATE", "TABLE", "PRIMARY", "KEY", "FOREIGN", "REFERENCES", "DEFAULT", "UNIQUE",
  "INDEX", "ALTER", "DROP", "ADD", "COLUMN",
]);

/** Multi-word clause starters, longest first so e.g. "LEFT OUTER JOIN" matches before "LEFT JOIN". */
const CLAUSE_STARTERS: string[][] = [
  ["WITH"], // only treated as a clause start at the beginning of a statement (see buildLines)
  ["LEFT", "OUTER", "JOIN"], ["RIGHT", "OUTER", "JOIN"], ["FULL", "OUTER", "JOIN"],
  ["LEFT", "JOIN"], ["RIGHT", "JOIN"], ["INNER", "JOIN"], ["FULL", "JOIN"], ["CROSS", "JOIN"],
  ["GROUP", "BY"], ["ORDER", "BY"], ["INSERT", "INTO"], ["DELETE", "FROM"], ["UNION", "ALL"],
  ["SELECT"], ["FROM"], ["WHERE"], ["JOIN"], ["HAVING"], ["LIMIT"], ["OFFSET"],
  ["SET"], ["VALUES"], ["UPDATE"], ["UNION"],
];

interface Token {
  text: string;
  isString: boolean;
  /** A quote that is never closed. The rest of its line is kept as typed, so no character is lost. */
  isUnterminated: boolean;
  // Line comments (starting with two dashes) and block comments. Treated like quoted text: never reformatted or capitalised.
  isComment: boolean;
  precededBySpace: boolean;
}

/**
 * Builds the pattern that splits SQL into pieces. Quoted text, comments and $$ blocks are kept whole.
 * Some databases (MySQL) allow a backslash to escape a quote inside text ('it\\'s'); in standard SQL a
 * backslash is an ordinary character ('C:\\'), so the pattern is built both ways.
 */
function buildTokenRegex(backslashEscapes: boolean): RegExp {
  const single = backslashEscapes ? String.raw`'(?:[^'\\]|\\[\s\S]|'')*'` : String.raw`'(?:[^']|'')*'`;
  const double = backslashEscapes ? String.raw`"(?:[^"\\]|\\[\s\S])*"` : String.raw`"(?:[^"]|"")*"`;
  const backtick = String.raw`\`[^\`]*\``;
  const dollar = String.raw`\$([A-Za-z_]\w*)?\$[\s\S]*?\$\1\$`;
  const parts = [
    String.raw`--[^\n]*`,
    String.raw`\/\*[\s\S]*?\*\/`,
    dollar,
    single,
    double,
    backtick,
    String.raw`('[^\n]*|"[^\n]*|\`[^\n]*)`, // a quote that is never closed: keep the rest of the line
    String.raw`[(),;]`,
    String.raw`[^\s(),;'"\`]+`,
  ];
  return new RegExp(parts.join("|"), "g");
}

function tokenizeWith(sql: string, backslashEscapes: boolean): Token[] {
  const tokens: Token[] = [];
  const re = buildTokenRegex(backslashEscapes);
  let m: RegExpExecArray | null;
  while ((m = re.exec(sql)) !== null) {
    const text = m[0];
    const isComment = text.startsWith("--") || text.startsWith("/*");
    const isUnterminated = m[2] !== undefined;
    const isString = isComment || isUnterminated || /^(['"`]|\$[A-Za-z_]*\$)/.test(text);
    const precededBySpace = m.index === 0 || /\s/.test(sql[m.index - 1]);
    tokens.push({ text, isString, isUnterminated, isComment, precededBySpace });
  }
  return tokens;
}

function tokenize(sql: string): Token[] {
  const withBackslash = tokenizeWith(sql, true);
  if (!withBackslash.some((t) => t.isUnterminated)) return withBackslash;
  // Reading a backslash as an escape left a quote open: try the standard-SQL reading instead.
  const standard = tokenizeWith(sql, false);
  return standard.filter((t) => t.isUnterminated).length < withBackslash.filter((t) => t.isUnterminated).length
    ? standard
    : withBackslash;
}

function buildLines(raw: string, compact = false): string[] {
  const input = raw.trim();
  if (!input) return [];

  const tokens = tokenize(input);
  const lines: string[] = [];
  let current = "";
  let depth = 0;

  const flush = () => {
    lines.push(current);
    current = "";
  };

  const append = (text: string) => {
    if (current.length === 0 || current.trim() === "" || current.endsWith("(")) {
      current += text;
    } else {
      current += " " + text;
    }
  };

  let i = 0;
  while (i < tokens.length) {
    if (tokens[i].isComment) {
      const text = tokens[i].text;
      const isLine = text.startsWith("--");
      if (compact) {
        // On one line a "-- comment" would hide everything after it, so it is rewritten as a block comment.
        append(isLine ? "/* " + text.slice(2).replace(/\*\//g, "* /").trim() + " */" : text.replace(/\s+/g, " "));
      } else if (isLine) {
        append(text.trimEnd());
        flush(); // a line comment always ends its line
        current = "  ";
      } else {
        append(text);
      }
      i++;
      continue;
    }
    if (depth === 0) {
      let matched: string[] | null = null;
      for (const phrase of CLAUSE_STARTERS) {
        if (i + phrase.length > tokens.length) continue;
        let ok = true;
        // WITH starts a clause only at the beginning of a statement; elsewhere it is part of a larger
        // phrase (WITH (NOLOCK), timestamp WITH TIME ZONE) and must stay on the same line.
        if (phrase[0] === "WITH" && current.trim().length > 0) continue;
        for (let k = 0; k < phrase.length; k++) {
          const tk = tokens[i + k];
          if (tk.isString || tk.text.toUpperCase() !== phrase[k]) {
            ok = false;
            break;
          }
        }
        if (ok) {
          matched = phrase;
          break;
        }
      }
      if (matched) {
        if (current.length > 0) flush();
        current = matched.join(" ");
        i += matched.length;
        continue;
      }
    }

    const t = tokens[i];
    const tUpper = t.isString ? "" : t.text.toUpperCase();

    if (!t.isString && depth === 0 && (tUpper === "AND" || tUpper === "OR")) {
      if (current.length > 0) flush();
      current = "  " + tUpper;
      i++;
      continue;
    }

    if (t.text === ",") {
      current += ",";
      if (depth === 0) {
        flush();
        current = "  ";
      }
      i++;
      continue;
    }

    if (t.text === "(") {
      if (current.length > 0 && t.precededBySpace) {
        current += " (";
      } else {
        current += "(";
      }
      depth++;
      i++;
      continue;
    }

    if (t.text === ")") {
      depth = Math.max(0, depth - 1);
      current += ")";
      i++;
      continue;
    }

    if (t.text === ";") {
      current += ";";
      flush();
      i++;
      continue;
    }

    const displayText = t.isString ? t.text : KEYWORDS.has(tUpper) ? tUpper : t.text;
    append(displayText);
    i++;
  }

  if (current.trim().length > 0) flush();

  return lines.filter((line) => line.trim().length > 0);
}

/** Formats raw SQL into clean, multi-line, uppercase-keyword output. */
export function formatSql(raw: string): string {
  return buildLines(raw).join("\n");
}

/** Collapses formatted SQL back into a single, uppercase-keyword line. */
export function compactSql(raw: string): string {
  return buildLines(raw, true)
    .map((line) => line.trim())
    .join(" ");
}

export const sampleSql = `select o.id, o.created_at, u.name, u.email, sum(oi.price * oi.quantity) as total from orders o inner join users u on u.id = o.user_id left join order_items oi on oi.order_id = o.id where o.status = 'completed' and o.created_at > '2024-01-01' group by o.id, o.created_at, u.name, u.email order by o.created_at desc limit 50;`;
