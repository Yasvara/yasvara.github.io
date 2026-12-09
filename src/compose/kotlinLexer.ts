/**
 * Universal Kotlin Lexer & Tokenizer (`kotlinLexer.ts`)
 * -----------------------------------------------------
 * Modular tokenizer supporting Kotlin strings, raw triple-quoted strings,
 * annotations, numeric literals, comments, and operators.
 */

export type TokKind = 'id' | 'num' | 'str' | 'tmpl' | 'op' | 'eof';

export interface Tok {
  readonly k: TokKind;
  readonly v: string;
  readonly nl: boolean; // newline occurred before this token
  readonly raw?: boolean;
  readonly flt?: boolean; // float/double literal (., e/E, or f/F suffix)
}

const TWO_CHAR_OPS = new Set([
  '?.', '?:', '::', '->', '..', '==', '!=', '<=', '>=', '&&', '||',
  '+=', '-=', '*=', '/=', '%=', '++', '--', '!!',
]);
const THREE_CHAR_OPS = new Set(['===', '!==', '..<']);
const SINGLE_OPS = new Set('(){}[],.;:?+-*/%=<>!@&|^~');

export function isIdentStart(ch: string): boolean {
  const c = ch.charCodeAt(0);
  return (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 95 || c >= 128;
}

export function isIdentPart(ch: string): boolean {
  const c = ch.charCodeAt(0);
  return isIdentStart(ch) || (c >= 48 && c <= 57);
}

export function isDigit(ch: string): boolean {
  const c = ch.charCodeAt(0);
  return c >= 48 && c <= 57;
}

export function tokenizeKotlin(src: string): Tok[] {
  const out: Tok[] = [];
  const n = src.length;
  let i = 0;
  let nl = false;

  while (i < n) {
    const ch = src[i];

    // Whitespace
    if (ch === ' ' || ch === '\t' || ch === '\r') {
      i++;
      continue;
    }
    if (ch === '\n') {
      nl = true;
      i++;
      continue;
    }

    // Line comment
    if (ch === '/' && src[i + 1] === '/') {
      i += 2;
      while (i < n && src[i] !== '\n') i++;
      continue;
    }

    // Nested block comment
    if (ch === '/' && src[i + 1] === '*') {
      i += 2;
      let depth = 1;
      while (i < n && depth > 0) {
        if (src[i] === '/' && src[i + 1] === '*') {
          depth++;
          i += 2;
        } else if (src[i] === '*' && src[i + 1] === '/') {
          depth--;
          i += 2;
        } else {
          if (src[i] === '\n') nl = true;
          i++;
        }
      }
      continue;
    }

    // Triple-quoted raw string
    if (ch === '"' && src[i + 1] === '"' && src[i + 2] === '"') {
      i += 3;
      let val = '';
      let hasTmpl = false;
      while (i < n) {
        if (src[i] === '"' && src[i + 1] === '"' && src[i + 2] === '"') {
          i += 3;
          break;
        }
        if (src[i] === '$' && (src[i + 1] === '{' || isIdentStart(src[i + 1] ?? ''))) {
          hasTmpl = true;
        }
        val += src[i++];
      }
      out.push({ k: hasTmpl ? 'tmpl' : 'str', v: val, nl, raw: true });
      nl = false;
      continue;
    }

    // Regular double-quoted string
    if (ch === '"') {
      i++;
      let val = '';
      let hasTmpl = false;
      while (i < n && src[i] !== '"') {
        if (src[i] === '\\' && i + 1 < n) {
          const esc = src[i + 1];
          if (esc === 'n') val += '\n';
          else if (esc === 't') val += '\t';
          else if (esc === 'r') val += '\r';
          else if (esc === '$') val += '\\$';
          else if (esc === 'u' && i + 5 < n) {
            const hex = src.slice(i + 2, i + 6);
            const code = parseInt(hex, 16);
            val += Number.isNaN(code) ? '' : String.fromCharCode(code);
            i += 4;
          } else {
            val += esc;
          }
          i += 2;
          continue;
        }
        if (src[i] === '$' && (src[i + 1] === '{' || isIdentStart(src[i + 1] ?? ''))) {
          hasTmpl = true;
        }
        val += src[i++];
      }
      if (src[i] === '"') i++;
      out.push({ k: hasTmpl ? 'tmpl' : 'str', v: val, nl });
      nl = false;
      continue;
    }

    // Char literal
    if (ch === "'") {
      i++;
      let val = '';
      while (i < n && src[i] !== "'") {
        if (src[i] === '\\' && i + 1 < n) {
          val += src[i + 1];
          i += 2;
        } else {
          val += src[i++];
        }
      }
      if (src[i] === "'") i++;
      out.push({ k: 'str', v: val, nl });
      nl = false;
      continue;
    }

    // Backtick-escaped identifier
    if (ch === '`') {
      i++;
      let id = '';
      while (i < n && src[i] !== '`') id += src[i++];
      if (src[i] === '`') i++;
      out.push({ k: 'id', v: id, nl });
      nl = false;
      continue;
    }

    // Number literal (hex, binary, float, int)
    if (isDigit(ch)) {
      let num = '';
      if (ch === '0' && (src[i + 1] === 'x' || src[i + 1] === 'X')) {
        num = '0x';
        i += 2;
        while (i < n && /[0-9a-fA-F_]/.test(src[i])) {
          if (src[i] !== '_') num += src[i];
          i++;
        }
      } else if (ch === '0' && (src[i + 1] === 'b' || src[i + 1] === 'B')) {
        num = '0b';
        i += 2;
        while (i < n && /[01_]/.test(src[i])) {
          if (src[i] !== '_') num += src[i];
          i++;
        }
      } else {
        while (i < n && (isDigit(src[i]) || src[i] === '_')) {
          if (src[i] !== '_') num += src[i];
          i++;
        }
        if (src[i] === '.' && isDigit(src[i + 1] ?? '')) {
          num += '.';
          i++;
          while (i < n && (isDigit(src[i]) || src[i] === '_')) {
            if (src[i] !== '_') num += src[i];
            i++;
          }
        }
        if ((src[i] === 'e' || src[i] === 'E') && /[0-9+-]/.test(src[i + 1] ?? '')) {
          num += src[i++];
          if (src[i] === '+' || src[i] === '-') num += src[i++];
          while (i < n && isDigit(src[i])) num += src[i++];
        }
      }
      // Consume numeric suffixes: f, F, L, u, U, uL
      let isFloat = !num.startsWith('0x') && !num.startsWith('0X') && !num.startsWith('0b') && !num.startsWith('0B') && /[.eE]/.test(num);
      while (i < n && /[fFlLuU]/.test(src[i])) {
        if (src[i] === 'f' || src[i] === 'F') isFloat = true;
        i++;
      }
      out.push(isFloat ? { k: 'num', v: num, nl, flt: true } : { k: 'num', v: num, nl });
      nl = false;
      continue;
    }

    // Identifier / keyword
    if (isIdentStart(ch)) {
      let id = ch;
      i++;
      while (i < n && isIdentPart(src[i])) id += src[i++];
      out.push({ k: 'id', v: id, nl });
      nl = false;
      continue;
    }

    // 3-char, 2-char, 1-char operators
    const tri = src.slice(i, i + 3);
    if (THREE_CHAR_OPS.has(tri)) {
      out.push({ k: 'op', v: tri, nl });
      i += 3;
      nl = false;
      continue;
    }
    const duo = src.slice(i, i + 2);
    if (TWO_CHAR_OPS.has(duo)) {
      out.push({ k: 'op', v: duo, nl });
      i += 2;
      nl = false;
      continue;
    }
    if (SINGLE_OPS.has(ch)) {
      out.push({ k: 'op', v: ch, nl });
      i++;
      nl = false;
      continue;
    }

    // Unknown symbol: skip safely
    i++;
  }

  out.push({ k: 'eof', v: '', nl: true });
  return out;
}

export function parseNumberLiteral(raw: string): number {
  if (raw.startsWith('0x') || raw.startsWith('0X')) {
    return parseInt(raw.slice(2), 16);
  }
  if (raw.startsWith('0b') || raw.startsWith('0B')) {
    return parseInt(raw.slice(2), 2);
  }
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
}
