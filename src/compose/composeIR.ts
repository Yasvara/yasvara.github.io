/**
 * Universal Kotlin + Jetpack Compose Intermediate Representation (IR)
 * -------------------------------------------------------------------
 * 100% app-agnostic! Contains ZERO references to Laras, Pentas, or any
 * specific app's screens, enums, or composables. Any Android Jetpack Compose
 * repository compiles cleanly into `UniversalComposeAppIR` and runs on
 * `UniversalComposeVM` (`ComposeIRRuntime.ts`).
 */

// ---------------------------------------------------------------------------
// 1. Universal Kotlin Expression AST (`KExpr`)
// ---------------------------------------------------------------------------

export interface KCallArg {
  readonly name?: string;
  readonly value: KExpr;
}

export interface KWhenBranch {
  readonly conds: readonly KExpr[] | null; // null => `else`
  readonly body: readonly KStmt[];
}

export type KExpr =
  | { readonly k: 'lit'; readonly v: string | number | boolean | null; readonly float?: boolean }
  | { readonly k: 'unit'; readonly v: number; readonly u: 'dp' | 'sp' }
  | { readonly k: 'ident'; readonly name: string }
  | { readonly k: 'template'; readonly parts: readonly KExpr[] }
  | { readonly k: 'member'; readonly obj: KExpr; readonly prop: string; readonly safe?: boolean }
  | { readonly k: 'index'; readonly obj: KExpr; readonly idx: KExpr }
  | { readonly k: 'unary'; readonly op: '!' | '-' | '+'; readonly arg: KExpr }
  | { readonly k: 'bin'; readonly op: string; readonly l: KExpr; readonly r: KExpr }
  | {
      readonly k: 'call';
      readonly callee: KExpr;
      readonly args: readonly KCallArg[];
      readonly lambda?: KLambdaExpr;
    }
  | { readonly k: 'if'; readonly cond: KExpr; readonly thenB: readonly KStmt[]; readonly elseB?: readonly KStmt[] }
  | { readonly k: 'when'; readonly subj?: KExpr; readonly branches: readonly KWhenBranch[] }
  | {
      readonly k: 'try';
      readonly tryB: readonly KStmt[];
      readonly catchVar?: string;
      readonly catchB?: readonly KStmt[];
      readonly finallyB?: readonly KStmt[];
    }
  | { readonly k: 'return'; readonly value?: KExpr }
  | { readonly k: 'continue' }
  | { readonly k: 'break' }
  | KLambdaExpr;

export interface KLambdaExpr {
  readonly k: 'lambda';
  readonly params: readonly string[];
  readonly body: readonly KStmt[];
}

// ---------------------------------------------------------------------------
// 2. Universal Kotlin Statement AST (`KStmt`)
// ---------------------------------------------------------------------------

export type KStmt =
  | {
      readonly k: 'decl';
      readonly mutable: boolean;
      readonly names: readonly string[]; // supports `val x = ...` & destructuring `val (a, b) = ...`
      readonly byDelegate?: boolean;
      readonly init: KExpr;
    }
  | { readonly k: 'assign'; readonly target: KExpr; readonly op: '=' | '+=' | '-='; readonly value: KExpr }
  | { readonly k: 'expr'; readonly expr: KExpr }
  | { readonly k: 'if'; readonly cond: KExpr; readonly thenB: readonly KStmt[]; readonly elseB?: readonly KStmt[] }
  | { readonly k: 'when'; readonly subj?: KExpr; readonly branches: readonly KWhenBranch[] }
  | { readonly k: 'for'; readonly itemVar: string; readonly iter: KExpr; readonly body: readonly KStmt[] }
  | { readonly k: 'return'; readonly value?: KExpr }
  | { readonly k: 'continue' }
  | { readonly k: 'break' };

// ---------------------------------------------------------------------------
// 3. Universal Kotlin Module Declarations (Auto-Discovered from ANY Repo)
// ---------------------------------------------------------------------------

export interface KParamDef {
  readonly name: string;
  readonly typeName?: string;
  readonly defaultExpr?: KExpr;
}

