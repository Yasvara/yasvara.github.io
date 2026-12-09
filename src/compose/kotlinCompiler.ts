/**
 * Universal Zero-Hardcoded Kotlin + Jetpack Compose Compiler
 * ----------------------------------------------------------
 * Compiles ANY Android Jetpack Compose repository (`.kt` sources,
 * `AndroidManifest.xml`, `res/values/strings*.xml`) into an executable
 * `UniversalComposeAppIR` AST with ZERO app-specific logic.
 *
 * Uses `import type` only so it runs natively under both Node 22
 * (`--experimental-strip-types`) and Vite/browser live recompilation.
 */

import type {
  CompiledScreenEntry,
  KActivityDef,
  KCallArg,
  KDataClassDef,
  KEnumDef,
  KEnumEntryDef,
  KExpr,
  KFunDef,
  KLambdaExpr,
  KObjectDef,
  KParamDef,
  KPropDef,
  KStmt,
  KWhenBranch,
  UniversalComposeAppIR,
} from './composeIR';

export interface KotlinSourceFile {
  readonly path: string;
  readonly content: string;
}

export interface CompileAppOptions {
  readonly appId: string;
  readonly repo?: string;
  readonly branch?: string;
  readonly commit?: string;
  readonly manifestXml?: string;
  readonly strings?: Readonly<Record<string, string>>;
}

// ---------------------------------------------------------------------------
// 1. Universal Kotlin Lexer
// ---------------------------------------------------------------------------

type TokKind = 'id' | 'num' | 'str' | 'tmpl' | 'op' | 'eof';

interface Tok {
  readonly k: TokKind;
  readonly v: string;
  readonly nl: boolean; // newline occurred before this token
  readonly raw?: boolean;
}

const TWO_CHAR_OPS = new Set([
  '?.', '?:', '::', '->', '..', '==', '!=', '<=', '>=', '&&', '||',
  '+=', '-=', '*=', '/=', '%=', '++', '--', '!!',
]);
const THREE_CHAR_OPS = new Set(['===', '!==', '..<']);
const SINGLE_OPS = new Set('(){}[],.;:?+-*/%=<>!@&|^~');

