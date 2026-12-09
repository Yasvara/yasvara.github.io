/**
 * Universal Zero-Hardcoded Kotlin + Jetpack Compose Compiler
 * ----------------------------------------------------------
 * Modularized into:
 * - `kotlinLexer.ts`          — Universal Kotlin tokenizer
 * - `kotlinExprParser.ts`     — Recursive-descent expression/statement/decl parser
 * - `kotlinResourceParser.ts` — AndroidManifest.xml launcher & AST stat helpers
 * - `kotlinCompiler.ts`       — File-level scanner & multi-file module compiler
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
  KObjectDef,
  KPropDef,
  KStmt,
  UniversalComposeAppIR,
} from './composeIR.ts';

import { tokenizeKotlin } from './kotlinLexer.ts';
import { KotlinParser, MODIFIER_KEYWORDS } from './kotlinExprParser.ts';
import {
  countExprNodes,
  countStmtNodes,
  humanizeScreenLabel,
  parseLauncherActivityFromManifest,
  toScreenId,
} from './kotlinResourceParser.ts';

export { parseLauncherActivityFromManifest };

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

interface ModuleAccumulator {
  activities: Record<string, KActivityDef>;
  composables: Record<string, KFunDef>;
  functions: Record<string, KFunDef>;
  extFunctions: Record<string, Record<string, KFunDef>>;
  properties: Record<string, KPropDef>;
  extProperties: Record<string, Record<string, KPropDef>>;
  scopedComposables: Record<string, Record<string, KFunDef>>;
  scopedFunctions: Record<string, Record<string, KFunDef>>;
  scopedProperties: Record<string, Record<string, KPropDef>>;
  enums: Record<string, KEnumDef>;
  dataClasses: Record<string, KDataClassDef>;
  objects: Record<string, KObjectDef>;
}

function recordScoped<T extends { readonly sourceFile?: string; readonly name: string }>(
  scoped: Record<string, Record<string, T>>,
  item: T,
): void {
  if (!item.sourceFile) return;
  if (!scoped[item.sourceFile]) scoped[item.sourceFile] = {};
  scoped[item.sourceFile][item.name] = item;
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
    const existing = acc.composables[fn.name];
    if (existing && existing.sourceFile !== fn.sourceFile) {
      recordScoped(acc.scopedComposables, existing);
      recordScoped(acc.scopedComposables, fn);
    }
    if (!existing || fn.body.length >= existing.body.length) {
      acc.composables[fn.name] = fn;
    }
  } else {
    const existing = acc.functions[fn.name];
    if (existing && existing.sourceFile !== fn.sourceFile) {
      recordScoped(acc.scopedFunctions, existing);
      recordScoped(acc.scopedFunctions, fn);
    }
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
    const existing = acc.properties[prop.name];
    if (existing && existing.sourceFile !== prop.sourceFile) {
      recordScoped(acc.scopedProperties, existing);
      recordScoped(acc.scopedProperties, prop);
    }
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
    scopedComposables: {},
    scopedFunctions: {},
    scopedProperties: {},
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
    scopedComposables: acc.scopedComposables,
    scopedFunctions: acc.scopedFunctions,
    scopedProperties: acc.scopedProperties,
    enums: acc.enums,
    dataClasses: acc.dataClasses,
    objects: acc.objects,
    strings: options.strings ?? {},
    totalAstNodes,
    ktFilesCompiled: files.length,
  };
}

