const MAX_PAREN_DEPTH = 64;

/**
 * Formats a finite number with ASCII thousand-separator commas on the integer part
 * (e.g. `80000 -> "80,000"`, `-1234.5 -> "-1,234.5"`).
 */
export function formatNumericWithCommas(value: number, precision: number = 3): string {
  const factor = Math.pow(10, precision);
  const rounded = Math.round(value * factor) / factor;
  if (!Number.isFinite(rounded)) return '0';
  const normalized = Object.is(rounded, -0) ? 0 : rounded;
  const raw = String(normalized);
  if (raw.includes('e') || raw.includes('E')) return raw;
  const dotIdx = raw.indexOf('.');
  const intPart = dotIdx === -1 ? raw : raw.slice(0, dotIdx);
  const fracPart = dotIdx === -1 ? '' : raw.slice(dotIdx);
  const sign = intPart.startsWith('-') ? '-' : '';
  const digits = sign ? intPart.slice(1) : intPart;
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sign}${grouped}${fracPart}`;
}

/**
 * Safely evaluates a basic arithmetic expression (`+`, `-`, `*`, `/`, parentheses,
 * unary sign, scientific notation, thousand-separator commas, and `pi`) without
 * using `eval` or `Function`.
 * Returns `null` for empty, malformed, or non-finite results (e.g. division by zero).
 */
export function parseMathExpression(input: string): number | null {
  const src = input.replace(/,/g, '').trim();
  if (src.length === 0) return null;

  let pos = 0;
  let depth = 0;

  const skipSpaces = () => {
    while (pos < src.length && src.charCodeAt(pos) <= 32) {
      pos += 1;
    }
  };

  const parseExpr = (): number | null => {
    let left = parseTerm();
    if (left === null) return null;

    while (true) {
      skipSpaces();
      const ch = src[pos];
      if (ch !== '+' && ch !== '-') break;
      pos += 1;
      const right = parseTerm();
      if (right === null) return null;
      left = ch === '+' ? left + right : left - right;
      if (!Number.isFinite(left)) return null;
    }
    return left;
  };

  const parseTerm = (): number | null => {
    let left = parseUnary();
    if (left === null) return null;

    while (true) {
      skipSpaces();
      const ch = src[pos];
      if (ch !== '*' && ch !== '/') break;
      pos += 1;
      const right = parseUnary();
      if (right === null) return null;
      if (ch === '/') {
        if (Math.abs(right) < 1e-12) return null;
        left = left / right;
      } else {
        left = left * right;
      }
      if (!Number.isFinite(left)) return null;
    }
    return left;
  };

  const parseUnary = (): number | null => {
    skipSpaces();
    const ch = src[pos];
    if (ch === '+') {
      pos += 1;
      return parseUnary();
    }
    if (ch === '-') {
      pos += 1;
      const val = parseUnary();
      return val === null ? null : -val;
    }
    return parsePrimary();
  };

  const parsePrimary = (): number | null => {
    skipSpaces();
    if (pos >= src.length) return null;

    if (src[pos] === '(') {
      if (depth >= MAX_PAREN_DEPTH) return null;
      depth += 1;
      pos += 1;
      const inner = parseExpr();
      skipSpaces();
      if (inner === null || src[pos] !== ')') return null;
      pos += 1;
      depth -= 1;
      return inner;
    }

    // Named constant: pi (case-insensitive)
    if (
      (src[pos] === 'p' || src[pos] === 'P') &&
      (src[pos + 1] === 'i' || src[pos + 1] === 'I')
    ) {
      const after = src[pos + 2];
      if (!after || !/[a-zA-Z0-9_]/.test(after)) {
        pos += 2;
        return Math.PI;
      }
    }

    // Numeric literal (supports decimals and scientific notation like 1e-3)
    const start = pos;
    let hasDigit = false;
    while (pos < src.length && src[pos] >= '0' && src[pos] <= '9') {
      hasDigit = true;
      pos += 1;
    }
    if (src[pos] === '.') {
      pos += 1;
      while (pos < src.length && src[pos] >= '0' && src[pos] <= '9') {
        hasDigit = true;
        pos += 1;
      }
    }
    if (!hasDigit) return null;

    if (src[pos] === 'e' || src[pos] === 'E') {
      const expStart = pos;
      pos += 1;
      if (src[pos] === '+' || src[pos] === '-') {
        pos += 1;
      }
      let hasExpDigit = false;
      while (pos < src.length && src[pos] >= '0' && src[pos] <= '9') {
        hasExpDigit = true;
        pos += 1;
      }
      if (!hasExpDigit) {
        pos = expStart;
      }
    }

    const num = Number(src.slice(start, pos));
    return Number.isFinite(num) ? num : null;
  };

  const value = parseExpr();
  skipSpaces();
  if (value === null || pos !== src.length || !Number.isFinite(value)) {
    return null;
  }
  return value === 0 ? 0 : value;
}