function isIdentStart(ch: string): boolean {
  const c = ch.charCodeAt(0);
  return (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 95 || c >= 128;
}

function isIdentPart(ch: string): boolean {
  const c = ch.charCodeAt(0);
  return isIdentStart(ch) || (c >= 48 && c <= 57);
}

function isDigit(ch: string): boolean {
  const c = ch.charCodeAt(0);
  return c >= 48 && c <= 57;
}

function tokenizeKotlin(src: string): Tok[] {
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
      while (i < n && /[fFlLuU]/.test(src[i])) i++;
      out.push({ k: 'num', v: num, nl });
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

function parseNumberLiteral(raw: string): number {
  if (raw.startsWith('0x') || raw.startsWith('0X')) {
    return parseInt(raw.slice(2), 16);
  }
  if (raw.startsWith('0b') || raw.startsWith('0B')) {
    return parseInt(raw.slice(2), 2);
  }
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
}

function parseTemplateString(raw: string): KExpr {
  const parts: KExpr[] = [];
  let buf = '';
  let i = 0;

  const flushBuf = () => {
    if (buf.length > 0) {
      parts.push({ k: 'lit', v: buf });
      buf = '';
    }
  };

  while (i < raw.length) {
    if (raw[i] === '\\' && raw[i + 1] === '$') {
      buf += '$';
      i += 2;
      continue;
    }
    if (raw[i] === '$' && raw[i + 1] === '{') {
      flushBuf();
      i += 2;
      let depth = 1;
      let exprSrc = '';
      let inStr = false;
      while (i < raw.length && depth > 0) {
        const c = raw[i];
        if (inStr) {
          if (c === '\\' && i + 1 < raw.length) {
            exprSrc += c + raw[i + 1];
            i += 2;
            continue;
          }
          if (c === '"') inStr = false;
          exprSrc += c;
          i++;
          continue;
        }
        if (c === '"') inStr = true;
        else if (c === '{') depth++;
        else if (c === '}') {
          depth--;
          if (depth === 0) {
            i++;
            break;
          }
        }
        exprSrc += c;
        i++;
      }
      const subParser = new KotlinParser(tokenizeKotlin(exprSrc));
      parts.push(subParser.parseExpr());
      continue;
    }
    if (raw[i] === '$' && isIdentStart(raw[i + 1] ?? '')) {
      flushBuf();
      i++;
      let id = '';
      while (i < raw.length && isIdentPart(raw[i])) id += raw[i++];
      parts.push({ k: 'ident', name: id });
      continue;
    }
    buf += raw[i++];
  }
  flushBuf();

  if (parts.length === 0) return { k: 'lit', v: '' };
  if (parts.length === 1 && parts[0].k === 'lit') return parts[0];
  return { k: 'template', parts };
}

// ---------------------------------------------------------------------------
// 2. Universal Kotlin Recursive-Descent Parser (Expressions, Statements, Decls)
// ---------------------------------------------------------------------------

const MODIFIER_KEYWORDS = new Set([
  'public', 'private', 'protected', 'internal', 'open', 'final', 'abstract',
  'override', 'inline', 'noinline', 'crossinline', 'suspend', 'operator',
  'infix', 'tailrec', 'const', 'lateinit', 'actual', 'expect', 'external',
  'value', 'inner', 'reified', 'vararg', 'out', 'in',
]);

const CONTINUATION_OPS = new Set([
  '.', '?.', '?:', '&&', '||', '+', '-', '*', '/', '%', '==', '!=',
  '===', '!==', '<', '<=', '>', '>=', '..', '..<',
]);

const INFIX_WORDS = new Set([
  'to',
  'until',
  'downTo',
  'step',
  'shl',
  'shr',
  'ushr',
  'and',
  'or',
  'xor',
  'togetherWith',
  'provides',
  'providesDefault',
  'providesComputed',
  'with',
]);

class KotlinParser {
  private readonly toks: readonly Tok[];
  pos = 0;

  constructor(toks: readonly Tok[]) {
    this.toks = toks;
  }

  public eof(): boolean {
    return this.cur().k === 'eof';
  }

  public cur(offset = 0): Tok {
    const idx = this.pos + offset;
    return idx < this.toks.length ? this.toks[idx] : this.toks[this.toks.length - 1];
  }

  public next(): Tok {
    const t = this.cur();
    if (this.pos < this.toks.length - 1) this.pos++;
    return t;
  }

  public is(v: string, offset = 0): boolean {
    const t = this.cur(offset);
    return (t.k === 'op' || t.k === 'id') && t.v === v;
  }

  public match(v: string): boolean {
    if (this.is(v)) {
      this.next();
      return true;
    }
    return false;
  }

  public skipBalanced(open: string, close: string): void {
    if (!this.is(open)) return;
    let depth = 0;
    while (!this.eof()) {
      if (this.is(open)) depth++;
      else if (this.is(close)) {
        depth--;
        this.next();
        if (depth <= 0) return;
        continue;
      }
      this.next();
    }
  }

  /** Skip Kotlin annotations like `@Composable`, `@OptIn(...)`, `@Suppress("...")`. Returns true if `@Composable` seen. */
  public parseAnnotations(): { composable: boolean } {
    let composable = false;
    while (this.is('@')) {
      this.next();
      // Optional use-site target e.g. @file:Suppress or @get:JvmName
      if (this.cur().k === 'id' && this.is(':', 1)) {
        this.next();
        this.next();
      }
      let name = '';
      if (this.cur().k === 'id') {
        name = this.next().v;
        while (this.is('.') && this.cur(1).k === 'id') {
          this.next();
          name += '.' + this.next().v;
        }
      }
      if (name === 'Composable' || name.endsWith('.Composable')) {
        composable = true;
      }
      if (this.is('(')) {
        // In Kotlin `@Composable () -> Unit`, `()` is the function type's param list, not annotation args!
        const saved = this.pos;
        this.skipBalanced('(', ')');
        if (this.is('->')) {
          this.pos = saved;
        }
      }
    }
    return { composable };
  }

  /** Skip a Kotlin type expression like `List<Pair<String, Int>>?` or `(Route) -> Unit`. */
  public skipType(): string {
    const parts: string[] = [];
    this.parseAnnotations();
    while (this.is('suspend') || this.is('in') || this.is('out')) {
      parts.push(this.next().v);
    }
    if (this.is('(')) {
      this.skipBalanced('(', ')');
      parts.push('(...)');
      if (this.match('->')) {
        parts.push('->');
        parts.push(this.skipType());
      }
      if (this.match('?')) parts.push('?');
      return parts.join('');
    }
    if (this.cur().k === 'id') {
      parts.push(this.next().v);
      while (this.is('.') && this.cur(1).k === 'id') {
        this.next();
        parts.push('.' + this.next().v);
      }
    }
    if (this.is('<')) {
      this.skipBalanced('<', '>');
    }
    if (this.match('?')) parts.push('?');
    // Receiver function type: `Receiver.(Args) -> Ret`
    if (this.is('.') && this.is('(', 1)) {
      this.next();
      this.skipBalanced('(', ')');
      if (this.match('->')) {
        this.skipType();
      }
    }
    return parts.join('');
  }

  /** Try reading generic call type args `<Foo, Bar<Baz>>` ONLY if followed by `(` or `{`. */
  private tryReadCallTypeArgs(): string | null {
    if (!this.is('<')) return null;
    const saved = this.pos;
    let depth = 0;
    const parts: string[] = [];
    while (!this.eof()) {
      const t = this.cur();
      if (t.k === 'op' && t.v === '<') {
        if (depth > 0) parts.push('<');
        depth++;
        this.next();
      } else if (t.k === 'op' && t.v === '>') {
        depth--;
        if (depth > 0) parts.push('>');
        this.next();
        if (depth === 0) break;
      } else if (
        t.k === 'id' ||
        (t.k === 'op' && (t.v === ',' || t.v === '.' || t.v === '?' || t.v === '*'))
      ) {
        parts.push(t.v);
        this.next();
      } else {
        this.pos = saved;
        return null;
      }
    }
    if (depth === 0 && (this.is('(') || this.is('{'))) {
      return parts.join('');
    }
    this.pos = saved;
    return null;
  }

  // -------------------------------------------------------------------------
  // Expression Parser
  // -------------------------------------------------------------------------

  public parseExpr(): KExpr {
    return this.parseOr();
  }

  private parseOr(): KExpr {
    let left = this.parseAnd();
    while (this.is('||')) {
      this.next();
      left = { k: 'bin', op: '||', l: left, r: this.parseAnd() };
    }
    return left;
  }

  private parseAnd(): KExpr {
    let left = this.parseEq();
    while (this.is('&&')) {
      this.next();
      left = { k: 'bin', op: '&&', l: left, r: this.parseEq() };
    }
    return left;
  }

  private parseEq(): KExpr {
    let left = this.parseCmp();
    while (this.is('==') || this.is('!=') || this.is('===') || this.is('!==')) {
      const op = this.next().v;
      left = { k: 'bin', op, l: left, r: this.parseCmp() };
    }
    return left;
  }

  private parseCmp(): KExpr {
    let left = this.parseElvis();
    while (true) {
      if (this.is('<') || this.is('<=') || this.is('>') || this.is('>=')) {
        const op = this.next().v;
        left = { k: 'bin', op, l: left, r: this.parseElvis() };
      } else if (!this.cur().nl && (this.is('in') || (this.is('!') && this.is('in', 1)))) {
        const neg = this.match('!');
        this.next();
        left = { k: 'bin', op: neg ? '!in' : 'in', l: left, r: this.parseElvis() };
      } else if (!this.cur().nl && (this.is('is') || (this.is('!') && this.is('is', 1)))) {
        const neg = this.match('!');
        this.next();
        const typeName = this.skipType();
        left = { k: 'bin', op: neg ? '!is' : 'is', l: left, r: { k: 'lit', v: typeName } };
      } else {
        break;
      }
    }
    return left;
  }

  private parseElvis(): KExpr {
    let left = this.parseInfix();
    while (this.is('?:')) {
      this.next();
      left = { k: 'bin', op: '?:', l: left, r: this.parseInfix() };
    }
    return left;
  }

  private parseInfix(): KExpr {
    let left = this.parseAdd();
    while (true) {
      if (this.is('..') || this.is('..<')) {
        const op = this.next().v;
        left = { k: 'bin', op, l: left, r: this.parseAdd() };
      } else if (!this.cur().nl && this.cur().k === 'id' && INFIX_WORDS.has(this.cur().v)) {
        const op = this.next().v;
        left = { k: 'bin', op, l: left, r: this.parseAdd() };
      } else {
        break;
      }
    }
    return left;
  }

  private parseAdd(): KExpr {
    let left = this.parseMul();
    while (true) {
      if ((this.is('+') || this.is('-')) && (!this.cur().nl || this.isBinaryContinuation())) {
        const op = this.next().v;
        left = { k: 'bin', op, l: left, r: this.parseMul() };
      } else {
        break;
      }
    }
    return left;
  }

  private isBinaryContinuation(): boolean {
    // Allow multiline `+`/`-` only when followed closely on the same line by an operand,
    // and never steal a unary `-` that starts a fresh statement.
    return !this.cur().nl;
  }

  private parseMul(): KExpr {
    let left = this.parseCast();
    while (this.is('*') || this.is('/') || this.is('%')) {
      if (this.cur().nl) break;
      const op = this.next().v;
      left = { k: 'bin', op, l: left, r: this.parseCast() };
    }
    return left;
  }

  private parseCast(): KExpr {
    let left = this.parseUnary();
    while (!this.cur().nl && this.is('as')) {
      this.next();
      this.match('?');
      this.skipType();
    }
    return left;
  }

  private parseUnary(): KExpr {
    if (this.is('!') || this.is('-') || this.is('+')) {
      const op = this.next().v as '!' | '-' | '+';
      const arg = this.parseUnary();
      if (op === '-' && arg.k === 'lit' && typeof arg.v === 'number') {
        return { k: 'lit', v: -arg.v };
      }
      if (op === '-' && arg.k === 'unit') {
        return { k: 'unit', v: -arg.v, u: arg.u };
      }
      return { k: 'unary', op, arg };
    }
    if (this.is('++') || this.is('--')) {
      this.next();
      return this.parseUnary();
    }
    return this.parsePostfix();
  }

  private parsePostfix(): KExpr {
    let expr = this.parsePrimary();

    while (!this.eof()) {
      const t = this.cur();

      // Member access `.prop` or `?.prop` (can cross newlines!)
      if (t.k === 'op' && (t.v === '.' || t.v === '?.')) {
        const safe = t.v === '?.';
        this.next();
        if (this.cur().k === 'id') {
          const prop = this.next().v;
          // Fold numeric `.dp` / `.sp` into first-class unit literal
          if (!safe && (prop === 'dp' || prop === 'sp') && expr.k === 'lit' && typeof expr.v === 'number') {
            expr = { k: 'unit', v: expr.v, u: prop };
          } else {
            expr = { k: 'member', obj: expr, prop, ...(safe ? { safe: true } : {}) };
          }
          continue;
        }
        break;
      }

      // Method / class reference `::class` or `::foo`
      if (t.k === 'op' && t.v === '::') {
        this.next();
        if (this.cur().k === 'id') {
          const ref = this.next().v;
          expr = { k: 'member', obj: expr, prop: `::${ref}` };
          continue;
        }
        break;
      }

      // Non-null assertion `!!`
      if (!t.nl && t.k === 'op' && t.v === '!!') {
        this.next();
        continue;
      }

      // Postfix `++` / `--` (keep as assign-like call or ident)
      if (!t.nl && t.k === 'op' && (t.v === '++' || t.v === '--')) {
        const op = this.next().v;
        expr = {
          k: 'call',
          callee: { k: 'ident', name: op === '++' ? '__inc__' : '__dec__' },
          args: [{ value: expr }],
        };
        continue;
      }

      // Indexing `a[i]`
      if (!t.nl && t.k === 'op' && t.v === '[') {
        this.next();
        const idx = this.parseExpr();
        this.match(']');
        expr = { k: 'index', obj: expr, idx };
        continue;
      }

      // Generic type arguments before `(` or `{` (e.g. `entry<Route.Home> { ... }`)
      let callTypeArg: string | null = null;
      if (!t.nl && t.k === 'op' && t.v === '<') {
        callTypeArg = this.tryReadCallTypeArgs();
        if (callTypeArg === null) {
          break;
        }
      }

      // Function call `f(args)` with optional trailing lambda `{ ... }`
      if (!this.cur().nl && this.is('(')) {
        const args = this.parseCallArgs();
        if (callTypeArg) args.push({ name: '__typeArg', value: { k: 'lit', v: callTypeArg } });
        let lambda: KLambdaExpr | undefined;
        if (!this.cur().nl && this.is('{')) {
          lambda = this.parseLambda();
        }
        expr = {
          k: 'call',
          callee: expr,
          args,
          ...(lambda ? { lambda } : {}),
        };
        continue;
      }

      // Trailing lambda without parens `remember { ... }`, `Column { ... }`, `entry<T> { ... }`
      if (
        !this.cur().nl &&
        this.is('{') &&
        (expr.k === 'ident' || expr.k === 'member')
      ) {
        const lambda = this.parseLambda();
        const args: KCallArg[] = callTypeArg
          ? [{ name: '__typeArg', value: { k: 'lit', v: callTypeArg } }]
          : [];
        expr = {
          k: 'call',
          callee: expr,
          args,
          lambda,
        };
        continue;
      }

      break;
    }

    return expr;
  }

  private parseCallArgs(): KCallArg[] {
    const args: KCallArg[] = [];
    this.match('(');
    while (!this.eof() && !this.is(')')) {
      // Spread operator `*arr`
      this.match('*');
      let name: string | undefined;
      if (this.cur().k === 'id' && this.is('=', 1)) {
        name = this.next().v;
        this.next(); // '='
      }
      const value = this.parseExpr();
      args.push(name ? { name, value } : { value });
      if (!this.match(',')) break;
    }
    this.match(')');
    return args;
  }

  private parsePrimary(): KExpr {
    const t = this.cur();

    // Annotations on expressions (e.g. `@Suppress(...) expr`)
    if (this.is('@')) {
      this.parseAnnotations();
      return this.parsePrimary();
    }

    if (t.k === 'num') {
      this.next();
      return { k: 'lit', v: parseNumberLiteral(t.v) };
    }
    if (t.k === 'str') {
      this.next();
      return { k: 'lit', v: t.v };
    }
    if (t.k === 'tmpl') {
      this.next();
      return parseTemplateString(t.v);
    }

    if (t.k === 'id') {
      if (t.v === 'true') {
        this.next();
        return { k: 'lit', v: true };
      }
      if (t.v === 'false') {
        this.next();
        return { k: 'lit', v: false };
      }
      if (t.v === 'null') {
        this.next();
        return { k: 'lit', v: null };
      }
      if (t.v === 'if') {
        return this.parseIfExpr();
      }
      if (t.v === 'when') {
        return this.parseWhenExpr();
      }
      if (t.v === 'try') {
        this.next();
        const body = this.is('{') ? this.parseBlock() : [];
        while (this.is('catch') || this.is('finally')) {
          this.next();
          if (this.is('(')) this.skipBalanced('(', ')');
          if (this.is('{')) this.skipBalanced('{', '}');
        }
        return { k: 'if', cond: { k: 'lit', v: true }, thenB: body };
      }
      if (t.v === 'object') {
        this.next();
        if (this.match(':')) {
          while (!this.eof() && !this.is('{')) this.next();
        }
        if (this.is('{')) this.skipBalanced('{', '}');
        return { k: 'lit', v: null };
      }
      if (t.v === 'throw') {
        this.next();
        this.parseExpr();
        return { k: 'lit', v: null };
      }
      if (t.v === 'return') {
        this.next();
        if (this.is('@')) {
          this.next();
          if (this.cur().k === 'id') this.next();
        }
        if (!this.cur().nl && !this.is('}') && !this.is(')') && !this.is(',')) {
          return this.parseExpr();
        }
        return { k: 'lit', v: null };
      }
      // Labelled `this@label` or `super@label`
      if ((t.v === 'this' || t.v === 'super') && !this.cur(1).nl && this.is('@', 1) && this.cur(2).k === 'id') {
        this.next();
        this.next();
        this.next();
        return { k: 'ident', name: t.v };
      }
      // Labelled lambda `label@{ ... }`
      if (this.is('@', 1) && this.is('{', 2)) {
        this.next();
        this.next();
        return this.parseLambda();
      }
      this.next();
      return { k: 'ident', name: t.v };
    }

    if (this.is('(')) {
      this.next();
      const inner = this.parseExpr();
      this.match(')');
      return inner;
    }

    if (this.is('{')) {
      return this.parseLambda();
    }

    // Fallback: advance one token (never swallow closing delimiters of enclosing blocks)
    if (!this.eof() && !this.is('}') && !this.is(')') && !this.is(']')) this.next();
    return { k: 'lit', v: null };
  }

  private parseIfExpr(): KExpr {
    this.match('if');
    this.match('(');
    const cond = this.parseExpr();
    this.match(')');
    const thenB = this.is('{') ? this.parseBlock() : [this.parseStmt()];
    let elseB: KStmt[] | undefined;
    if (this.match('else')) {
      if (this.is('if')) {
        elseB = [{ k: 'expr', expr: this.parseIfExpr() }];
      } else if (this.is('{')) {
        elseB = this.parseBlock();
      } else {
        elseB = [this.parseStmt()];
      }
    }
    return { k: 'if', cond, thenB, ...(elseB ? { elseB } : {}) };
  }

  private parseWhenExpr(): KExpr {
    this.match('when');
    let subj: KExpr | undefined;
    if (this.is('(')) {
      this.next();
      // Handle `when (val x = expr)`
      if (this.is('val') && this.cur(1).k === 'id' && this.is('=', 2)) {
        this.next();
        this.next();
        this.next();
      }
      subj = this.parseExpr();
      this.match(')');
    }
    const branches: KWhenBranch[] = [];
    this.match('{');
    while (!this.eof() && !this.is('}')) {
      if (this.match(';')) continue;
      let conds: KExpr[] | null = null;
      if (this.match('else')) {
        conds = null;
      } else {
        conds = [];
        while (!this.eof() && !this.is('->') && !this.is('}')) {
          if (this.is('is') || (this.is('!') && this.is('is', 1))) {
            const neg = this.match('!');
            this.next();
            const typeName = this.skipType();
            conds.push({ k: 'bin', op: neg ? '!is' : 'is', l: { k: 'ident', name: '__when_subj__' }, r: { k: 'lit', v: typeName } });
          } else if (this.is('in') || (this.is('!') && this.is('in', 1))) {
            const neg = this.match('!');
            this.next();
            const range = this.parseExpr();
            conds.push({ k: 'bin', op: neg ? '!in' : 'in', l: { k: 'ident', name: '__when_subj__' }, r: range });
          } else {
            conds.push(this.parseExpr());
          }
          if (!this.match(',')) break;
        }
      }
      if (!this.match('->')) {
        // Recover from unexpected token inside `when`
        if (!this.eof() && !this.is('}')) this.next();
        continue;
      }
      const body = this.is('{') ? this.parseBlock() : [this.parseStmt()];
      branches.push({ conds, body });
      this.match(';');
    }
    this.match('}');
    return { k: 'when', ...(subj ? { subj } : {}), branches };
  }

  public parseLambda(): KLambdaExpr {
    this.match('{');
    const params: string[] = [];
    // Detect lambda parameter list before `->` at brace depth 0
    const saved = this.pos;
    let look = this.pos;
    let parenD = 0;
    let foundArrow = false;
    while (look < this.toks.length) {
      const tk = this.toks[look];
      if (tk.k === 'eof') break;
      if (tk.k === 'op' && tk.v === '{') break;
      if (tk.k === 'op' && tk.v === '}') break;
      if (tk.k === 'op' && tk.v === '(') parenD++;
      else if (tk.k === 'op' && tk.v === ')') {
        if (parenD === 0) break;
        parenD--;
      } else if (parenD === 0 && tk.k === 'op' && tk.v === '->') {
        foundArrow = true;
        break;
      }
      // Stop if we see keywords that start statements (`val`, `var`, `if`, `when`, `for`, `return`)
      if (
        parenD === 0 &&
        tk.k === 'id' &&
        (tk.v === 'val' || tk.v === 'var' || tk.v === 'if' || tk.v === 'when' || tk.v === 'for' || tk.v === 'return')
      ) {
        break;
      }
      look++;
    }

    if (foundArrow) {
      while (!this.eof() && !this.is('->')) {
        if (this.is('(')) {
          // Destructured lambda param `(a, b)`
          this.next();
          while (!this.eof() && !this.is(')')) {
            if (this.cur().k === 'id') {
              params.push(this.next().v);
              if (this.match(':')) this.skipType();
            } else {
              this.next();
            }
            this.match(',');
          }
          this.match(')');
        } else if (this.cur().k === 'id') {
          params.push(this.next().v);
          if (this.match(':')) this.skipType();
        } else {
          this.next();
        }
        this.match(',');
      }
      this.match('->');
    } else {
      this.pos = saved;
    }

    const body: KStmt[] = [];
    while (!this.eof() && !this.is('}')) {
      if (this.match(';')) continue;
      const before = this.pos;
      const st = this.parseStmt();
      body.push(st);
      if (this.pos === before) this.next();
    }
    this.match('}');
    return { k: 'lambda', params, body };
  }

  // -------------------------------------------------------------------------
  // Statement Parser
  // -------------------------------------------------------------------------

  public parseBlock(): KStmt[] {
    const stmts: KStmt[] = [];
    this.match('{');
    while (!this.eof() && !this.is('}')) {
      if (this.match(';')) continue;
      const before = this.pos;
      const st = this.parseStmt();
      stmts.push(st);
      if (this.pos === before) this.next();
    }
    this.match('}');
    return stmts;
  }

  public parseStmt(): KStmt {
    this.parseAnnotations();

    // Local `fun` / `class` inside a function block — skip cleanly
    if (this.is('fun') || this.is('data') || this.is('class') || this.is('private')) {
      const saved = this.pos;
      while (this.cur().k === 'id' && MODIFIER_KEYWORDS.has(this.cur().v)) this.next();
      if (this.is('fun')) {
        this.skipDeclBody();
        return { k: 'expr', expr: { k: 'lit', v: null } };
      }
      this.pos = saved;
    }

    // `val` / `var` declaration
    if (this.is('val') || this.is('var')) {
      const mutable = this.next().v === 'var';
      const names: string[] = [];
      if (this.is('(')) {
        this.next();
        while (!this.eof() && !this.is(')')) {
          if (this.cur().k === 'id') {
            names.push(this.next().v);
            if (this.match(':')) this.skipType();
          } else {
            this.next();
          }
          this.match(',');
        }
        this.match(')');
      } else if (this.cur().k === 'id') {
        names.push(this.next().v);
        if (this.match(':')) this.skipType();
      }

      let byDelegate = false;
      let init: KExpr = { k: 'lit', v: null };
      if (this.match('by')) {
        byDelegate = true;
        init = this.parseExpr();
      } else if (this.match('=')) {
        init = this.parseExpr();
      }
      return {
        k: 'decl',
        mutable,
        names,
        ...(byDelegate ? { byDelegate: true } : {}),
        init,
      };
    }

    if (this.is('if')) {
      const expr = this.parseIfExpr();
      if (expr.k === 'if') {
        return { k: 'if', cond: expr.cond, thenB: expr.thenB, ...(expr.elseB ? { elseB: expr.elseB } : {}) };
      }
    }

    if (this.is('when')) {
      const expr = this.parseWhenExpr();
      if (expr.k === 'when') {
        return { k: 'when', ...(expr.subj ? { subj: expr.subj } : {}), branches: expr.branches };
      }
    }

    if (this.is('for')) {
      this.next();
      this.match('(');
      let itemVar = 'it';
      if (this.is('(')) {
        // Destructuring `for ((a, b) in ...)`
        this.next();
        const parts: string[] = [];
        while (!this.eof() && !this.is(')')) {
          if (this.cur().k === 'id') parts.push(this.next().v);
          else this.next();
          this.match(',');
        }
        this.match(')');
        itemVar = parts.join(',');
      } else if (this.cur().k === 'id') {
        itemVar = this.next().v;
        if (this.match(':')) this.skipType();
      }
      this.match('in');
      const iter = this.parseExpr();
      this.match(')');
      const body = this.is('{') ? this.parseBlock() : [this.parseStmt()];
      return { k: 'for', itemVar, iter, body };
    }

    if (this.is('return')) {
      this.next();
      if (this.is('@')) {
        this.next();
        if (this.cur().k === 'id') this.next();
      }
      if (!this.cur().nl && !this.is('}') && !this.is(';')) {
        return { k: 'return', value: this.parseExpr() };
      }
      return { k: 'return' };
    }

    // Expression or assignment
    const expr = this.parseExpr();
    if (!this.cur().nl && (this.is('=') || this.is('+=') || this.is('-='))) {
      const op = this.next().v as '=' | '+=' | '-=';
      const value = this.parseExpr();
      return { k: 'assign', target: expr, op, value };
    }

    // Continue multiline chained calls on expr if needed
    void CONTINUATION_OPS;
    return { k: 'expr', expr };
  }

  private skipDeclBody(): void {
    while (!this.eof()) {
      if (this.is('{')) {
        this.skipBalanced('{', '}');
        return;
      }
      if (this.is('=')) {
        this.next();
        this.parseExpr();
        return;
      }
      if (this.is('(')) {
        this.skipBalanced('(', ')');
        continue;
      }
      this.next();
    }
  }

  // -------------------------------------------------------------------------
  // Parameter List & Top-Level Declaration Parsers
  // -------------------------------------------------------------------------

  public parseParamList(): KParamDef[] {
    const params: KParamDef[] = [];
    if (!this.match('(')) return params;
    while (!this.eof() && !this.is(')')) {
      this.parseAnnotations();
      while (
        this.cur().k === 'id' &&
        (MODIFIER_KEYWORDS.has(this.cur().v) || this.cur().v === 'val' || this.cur().v === 'var')
      ) {
        this.next();
      }
      if (this.cur().k !== 'id') {
        if (!this.eof() && !this.is(')')) this.next();
        continue;
      }
      const name = this.next().v;
      if (this.match(':')) {
        this.skipType();
      }
      let defaultExpr: KExpr | undefined;
      if (this.match('=')) {
        defaultExpr = this.parseExpr();
      }
      params.push(defaultExpr ? { name, defaultExpr } : { name });
      if (!this.match(',')) break;
    }
    this.match(')');
    return params;
  }

  public parseFunDecl(sourceFile: string, composable: boolean): KFunDef | null {
    this.match('fun');
    // Optional generic `<T>`
    if (this.is('<')) this.skipBalanced('<', '>');

    if (this.cur().k !== 'id') return null;
    let first = this.next().v;
    let receiver: string | undefined;
    let name = first;

    // Optional receiver type: `fun ReceiverType<...>.methodName(...)`
    if (this.is('<')) this.skipBalanced('<', '>');
    if (this.match('.')) {
      receiver = first;
      if (this.cur().k !== 'id') return null;
      name = this.next().v;
    }

    const params = this.parseParamList();
    if (this.match(':')) {
      this.skipType();
    }
    // Optional `where ...` clause
    if (this.is('where')) {
      while (!this.eof() && !this.is('{') && !this.is('=')) this.next();
    }

    let body: KStmt[] = [];
    if (this.is('{')) {
      body = this.parseBlock();
    } else if (this.match('=')) {
      const expr = this.parseExpr();
      body = [{ k: 'return', value: expr }];
    }

    return {
      name,
      ...(receiver ? { receiver } : {}),
      composable,
      sourceFile,
      params,
      body,
    };
  }

  public parsePropDecl(sourceFile: string): KPropDef | null {
    if (!this.is('val') && !this.is('var')) return null;
    this.next();
    if (this.is('<')) this.skipBalanced('<', '>');

    if (this.cur().k !== 'id') return null;
    const first = this.next().v;
    let receiver: string | undefined;
    let name = first;

    if (this.is('<')) this.skipBalanced('<', '>');
    if (this.match('.')) {
      receiver = first;
      if (this.cur().k !== 'id') return null;
      name = this.next().v;
    }

    if (this.match(':')) {
      this.skipType();
    }

    let init: KExpr | undefined;
    let getter: KStmt[] | undefined;

    if (this.match('=')) {
      init = this.parseExpr();
    } else if (this.match('by')) {
      init = this.parseExpr();
    }

    // Check for custom getter `get() = ...` or `get() { ... }`
    while (this.is('@') || this.is('get') || this.is('set')) {
      const saved = this.pos;
      this.parseAnnotations();
      if (this.is('get') && this.is('(', 1)) {
        this.next();
        this.skipBalanced('(', ')');
        if (this.is('{')) {
          getter = this.parseBlock();
        } else if (this.match('=')) {
          getter = [{ k: 'return', value: this.parseExpr() }];
        }
      } else if (this.is('set') && this.is('(', 1)) {
        this.next();
        this.skipBalanced('(', ')');
        if (this.is('{')) this.skipBalanced('{', '}');
        else if (this.match('=')) this.parseExpr();
      } else {
        this.pos = saved;
        break;
      }
    }

    return {
      name,
      ...(receiver ? { receiver } : {}),
      sourceFile,
      ...(getter ? { getter } : {}),
      ...(init ? { init } : {}),
    };
  }
}

// ---------------------------------------------------------------------------
// 3. File-Level Scanner & Multi-File Module Compiler
// ---------------------------------------------------------------------------

interface ModuleAccumulator {
  activities: Record<string, KActivityDef>;
  composables: Record<string, KFunDef>;
  functions: Record<string, KFunDef>;
  extFunctions: Record<string, Record<string, KFunDef>>;
  properties: Record<string, KPropDef>;
  extProperties: Record<string, Record<string, KPropDef>>;
  enums: Record<string, KEnumDef>;
  dataClasses: Record<string, KDataClassDef>;
  objects: Record<string, KObjectDef>;
}

function registerFun(acc: ModuleAccumulator, fn: KFunDef): void {
  if (fn.receiver) {
    if (!acc.extFunctions[fn.receiver]) acc.extFunctions[fn.receiver] = {};
    acc.extFunctions[fn.receiver][fn.name] = fn;
    if (fn.composable && !acc.composables[fn.name]) {
      acc.composables[fn.name] = fn;
    }
    return;
  }
  if (fn.composable) {
    // Prefer non-private or longer composable if name collides across files
    const existing = acc.composables[fn.name];
    if (!existing || fn.body.length >= existing.body.length) {
      acc.composables[fn.name] = fn;
    }
  } else {
    const existing = acc.functions[fn.name];
    if (!existing || fn.body.length >= existing.body.length) {
      acc.functions[fn.name] = fn;
    }
  }
}

function registerProp(acc: ModuleAccumulator, prop: KPropDef): void {
  if (prop.receiver) {
    if (!acc.extProperties[prop.receiver]) acc.extProperties[prop.receiver] = {};
    acc.extProperties[prop.receiver][prop.name] = prop;
  } else {
    acc.properties[prop.name] = prop;
  }
}

/** Recursively search statements for a `setContent { ... }` call (used by `ComponentActivity`). */
function findSetContentBody(stmts: readonly KStmt[]): readonly KStmt[] | null {
  for (const s of stmts) {
    if (s.k === 'expr') {
      const found = findSetContentInExpr(s.expr);
      if (found) return found;
    } else if (s.k === 'if') {
      const a = findSetContentBody(s.thenB);
      if (a) return a;
      if (s.elseB) {
        const b = findSetContentBody(s.elseB);
        if (b) return b;
      }
    } else if (s.k === 'when') {
      for (const br of s.branches) {
        const a = findSetContentBody(br.body);
        if (a) return a;
      }
    }
  }
  return null;
}

function findSetContentInExpr(e: KExpr): readonly KStmt[] | null {
  if (e.k === 'call') {
    const isSetContent =
      (e.callee.k === 'ident' && e.callee.name === 'setContent') ||
      (e.callee.k === 'member' && e.callee.prop === 'setContent');
    if (isSetContent) {
      if (e.lambda) return e.lambda.body;
      for (const a of e.args) {
        if (a.value.k === 'lambda') return a.value.body;
      }
    }
    if (e.lambda) {
      const inside = findSetContentBody(e.lambda.body);
      if (inside) return inside;
    }
  }
  return null;
}

function parseContainerMembers(
  p: KotlinParser,
  sourceFile: string,
  ownerName: string,
  acc: ModuleAccumulator,
  objProps: Record<string, KPropDef>,
  objMethods: Record<string, KFunDef>,
  isActivity: boolean,
  activitySetContentOut: { body: readonly KStmt[] | null },
): void {
  if (!p.match('{')) return;
  while (!p.eof() && !p.is('}')) {
    if (p.match(';')) continue;
    const startPos = p.pos;
    const { composable } = p.parseAnnotations();
    let isData = false;
    let isEnum = false;
    let isSealed = false;
    let isCompanion = false;
    while (p.cur().k === 'id') {
      const kw = p.cur().v;
      if (MODIFIER_KEYWORDS.has(kw)) {
        p.next();
      } else if (kw === 'data') {
        isData = true;
        p.next();
      } else if (kw === 'enum') {
        isEnum = true;
        p.next();
      } else if (kw === 'sealed') {
        isSealed = true;
        p.next();
      } else if (kw === 'companion') {
        isCompanion = true;
        p.next();
      } else {
        break;
      }
    }

    if (p.is('fun')) {
      const fn = p.parseFunDecl(sourceFile, composable);
      if (fn) {
        objMethods[fn.name] = fn;
        if (isActivity) {
          const sc = findSetContentBody(fn.body);
          if (sc) activitySetContentOut.body = sc;
        }
        // Register member properties/methods as receiver extensions too so instance calls work!
        if (!acc.extFunctions[ownerName]) acc.extFunctions[ownerName] = {};
        acc.extFunctions[ownerName][fn.name] = fn;
        if (fn.composable) registerFun(acc, fn);
      }
    } else if (p.is('val') || p.is('var')) {
      const prop = p.parsePropDecl(sourceFile);
      if (prop) {
        objProps[prop.name] = prop;
        if (!acc.extProperties[ownerName]) acc.extProperties[ownerName] = {};
        acc.extProperties[ownerName][prop.name] = prop;
      }
    } else if (p.is('object')) {
      p.next();
      const subName = p.cur().k === 'id' && !p.is('{') && !p.is(':') ? p.next().v : isCompanion ? 'Companion' : 'Anon';
      if (p.match(':')) {
        while (!p.eof() && !p.is('{') && !p.is('}')) {
          if (p.cur().nl && !p.is(',', -1)) break;
          if (p.is('(')) p.skipBalanced('(', ')');
          else if (p.is('<')) p.skipBalanced('<', '>');
          else p.next();
        }
      }
      const subProps: Record<string, KPropDef> = {};
      const subMethods: Record<string, KFunDef> = {};
      const qualified = isCompanion ? ownerName : `${ownerName}.${subName}`;
      if (p.is('{')) {
        parseContainerMembers(p, sourceFile, qualified, acc, subProps, subMethods, false, { body: null });
      }
      if (isCompanion) {
        Object.assign(objProps, subProps);
        Object.assign(objMethods, subMethods);
      } else {
        const objDef: KObjectDef = { name: qualified, sourceFile, props: subProps, methods: subMethods };
        acc.objects[qualified] = objDef;
        if (!acc.objects[subName]) acc.objects[subName] = objDef;
        // Also expose as property on owner (`Route.Home`)
        objProps[subName] = {
          name: subName,
          sourceFile,
          init: { k: 'lit', v: qualified },
        };
      }
    } else if (p.is('class') || p.is('interface')) {
      parseClassOrInterfaceDecl(p, sourceFile, acc, isData, isEnum, isSealed, ownerName);
    } else if (p.is('init') && p.is('{', 1)) {
      p.next();
      p.skipBalanced('{', '}');
    } else if (p.is('constructor')) {
      p.next();
      if (p.is('(')) p.skipBalanced('(', ')');
      if (p.match(':')) {
        while (!p.eof() && !p.is('{') && !p.cur().nl) p.next();
      }
      if (p.is('{')) p.skipBalanced('{', '}');
    } else {
      if (p.pos === startPos && !p.eof() && !p.is('}')) p.next();
    }
  }
  p.match('}');
}

function parseClassOrInterfaceDecl(
  p: KotlinParser,
  sourceFile: string,
  acc: ModuleAccumulator,
  isData: boolean,
  isEnum: boolean,
  isSealed: boolean,
  parentPrefix?: string,
): void {
  const kind = p.next().v; // 'class' or 'interface'
  if (p.cur().k !== 'id') return;
  const shortName = p.next().v;
  const fullName = parentPrefix ? `${parentPrefix}.${shortName}` : shortName;
  if (p.is('<')) p.skipBalanced('<', '>');

  // Optional primary constructor modifiers/annotations
  p.parseAnnotations();
  while (p.cur().k === 'id' && (MODIFIER_KEYWORDS.has(p.cur().v) || p.cur().v === 'constructor')) {
    p.next();
  }

  const params = p.is('(') ? p.parseParamList() : [];

  // Supertypes `: ComponentActivity(), ...`
  let isActivity = false;
  if (p.match(':')) {
    while (!p.eof() && !p.is('{') && !p.is('}')) {
      if (p.cur().nl && !p.is(',', -1)) break;
      const tk = p.cur();
      if (tk.k === 'id' && tk.v.endsWith('Activity')) {
        isActivity = true;
      }
      if (p.is('(')) p.skipBalanced('(', ')');
      else if (p.is('<')) p.skipBalanced('<', '>');
      else p.next();
    }
  }
  if (p.is('where')) {
    while (!p.eof() && !p.is('{')) p.next();
  }

  if (isEnum && kind === 'class') {
    const entries: KEnumEntryDef[] = [];
    const enumProps: Record<string, KPropDef> = {};
    const enumMethods: Record<string, KFunDef> = {};
    if (p.match('{')) {
      let ordinal = 0;
      while (!p.eof() && !p.is('}') && !p.is(';')) {
        p.parseAnnotations();
        if (p.cur().k !== 'id') {
          if (!p.is('}') && !p.is(';')) p.next();
          continue;
        }
        const entryName = p.next().v;
        const args: KCallArg[] = [];
        if (p.is('(')) {
          p.next();
          while (!p.eof() && !p.is(')')) {
            let argName: string | undefined;
            if (p.cur().k === 'id' && p.is('=', 1)) {
              argName = p.next().v;
              p.next();
            }
            const value = p.parseExpr();
            args.push(argName ? { name: argName, value } : { value });
            if (!p.match(',')) break;
          }
          p.match(')');
        }
        if (p.is('{')) p.skipBalanced('{', '}');
        entries.push({ name: entryName, ordinal: ordinal++, args });
        p.match(',');
      }
      // Members after `;`
      if (p.match(';')) {
        // Parse remaining members up to closing `}`
        while (!p.eof() && !p.is('}')) {
          if (p.match(';')) continue;
          const before = p.pos;
          const { composable } = p.parseAnnotations();
          while (p.cur().k === 'id' && MODIFIER_KEYWORDS.has(p.cur().v)) p.next();
          if (p.is('val') || p.is('var')) {
            const prop = p.parsePropDecl(sourceFile);
            if (prop) {
              enumProps[prop.name] = prop;
              if (!acc.extProperties[shortName]) acc.extProperties[shortName] = {};
              acc.extProperties[shortName][prop.name] = prop;
            }
          } else if (p.is('fun')) {
            const fn = p.parseFunDecl(sourceFile, composable);
            if (fn) {
              enumMethods[fn.name] = fn;
              if (!acc.extFunctions[shortName]) acc.extFunctions[shortName] = {};
              acc.extFunctions[shortName][fn.name] = fn;
            }
          } else if (p.is('companion') || p.is('object')) {
            if (p.is('companion')) p.next();
            p.match('object');
            if (p.cur().k === 'id' && !p.is('{')) p.next();
            if (p.is('{')) {
              parseContainerMembers(p, sourceFile, shortName, acc, enumProps, enumMethods, false, { body: null });
            }
          } else if (p.pos === before) {
            p.next();
          }
        }
      }
      p.match('}');
    }
    acc.enums[shortName] = { name: shortName, sourceFile, params, entries };
    if (parentPrefix) acc.enums[fullName] = acc.enums[shortName];
    if (Object.keys(enumProps).length > 0 || Object.keys(enumMethods).length > 0) {
      acc.objects[shortName] = { name: shortName, sourceFile, props: enumProps, methods: enumMethods };
    }
    return;
  }

  if (isData || params.length > 0) {
    const dc: KDataClassDef = { name: shortName, sourceFile, params };
    acc.dataClasses[shortName] = dc;
    if (parentPrefix) acc.dataClasses[fullName] = { ...dc, name: fullName };
  }

  const clsProps: Record<string, KPropDef> = {};
  const clsMethods: Record<string, KFunDef> = {};
  const activitySC: { body: readonly KStmt[] | null } = { body: null };

  if (p.is('{')) {
    parseContainerMembers(p, sourceFile, shortName, acc, clsProps, clsMethods, isActivity, activitySC);
  }

  if (isSealed || Object.keys(clsProps).length > 0 || Object.keys(clsMethods).length > 0) {
    acc.objects[shortName] = {
      name: shortName,
      sourceFile,
      props: clsProps,
      methods: clsMethods,
    };
  }

  if (isActivity && activitySC.body) {
    acc.activities[shortName] = {
      className: shortName,
      sourceFile,
      isLauncher: false,
      setContent: activitySC.body,
    };
  }
}

function parseKotlinFile(file: KotlinSourceFile, acc: ModuleAccumulator): void {
  const toks = tokenizeKotlin(file.content);
  const p = new KotlinParser(toks);

  while (!p.eof()) {
    if (p.match(';')) continue;
    const startPos = p.pos;

    // Skip `package ...` and `import ...`
    if (p.is('package') || p.is('import')) {
      p.next();
      while (!p.eof() && !p.cur().nl && !p.is(';')) p.next();
      continue;
    }

    const { composable } = p.parseAnnotations();
    let isData = false;
    let isEnum = false;
    let isSealed = false;
    while (p.cur().k === 'id') {
      const kw = p.cur().v;
      if (MODIFIER_KEYWORDS.has(kw)) {
        p.next();
      } else if (kw === 'data') {
        isData = true;
        p.next();
      } else if (kw === 'enum') {
        isEnum = true;
        p.next();
      } else if (kw === 'sealed') {
        isSealed = true;
        p.next();
      } else {
        break;
      }
    }

    if (p.is('fun')) {
      const fn = p.parseFunDecl(file.path, composable);
      if (fn) registerFun(acc, fn);
    } else if (p.is('val') || p.is('var')) {
      const prop = p.parsePropDecl(file.path);
      if (prop) registerProp(acc, prop);
    } else if (p.is('object')) {
      p.next();
      if (p.cur().k === 'id') {
        const name = p.next().v;
        if (p.match(':')) {
          while (!p.eof() && !p.is('{') && !p.cur().nl) {
            if (p.is('(')) p.skipBalanced('(', ')');
            else p.next();
          }
        }
        const objProps: Record<string, KPropDef> = {};
        const objMethods: Record<string, KFunDef> = {};
        if (p.is('{')) {
          parseContainerMembers(p, file.path, name, acc, objProps, objMethods, false, { body: null });
        }
        acc.objects[name] = { name, sourceFile: file.path, props: objProps, methods: objMethods };
      }
    } else if (p.is('class') || p.is('interface')) {
      parseClassOrInterfaceDecl(p, file.path, acc, isData, isEnum, isSealed);
    } else if (p.is('typealias')) {
      while (!p.eof() && !p.cur().nl) p.next();
    } else {
      if (p.pos === startPos) p.next();
    }
  }
}

// ---------------------------------------------------------------------------
// 4. AndroidManifest.xml Launcher Detection & AST Counting
// ---------------------------------------------------------------------------

export function parseLauncherActivityFromManifest(manifestXml?: string): string | null {
  if (!manifestXml) return null;
  const actRe = /<activity\b([^>]*?)(?<!\/)>([\s\S]*?)<\/activity>/g;
  let m: RegExpExecArray | null;
  while ((m = actRe.exec(manifestXml)) !== null) {
    const attrs = m[1];
    const body = m[2];
    if (body.includes('android.intent.action.MAIN') && body.includes('android.intent.category.LAUNCHER')) {
      const nameM = /android:name="([^"]+)"/.exec(attrs);
      if (nameM) {
        const raw = nameM[1];
        const dotIdx = raw.lastIndexOf('.');
        return dotIdx >= 0 ? raw.slice(dotIdx + 1) : raw;
      }
    }
  }
  const aliasRe = /<activity-alias\b([^>]*?)(?<!\/)>([\s\S]*?)<\/activity-alias>/g;
  while ((m = aliasRe.exec(manifestXml)) !== null) {
    const attrs = m[1];
    const body = m[2];
    if (body.includes('android.intent.action.MAIN') && body.includes('android.intent.category.LAUNCHER')) {
      const targetM = /android:targetActivity="([^"]+)"/.exec(attrs);
      if (targetM) {
        const raw = targetM[1];
        const dotIdx = raw.lastIndexOf('.');
        return dotIdx >= 0 ? raw.slice(dotIdx + 1) : raw;
      }
    }
  }
  return null;
}