export interface KFunDef {
  readonly name: string;
  readonly receiver?: string;
  readonly composable: boolean;
  readonly sourceFile: string;
  readonly params: readonly KParamDef[];
  readonly body: readonly KStmt[];
}

export interface KPropDef {
  readonly name: string;
  readonly receiver?: string;
  readonly sourceFile: string;
  readonly getter?: readonly KStmt[];
  readonly init?: KExpr;
}

export interface KEnumEntryDef {
  readonly name: string;
  readonly ordinal: number;
  readonly args: readonly KCallArg[];
}

export interface KEnumDef {
  readonly name: string;
  readonly sourceFile: string;
  readonly params: readonly KParamDef[];
  readonly entries: readonly KEnumEntryDef[];
}

export interface KDataClassDef {
  readonly name: string;
  readonly sourceFile: string;
  readonly params: readonly KParamDef[];
  readonly supertypes?: readonly string[];
}

export interface KObjectDef {
  readonly name: string;
  readonly sourceFile: string;
  readonly props: Readonly<Record<string, KPropDef>>;
  readonly methods: Readonly<Record<string, KFunDef>>;
  readonly supertypes?: readonly string[];
}

export interface KActivityDef {
  readonly className: string;
  readonly sourceFile: string;
  readonly isLauncher: boolean;
  readonly isOverlay?: boolean;
  readonly setContent: readonly KStmt[];
}

export interface CompiledVectorPath {
  readonly d: string;
  readonly fill?: string;
  readonly stroke?: string;
  readonly strokeWidth?: number;
  readonly alpha?: number;
  readonly strokeAlpha?: number;
  readonly fillRule?: 'evenodd' | 'nonzero';
  readonly strokeCap?: 'round' | 'butt' | 'square';
  readonly strokeJoin?: 'round' | 'bevel' | 'miter';
}

export interface CompiledVectorDrawable {
  readonly viewportW: number;
  readonly viewportH: number;
  readonly paths: readonly CompiledVectorPath[];
}

export interface CompiledScreenEntry {
  readonly id: string;
  readonly label: string;
  readonly rootComposable: string;
  readonly activityClass?: string;
  readonly sourceFile: string;
}

export interface UniversalComposeAppIR {
  readonly appId: string;
  readonly displayName: string;
  readonly repo: string;
  readonly branch: string;
  readonly commit: string;
  readonly entryScreenId: string;
  readonly screens: readonly CompiledScreenEntry[];
  readonly activities: Readonly<Record<string, KActivityDef>>;
  readonly composables: Readonly<Record<string, KFunDef>>;
  readonly functions: Readonly<Record<string, KFunDef>>;
  readonly extFunctions: Readonly<Record<string, Readonly<Record<string, KFunDef>>>>; // receiver -> name -> def
  readonly properties: Readonly<Record<string, KPropDef>>;
  readonly extProperties: Readonly<Record<string, Readonly<Record<string, KPropDef>>>>; // receiver -> name -> def
  readonly scopedComposables?: Readonly<Record<string, Readonly<Record<string, KFunDef>>>>; // sourceFile -> name -> def
  readonly scopedFunctions?: Readonly<Record<string, Readonly<Record<string, KFunDef>>>>; // sourceFile -> name -> def
  readonly scopedProperties?: Readonly<Record<string, Readonly<Record<string, KPropDef>>>>; // sourceFile -> name -> def
  readonly enums: Readonly<Record<string, KEnumDef>>;
  readonly dataClasses: Readonly<Record<string, KDataClassDef>>;
  readonly objects: Readonly<Record<string, KObjectDef>>;
  readonly strings: Readonly<Record<string, string>>;
  readonly totalAstNodes: number;
  readonly ktFilesCompiled: number;
}

export interface CompiledComposeBundle {
  readonly schemaVersion: number;
  readonly compiledAt: string;
  readonly engine: string;
  readonly ktFilesScanned: number;
  readonly totalComposables: number;
  readonly totalAstNodes: number;
  readonly totalStrings: number;
  readonly totalVectors: number;
  readonly apps: readonly UniversalComposeAppIR[];
  readonly vectors: Readonly<Record<string, CompiledVectorDrawable>>;
}
