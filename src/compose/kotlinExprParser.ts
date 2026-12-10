/**
 * Kotlin Expression, Statement & Declaration Recursive-Descent Parser
 * -------------------------------------------------------------------
 * Extracted modular parser for Kotlin expressions, lambdas, templates,
 * statements, functions, and properties.
 */

import type {
  KCallArg,
  KExpr,
  KFunDef,
  KLambdaExpr,
  KParamDef,
  KPropDef,
  KStmt,
  KWhenBranch,
} from './composeIR.ts';

import {
  isIdentPart,
  isIdentStart,
  parseNumberLiteral,
  type Tok,
  tokenizeKotlin,
} from './kotlinLexer.ts';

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

export const MODIFIER_KEYWORDS = new Set([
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

export class KotlinParser {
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
      return t.flt ? { k: 'lit', v: parseNumberLiteral(t.v), float: true } : { k: 'lit', v: parseNumberLiteral(t.v) };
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
        const tryB = this.is('{') ? this.parseBlock() : [];
        let catchVar: string | undefined;
        let catchB: KStmt[] | undefined;
        let finallyB: KStmt[] | undefined;
        while (this.is('catch') || this.is('finally')) {
          if (this.match('catch')) {
            if (this.match('(')) {
              if (this.cur().k === 'id') {
                catchVar = this.next().v;
                if (this.match(':')) this.skipType();
              }
              while (!this.eof() && !this.is(')')) this.next();
              this.match(')');
            }
            const blk = this.is('{') ? this.parseBlock() : [];
            if (!catchB) catchB = blk;
          } else if (this.match('finally')) {
            finallyB = this.is('{') ? this.parseBlock() : [];
          }
        }
        return {
          k: 'try',
          tryB,
          ...(catchVar ? { catchVar } : {}),
          ...(catchB ? { catchB } : {}),
          ...(finallyB ? { finallyB } : {}),
        };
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
        if (!this.cur().nl && this.is('@')) {
          this.next();
          if (this.cur().k === 'id') this.next();
        }
        if (!this.cur().nl && !this.is('}') && !this.is(')') && !this.is(',') && !this.is(';')) {
          return { k: 'return', value: this.parseExpr() };
        }
        return { k: 'return' };
      }
      if (t.v === 'continue') {
        this.next();
        if (!this.cur().nl && this.is('@')) {
          this.next();
          if (this.cur().k === 'id') this.next();
        }
        return { k: 'continue' };
      }
      if (t.v === 'break') {
        this.next();
        if (!this.cur().nl && this.is('@')) {
          this.next();
          if (this.cur().k === 'id') this.next();
        }
        return { k: 'break' };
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

    // Local `fun` declaration inside a function/lambda block -> local closure variable
    if (this.is('fun') || this.is('data') || this.is('class') || this.is('private')) {
      const saved = this.pos;
      while (this.cur().k === 'id' && MODIFIER_KEYWORDS.has(this.cur().v)) this.next();
      if (this.is('fun')) {
        const fnDef = this.parseFunDecl('<local>', false);
        if (fnDef) {
          return {
            k: 'decl',
            mutable: false,
            names: [fnDef.name],
            init: {
              k: 'lambda',
              params: fnDef.params.map((p) => p.name),
              body: fnDef.body,
            },
          };
        }
        return { k: 'expr', expr: { k: 'lit', v: null } };
      }
      this.pos = saved;
    }

    // `val` / `var` declaration
    if (this.is('val') || this.is('var')) {
      const mutable = this.next().v === 'var';
      const names: string[] = [];
      let declTypeName: string | undefined;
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
        if (this.match(':')) {
          declTypeName = this.peekDeclaredTypeName();
          this.skipType();
        }
      }

      let byDelegate = false;
      let init: KExpr = { k: 'lit', v: null };
      if (this.match('by')) {
        byDelegate = true;
        init = this.parseExpr();
      } else if (this.match('=')) {
        init = this.parseExpr();
      }
      if (
        declTypeName &&
        !byDelegate &&
        init.k === 'call' &&
        init.callee.k === 'ident' &&
        /^[a-z]/.test(init.callee.name) &&
        !init.args.some((a) => a.name === '__typeArg')
      ) {
        init = {
          ...init,
          args: [...init.args, { name: '__typeArg', value: { k: 'lit', v: declTypeName } }],
        };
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
      if (!this.cur().nl && this.is('@')) {
        this.next();
        if (this.cur().k === 'id') this.next();
      }
      if (!this.cur().nl && !this.is('}') && !this.is(';')) {
        return { k: 'return', value: this.parseExpr() };
      }
      return { k: 'return' };
    }

    if (this.is('continue')) {
      this.next();
      if (!this.cur().nl && this.is('@')) {
        this.next();
        if (this.cur().k === 'id') this.next();
      }
      return { k: 'continue' };
    }

    if (this.is('break')) {
      this.next();
      if (!this.cur().nl && this.is('@')) {
        this.next();
        if (this.cur().k === 'id') this.next();
      }
      return { k: 'break' };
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
        (MODIFIER_KEYWORDS.has(this.cur().v) || this.cur().v === 'val' || this.cur().v === 'var') &&
        !this.is(':', 1) &&
        !this.is('=', 1) &&
        !this.is(',', 1) &&
        !this.is(')', 1)
      ) {
        this.next();
      }
      if (this.cur().k !== 'id') {
        if (!this.eof() && !this.is(')')) this.next();
        continue;
      }
      const name = this.next().v;
      let typeName: string | undefined;
      if (this.match(':')) {
        typeName = this.peekDeclaredTypeName();
        this.skipType();
      }
      let defaultExpr: KExpr | undefined;
      if (this.match('=')) {
        defaultExpr = this.parseExpr();
        if (
          typeName &&
          defaultExpr.k === 'call' &&
          defaultExpr.callee.k === 'ident' &&
          /^[a-z]/.test(defaultExpr.callee.name) &&
          !defaultExpr.args.some((a) => a.name === '__typeArg')
        ) {
          defaultExpr = {
            ...defaultExpr,
            args: [...defaultExpr.args, { name: '__typeArg', value: { k: 'lit', v: typeName } }],
          };
        }
      }
      params.push(defaultExpr ? { name, defaultExpr } : { name });
      if (!this.match(',')) break;
    }
    this.match(')');
    return params;
  }

  private peekDeclaredTypeName(): string | undefined {
    let off = 0;
    while (this.cur(off).v === '@') {
      off++;
      if (this.cur(off).k === 'id') off++;
      if (this.cur(off).v === '(') {
        let depth = 1;
        off++;
        while (off < 64 && depth > 0) {
          const v = this.cur(off).v;
          if (v === '(') depth++;
          else if (v === ')') depth--;
          off++;
        }
      }
    }
    const t = this.cur(off);
    if (t.k !== 'id' || !/^[A-Z]/.test(t.v)) return undefined;
    let tn = t.v;
    while (this.cur(off + 1).v === '.' && this.cur(off + 2).k === 'id') {
      off += 2;
      tn = this.cur(off).v;
    }
    if (
      tn === 'Int' ||
      tn === 'Long' ||
      tn === 'Float' ||
      tn === 'Double' ||
      tn === 'Boolean' ||
      tn === 'String' ||
      tn === 'Char' ||
      tn === 'Byte' ||
      tn === 'Short' ||
      tn === 'Unit' ||
      tn === 'Any' ||
      tn === 'Modifier' ||
      tn === 'Color' ||
      tn === 'Dp' ||
      tn === 'List' ||
      tn === 'Set' ||
      tn === 'Map' ||
      tn === 'MutableList' ||
      tn === 'MutableSet' ||
      tn === 'MutableMap'
    ) {
      return undefined;
    }
    return tn;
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