function countStmtNodes(stmts: readonly KStmt[]): number {
  let count = 0;
  for (const s of stmts) {
    count++;
    if (s.k === 'decl') count += countExprNodes(s.init);
    else if (s.k === 'assign') count += countExprNodes(s.target) + countExprNodes(s.value);
    else if (s.k === 'expr') count += countExprNodes(s.expr);
    else if (s.k === 'if') {
      count += countExprNodes(s.cond) + countStmtNodes(s.thenB) + (s.elseB ? countStmtNodes(s.elseB) : 0);
    } else if (s.k === 'when') {
      if (s.subj) count += countExprNodes(s.subj);
      for (const br of s.branches) {
        if (br.conds) for (const c of br.conds) count += countExprNodes(c);
        count += countStmtNodes(br.body);
      }
    } else if (s.k === 'for') {
      count += countExprNodes(s.iter) + countStmtNodes(s.body);
    } else if (s.k === 'return' && s.value) {
      count += countExprNodes(s.value);
    }
  }
  return count;
}

function countExprNodes(e: KExpr): number {
  switch (e.k) {
    case 'lit':
    case 'unit':
    case 'ident':
      return 1;
    case 'template':
      return 1 + e.parts.reduce((a, p) => a + countExprNodes(p), 0);
    case 'member':
      return 1 + countExprNodes(e.obj);
    case 'index':
      return 1 + countExprNodes(e.obj) + countExprNodes(e.idx);
    case 'unary':
      return 1 + countExprNodes(e.arg);
    case 'bin':
      return 1 + countExprNodes(e.l) + countExprNodes(e.r);
    case 'call':
      return (
        1 +
        countExprNodes(e.callee) +
        e.args.reduce((a, x) => a + countExprNodes(x.value), 0) +
        (e.lambda ? 1 + countStmtNodes(e.lambda.body) : 0)
      );
    case 'if':
      return 1 + countExprNodes(e.cond) + countStmtNodes(e.thenB) + (e.elseB ? countStmtNodes(e.elseB) : 0);
    case 'when':
      return (
        1 +
        (e.subj ? countExprNodes(e.subj) : 0) +
        e.branches.reduce(
          (a, b) =>
            a + (b.conds ? b.conds.reduce((x, c) => x + countExprNodes(c), 0) : 0) + countStmtNodes(b.body),
          0,
        )
      );
    case 'lambda':
      return 1 + countStmtNodes(e.body);
  }
}

