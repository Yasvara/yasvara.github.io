/**
 * AndroidManifest.xml Launcher Detection, Screen Metadata & AST Node Counters
 * ---------------------------------------------------------------------------
 */

import type { KExpr, KStmt } from './composeIR.ts';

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

export function countStmtNodes(stmts: readonly KStmt[]): number {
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

export function countExprNodes(e: KExpr): number {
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
    case 'try':
      return (
        1 +
        countStmtNodes(e.tryB) +
        (e.catchB ? countStmtNodes(e.catchB) : 0) +
        (e.finallyB ? countStmtNodes(e.finallyB) : 0)
      );
    case 'return':
      return 1 + (e.value ? countExprNodes(e.value) : 0);
    case 'continue':
    case 'break':
      return 1;
    case 'lambda':
      return 1 + countStmtNodes(e.body);
  }
}

export function humanizeScreenLabel(rawName: string): string {
  return rawName
    .replace(/Activity$/, '')
    .replace(/Screen$/, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .trim() || rawName;
}

export function toScreenId(rawName: string): string {
  return rawName
    .replace(/Activity$/, '')
    .replace(/Screen$/, '')
    .replace(/([a-z])([A-Z])/g, '$1_$2')
    .toLowerCase() || rawName.toLowerCase();
}