function humanizeScreenLabel(rawName: string): string {
  return rawName
    .replace(/Activity$/, '')
    .replace(/Screen$/, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .trim() || rawName;
}

function toScreenId(rawName: string): string {
  return rawName
    .replace(/Activity$/, '')
    .replace(/Screen$/, '')
    .replace(/([a-z])([A-Z])/g, '$1_$2')
    .toLowerCase() || rawName.toLowerCase();
}

/**
 * Compile ANY set of Kotlin source files + optional AndroidManifest.xml + strings map
 * into a 100% universal, executable `UniversalComposeAppIR`.
 */
export function compileUniversalComposeApp(
  files: readonly KotlinSourceFile[],
  options: CompileAppOptions,
): UniversalComposeAppIR {
  const acc: ModuleAccumulator = {
    activities: {},
    composables: {},
    functions: {},
    extFunctions: {},
    properties: {},
    extProperties: {},
    enums: {},
    dataClasses: {},
    objects: {},
  };

  for (const f of files) {
    parseKotlinFile(f, acc);
  }

  // Mark launcher activity from AndroidManifest.xml
  const launcherClass = parseLauncherActivityFromManifest(options.manifestXml);
  for (const key of Object.keys(acc.activities)) {
    if (launcherClass && key === launcherClass) {
      acc.activities[key] = { ...acc.activities[key], isLauncher: true };
    }
  }

  // Auto-discover screens from compiled ComponentActivities + top-level Screen composables
  const screens: CompiledScreenEntry[] = [];
  const seenIds = new Set<string>();

  const sortedActivities = Object.values(acc.activities).sort((a, b) => {
    if (a.isLauncher !== b.isLauncher) return a.isLauncher ? -1 : 1;
    return a.className.localeCompare(b.className);
  });

  for (const act of sortedActivities) {
    const id = toScreenId(act.className);
    if (seenIds.has(id)) continue;
    seenIds.add(id);
    screens.push({
      id,
      label: humanizeScreenLabel(act.className),
      rootComposable: `@activity:${act.className}`,
      activityClass: act.className,
      sourceFile: act.sourceFile,
    });
  }

  // Also expose top-level `*Screen` composables (works even for single-activity NavHost apps or pure Compose snippets!)
  const screenComposables = Object.values(acc.composables).filter(
    (c) => /Screen$/.test(c.name) || /App$/.test(c.name),
  );
  for (const sc of screenComposables) {
    const id = toScreenId(sc.name);
    if (seenIds.has(id)) continue;
    seenIds.add(id);
    screens.push({
      id,
      label: humanizeScreenLabel(sc.name),
      rootComposable: sc.name,
      sourceFile: sc.sourceFile,
    });
  }

  // Fallback if an arbitrary repo has neither Activities nor *Screen composables: pick first @Composable
  if (screens.length === 0) {
    const first = Object.values(acc.composables)[0];
    if (first) {
      screens.push({
        id: toScreenId(first.name),
        label: humanizeScreenLabel(first.name),
        rootComposable: first.name,
        sourceFile: first.sourceFile,
      });
    }
  }

  let totalAstNodes = 0;
  for (const a of Object.values(acc.activities)) totalAstNodes += countStmtNodes(a.setContent);
  for (const c of Object.values(acc.composables)) totalAstNodes += countStmtNodes(c.body);
  for (const f of Object.values(acc.functions)) totalAstNodes += countStmtNodes(f.body);
  for (const m of Object.values(acc.extFunctions)) {
    for (const f of Object.values(m)) totalAstNodes += countStmtNodes(f.body);
  }
  for (const p of Object.values(acc.properties)) {
    if (p.init) totalAstNodes += countExprNodes(p.init);
    if (p.getter) totalAstNodes += countStmtNodes(p.getter);
  }
  for (const m of Object.values(acc.extProperties)) {
    for (const p of Object.values(m)) {
      if (p.init) totalAstNodes += countExprNodes(p.init);
      if (p.getter) totalAstNodes += countStmtNodes(p.getter);
    }
  }

  let displayName = options.appId;
  if (options.manifestXml) {
    const appTag = /<application\b([^>]*?)>/.exec(options.manifestXml);
    const labelM = appTag ? /android:label="([^"]+)"/.exec(appTag[1]) : null;
    if (labelM) {
      const raw = labelM[1];
      if (raw.startsWith('@string/')) {
        const key = raw.slice('@string/'.length);
        displayName = options.strings?.[key] ?? key;
      } else {
        displayName = raw;
      }
    }
  }

  return {
    appId: options.appId,
    displayName,
    repo: options.repo ?? options.appId,
    branch: options.branch ?? 'main',
    commit: options.commit ?? 'local',
    entryScreenId: screens[0]?.id ?? 'main',
    screens,
    activities: acc.activities,
    composables: acc.composables,
    functions: acc.functions,
    extFunctions: acc.extFunctions,
    properties: acc.properties,
    extProperties: acc.extProperties,
    enums: acc.enums,
    dataClasses: acc.dataClasses,
    objects: acc.objects,
    strings: options.strings ?? {},
    totalAstNodes,
    ktFilesCompiled: files.length,
  };
}
