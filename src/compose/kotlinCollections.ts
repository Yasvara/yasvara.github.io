/**
 * Universal Kotlin Collections (`List`, `Set`, `Map`) & `String` Standard Library
 * --------------------------------------------------------------------------------
 * Supports full structural equality (`kotlinStructuralEquals`) for `KMapVal` keys
 * (objects, data classes, enums, pairs, strings, numbers) so Kotlin `associateBy`,
 * `groupBy`, `mapOf`, `mutableMapOf`, `entries[pref]`, `sortedByDescending`,
 * `contains(q, ignoreCase = true)`, and `split(limit = N)` work identically to JVM Kotlin.
 */

import {
  boolVal,
  formatKotlinString,
  isCallable,
  isTagged,
  type KCallableVal,
  type KClosureVal,
  type KMapVal,
  type KPairVal,
  type KProxyVal,
  kMapDelete,
  kMapGet,
  kMapHas,
  kMapSet,
  kotlinStructuralEquals,
  numVal,
  strVal,
} from './runtimeTypes';

export interface CollectionEvalHost {
  invokeCallable: (fn: KCallableVal, args: unknown[], receiver?: unknown) => unknown;
  pushSlotFrame: (label: string) => void;
  popSlotFrame: () => void;
}

export function resolveMapMember(map: KMapVal, prop: string): unknown {
  if (prop === 'size') return map.entries.length;
  if (prop === 'keys') return map.entries.map(([k]) => k);
  if (prop === 'values') return map.entries.map(([, v]) => v);
  if (prop === 'entries') {
    return map.entries.map(([key, value]) => ({
      __k: 'obj',
      typeName: 'MapEntry',
      fields: { key, value },
    }));
  }
  return kMapGet(map, prop) ?? null;
}

export function invokeMapMethod(
  map: KMapVal,
  method: string,
  pos: unknown[],
  lambda: KClosureVal | undefined,
  host: CollectionEvalHost,
): { handled: boolean; value: unknown } {
  const fnArg: KCallableVal | undefined = isCallable(pos[0]) ? pos[0] : lambda;
  switch (method) {
    case 'isEmpty':
      return { handled: true, value: map.entries.length === 0 };
    case 'isNotEmpty':
      return { handled: true, value: map.entries.length > 0 };
    case 'get':
      return { handled: true, value: kMapGet(map, pos[0]) ?? null };
    case 'getOrDefault': {
      const v = kMapGet(map, pos[0]);
      return { handled: true, value: v !== undefined ? v : pos[1] };
    }
    case 'getOrElse': {
      const v = kMapGet(map, pos[0]);
      if (v !== undefined) return { handled: true, value: v };
      const fn = isCallable(pos[1]) ? pos[1] : lambda;
      return { handled: true, value: fn ? host.invokeCallable(fn, []) : null };
    }
    case 'getOrPut': {
      const existing = kMapGet(map, pos[0]);
      if (existing !== undefined) return { handled: true, value: existing };
      const fn = isCallable(pos[1]) ? pos[1] : lambda;
      const computed = fn ? host.invokeCallable(fn, []) : null;
      kMapSet(map, pos[0], computed);
      return { handled: true, value: computed };
    }
    case 'put': {
      const prev = kMapGet(map, pos[0]) ?? null;
      kMapSet(map, pos[0], pos[1]);
      return { handled: true, value: prev };
    }
    case 'remove':
      return { handled: true, value: kMapDelete(map, pos[0]) };
    case 'clear':
      map.entries.length = 0;
      return { handled: true, value: null };
    case 'containsKey':
      return { handled: true, value: kMapHas(map, pos[0]) };
    case 'containsValue':
      return { handled: true, value: map.entries.some(([, v]) => kotlinStructuralEquals(v, pos[0])) };
    case 'forEach':
      if (fnArg) {
        for (let i = 0; i < map.entries.length; i++) {
          const [k, v] = map.entries[i];
          host.pushSlotFrame(`mfe:${i}`);
          try {
            host.invokeCallable(fnArg, [{ __k: 'pair', first: k, second: v } satisfies KPairVal]);
          } finally {
            host.popSlotFrame();
          }
        }
      }
      return { handled: true, value: null };
    case 'map':
      if (!fnArg) return { handled: true, value: [] };
      return {
        handled: true,
        value: map.entries.map(([k, v]) =>
          host.invokeCallable(fnArg, [{ __k: 'pair', first: k, second: v } satisfies KPairVal]),
        ),
      };
    case 'filter':
    case 'filterValues': {
      const out: KMapVal = { __k: 'map', entries: [] };
      if (fnArg) {
        for (const [k, v] of map.entries) {
          const arg = method === 'filterValues' ? v : ({ __k: 'pair', first: k, second: v } satisfies KPairVal);
          if (boolVal(host.invokeCallable(fnArg, [arg]))) out.entries.push([k, v]);
        }
      }
      return { handled: true, value: out };
    }
    case 'toMap':
    case 'toMutableMap':
      return { handled: true, value: { __k: 'map', entries: map.entries.map(([k, v]) => [k, v]) } satisfies KMapVal };
    case 'plus': {
      const next: KMapVal = { __k: 'map', entries: map.entries.map(([k, v]) => [k, v]) };
      if (isTagged(pos[0], 'pair')) {
        const p = pos[0] as KPairVal;
        kMapSet(next, p.first, p.second);
      } else if (isTagged(pos[0], 'map')) {
        for (const [k, v] of (pos[0] as KMapVal).entries) kMapSet(next, k, v);
      }
      return { handled: true, value: next };
    }
    case 'minus': {
      const next: KMapVal = { __k: 'map', entries: map.entries.map(([k, v]) => [k, v]) };
      kMapDelete(next, pos[0]);
      return { handled: true, value: next };
    }
    default:
      return { handled: false, value: undefined };
  }
}

export function invokeArrayMethod(
  receiver: unknown[],
  method: string,
  pos: unknown[],
  named: Record<string, unknown>,
  lambda: KClosureVal | undefined,
  host: CollectionEvalHost,
): { handled: boolean; value: unknown } {
  const fnArg: KCallableVal | undefined = isCallable(pos[0]) ? pos[0] : lambda;
  switch (method) {
    case 'isEmpty':
      return { handled: true, value: receiver.length === 0 };
    case 'isNotEmpty':
      return { handled: true, value: receiver.length > 0 };
    case 'first':
      if (fnArg) return { handled: true, value: receiver.find((x) => boolVal(host.invokeCallable(fnArg, [x]))) ?? null };
      return { handled: true, value: receiver[0] ?? null };
    case 'firstOrNull':
    case 'find':
      if (fnArg) return { handled: true, value: receiver.find((x) => boolVal(host.invokeCallable(fnArg, [x]))) ?? null };
      return { handled: true, value: receiver[0] ?? null };
    case 'last':
    case 'lastOrNull':
      return { handled: true, value: receiver.length > 0 ? receiver[receiver.length - 1] : null };
    case 'take':
      return { handled: true, value: receiver.slice(0, Math.max(0, Math.trunc(numVal(pos[0])))) };
    case 'takeLast': {
      const n = Math.max(0, Math.trunc(numVal(pos[0])));
      return { handled: true, value: n === 0 ? [] : receiver.slice(-n) };
    }
    case 'drop':
      return { handled: true, value: receiver.slice(Math.max(0, Math.trunc(numVal(pos[0])))) };
    case 'reversed':
      return { handled: true, value: [...receiver].reverse() };
    case 'distinct':
      return {
        handled: true,
        value: receiver.filter((x, idx) => receiver.findIndex((y) => kotlinStructuralEquals(x, y)) === idx),
      };
    case 'distinctBy': {
      if (!fnArg) return { handled: true, value: [...receiver] };
      const seen: unknown[] = [];
      const out: unknown[] = [];
      for (const x of receiver) {
        const k = host.invokeCallable(fnArg, [x]);
        if (!seen.some((s) => kotlinStructuralEquals(s, k))) {
          seen.push(k);
          out.push(x);
        }
      }
      return { handled: true, value: out };
    }
    case 'filter':
      return { handled: true, value: fnArg ? receiver.filter((x) => boolVal(host.invokeCallable(fnArg, [x]))) : receiver };
    case 'filterNot':
      return { handled: true, value: fnArg ? receiver.filter((x) => !boolVal(host.invokeCallable(fnArg, [x]))) : receiver };
    case 'filterNotNull':
      return { handled: true, value: receiver.filter((x) => x !== null && x !== undefined) };
    case 'map':
      return { handled: true, value: fnArg ? receiver.map((x) => host.invokeCallable(fnArg, [x])) : receiver };
    case 'mapIndexed':
      return { handled: true, value: fnArg ? receiver.map((x, i) => host.invokeCallable(fnArg, [i, x])) : receiver };
    case 'mapNotNull':
      return {
        handled: true,
        value: fnArg
          ? receiver.map((x) => host.invokeCallable(fnArg, [x])).filter((v) => v !== null && v !== undefined)
          : receiver,
      };
    case 'flatMap':
      return {
        handled: true,
        value: fnArg
          ? receiver.flatMap((x) => {
              const r = host.invokeCallable(fnArg, [x]);
              return Array.isArray(r) ? r : [];
            })
          : receiver,
      };
    case 'forEach':
      if (fnArg) {
        for (let i = 0; i < receiver.length; i++) {
          host.pushSlotFrame(`fe:${i}`);
          try {
            host.invokeCallable(fnArg, [receiver[i]]);
          } finally {
            host.popSlotFrame();
          }
        }
      }
      return { handled: true, value: null };
    case 'forEachIndexed':
      if (fnArg) {
        for (let i = 0; i < receiver.length; i++) {
          host.pushSlotFrame(`fei:${i}`);
          try {
            host.invokeCallable(fnArg, [i, receiver[i]]);
          } finally {
            host.popSlotFrame();
          }
        }
      }
      return { handled: true, value: null };
    case 'chunked': {
      const n = Math.max(1, Math.trunc(numVal(pos[0], 2)));
      const out: unknown[][] = [];
      for (let i = 0; i < receiver.length; i += n) out.push(receiver.slice(i, i + n));
      return { handled: true, value: out };
    }
    case 'count':
      return {
        handled: true,
        value: fnArg ? receiver.filter((x) => boolVal(host.invokeCallable(fnArg, [x]))).length : receiver.length,
      };
    case 'sumOf':
      return {
        handled: true,
        value: fnArg
          ? receiver.reduce<number>((acc, x) => acc + numVal(host.invokeCallable(fnArg, [x])), 0)
          : receiver.reduce<number>((acc, x) => acc + numVal(x), 0),
      };
    case 'any':
      return { handled: true, value: fnArg ? receiver.some((x) => boolVal(host.invokeCallable(fnArg, [x]))) : receiver.length > 0 };
    case 'all':
      return { handled: true, value: fnArg ? receiver.every((x) => boolVal(host.invokeCallable(fnArg, [x]))) : true };
    case 'none':
      return { handled: true, value: fnArg ? !receiver.some((x) => boolVal(host.invokeCallable(fnArg, [x]))) : receiver.length === 0 };
    case 'contains':
      return { handled: true, value: receiver.some((x) => kotlinStructuralEquals(x, pos[0])) };
    case 'indexOf':
      return { handled: true, value: receiver.findIndex((x) => kotlinStructuralEquals(x, pos[0])) };
    case 'indexOfFirst':
      return {
        handled: true,
        value: fnArg ? receiver.findIndex((x) => boolVal(host.invokeCallable(fnArg, [x]))) : -1,
      };
    case 'joinToString': {
      const sep = strVal(named.separator ?? (isCallable(pos[0]) ? ', ' : pos[0] ?? ', '));
      const xform = lambda;
      return {
        handled: true,
        value: receiver.map((x) => (xform ? strVal(host.invokeCallable(xform, [x])) : strVal(x))).join(sep),
      };
    }
    case 'withIndex':
      return {
        handled: true,
        value: receiver.map((value, index) => ({ __k: 'obj', typeName: 'IndexedValue', fields: { index, value } })),
      };
    case 'sortedBy':
    case 'sortedByDescending': {
      if (!fnArg) return { handled: true, value: [...receiver] };
      const dir = method === 'sortedByDescending' ? -1 : 1;
      return {
        handled: true,
        value: [...receiver].sort((a, b) => {
          const ka = host.invokeCallable(fnArg, [a]);
          const kb = host.invokeCallable(fnArg, [b]);
          if (typeof ka === 'number' && typeof kb === 'number') return (ka - kb) * dir;
          return strVal(ka).localeCompare(strVal(kb)) * dir;
        }),
      };
    }
    case 'associateBy': {
      const map: KMapVal = { __k: 'map', entries: [] };
      const valTransform = isCallable(pos[1]) ? pos[1] : undefined;
      if (fnArg) {
        for (const x of receiver) {
          const key = host.invokeCallable(fnArg, [x]);
          const val = valTransform ? host.invokeCallable(valTransform, [x]) : x;
          kMapSet(map, key, val);
        }
      }
      return { handled: true, value: map };
    }
    case 'associate': {
      const map: KMapVal = { __k: 'map', entries: [] };
      if (fnArg) {
        for (const x of receiver) {
          const p = host.invokeCallable(fnArg, [x]);
          if (isTagged(p, 'pair')) kMapSet(map, (p as KPairVal).first, (p as KPairVal).second);
        }
      }
      return { handled: true, value: map };
    }
    case 'associateWith': {
      const map: KMapVal = { __k: 'map', entries: [] };
      if (fnArg) {
        for (const x of receiver) kMapSet(map, x, host.invokeCallable(fnArg, [x]));
      }
      return { handled: true, value: map };
    }
    case 'groupBy': {
      const map: KMapVal = { __k: 'map', entries: [] };
      if (fnArg) {
        for (const x of receiver) {
          const key = host.invokeCallable(fnArg, [x]);
          let bucket = kMapGet(map, key) as unknown[] | undefined;
          if (!bucket) {
            bucket = [];
            kMapSet(map, key, bucket);
          }
          bucket.push(x);
        }
      }
      return { handled: true, value: map };
    }
    case 'toList':
    case 'toMutableList':
      return { handled: true, value: [...receiver] };
    case 'toSet':
    case 'toMutableSet': {
      const s = receiver.filter((x, idx) => receiver.findIndex((y) => kotlinStructuralEquals(x, y)) === idx);
      (s as unknown as { __isSet?: boolean }).__isSet = true;
      return { handled: true, value: s };
    }
    case 'getOrNull':
      return { handled: true, value: receiver[Math.trunc(numVal(pos[0]))] ?? null };
    case 'plus':
      return { handled: true, value: Array.isArray(pos[0]) ? [...receiver, ...pos[0]] : [...receiver, pos[0]] };
    case 'minus':
      return {
        handled: true,
        value: Array.isArray(pos[0])
          ? receiver.filter((x) => !(pos[0] as unknown[]).some((y) => kotlinStructuralEquals(x, y)))
          : receiver.filter((x) => !kotlinStructuralEquals(x, pos[0])),
      };
    case 'add': {
      if ((receiver as unknown as { __isSet?: boolean }).__isSet) {
        if (receiver.some((x) => kotlinStructuralEquals(x, pos[0]))) {
          return { handled: true, value: false };
        }
      }
      receiver.push(pos[0]);
      return { handled: true, value: true };
    }
    case 'addAll':
      if (Array.isArray(pos[0])) receiver.push(...pos[0]);
      return { handled: true, value: true };
    case 'remove': {
      const idx = receiver.findIndex((x) => kotlinStructuralEquals(x, pos[0]));
      if (idx >= 0) {
        receiver.splice(idx, 1);
        return { handled: true, value: true };
      }
      return { handled: true, value: false };
    }
    case 'removeAt': {
      const idx = Math.trunc(numVal(pos[0]));
      return { handled: true, value: idx >= 0 && idx < receiver.length ? receiver.splice(idx, 1)[0] : null };
    }
    case 'removeLast':
    case 'removeLastOrNull':
      return { handled: true, value: receiver.length > 0 ? receiver.pop() : null };
    case 'clear':
      receiver.length = 0;
      return { handled: true, value: null };
    default:
      return { handled: false, value: undefined };
  }
}

export function invokeStringMethod(
  receiver: string,
  method: string,
  pos: unknown[],
  named: Record<string, unknown>,
  lambda: KClosureVal | undefined,
  host: CollectionEvalHost,
): { handled: boolean; value: unknown } {
  const ignoreCase = boolVal(named.ignoreCase ?? pos[1]);
  switch (method) {
    case 'isEmpty':
      return { handled: true, value: receiver.length === 0 };
    case 'isNotEmpty':
      return { handled: true, value: receiver.length > 0 };
    case 'isBlank':
      return { handled: true, value: receiver.trim().length === 0 };
    case 'isNotBlank':
      return { handled: true, value: receiver.trim().length > 0 };
    case 'trim':
      return { handled: true, value: receiver.trim() };
    case 'lowercase':
    case 'toLowerCase':
      return { handled: true, value: receiver.toLowerCase() };
    case 'uppercase':
    case 'toUpperCase':
      return { handled: true, value: receiver.toUpperCase() };
    case 'ifEmpty':
      return {
        handled: true,
        value: receiver.length === 0 && lambda ? host.invokeCallable(lambda, []) : receiver,
      };
    case 'ifBlank':
      return {
        handled: true,
        value: receiver.trim().length === 0 && lambda ? host.invokeCallable(lambda, []) : receiver,
      };
    case 'contains': {
      const needle = strVal(pos[0]);
      return {
        handled: true,
        value: ignoreCase ? receiver.toLowerCase().includes(needle.toLowerCase()) : receiver.includes(needle),
      };
    }
    case 'startsWith': {
      const prefix = strVal(pos[0]);
      return {
        handled: true,
        value: ignoreCase ? receiver.toLowerCase().startsWith(prefix.toLowerCase()) : receiver.startsWith(prefix),
      };
    }
    case 'endsWith': {
      const suffix = strVal(pos[0]);
      return {
        handled: true,
        value: ignoreCase ? receiver.toLowerCase().endsWith(suffix.toLowerCase()) : receiver.endsWith(suffix),
      };
    }
    case 'equals': {
      const other = strVal(pos[0]);
      return {
        handled: true,
        value: ignoreCase ? receiver.toLowerCase() === other.toLowerCase() : receiver === other,
      };
    }
    case 'substringBefore': {
      const d = strVal(pos[0]);
      const idx = receiver.indexOf(d);
      return { handled: true, value: idx === -1 ? (pos[1] !== undefined ? strVal(pos[1]) : receiver) : receiver.slice(0, idx) };
    }
    case 'substringAfter': {
      const d = strVal(pos[0]);
      const idx = receiver.indexOf(d);
      return {
        handled: true,
        value: idx === -1 ? (pos[1] !== undefined ? strVal(pos[1]) : receiver) : receiver.slice(idx + d.length),
      };
    }
    case 'substringBeforeLast': {
      const d = strVal(pos[0]);
      const idx = receiver.lastIndexOf(d);
      return { handled: true, value: idx === -1 ? (pos[1] !== undefined ? strVal(pos[1]) : receiver) : receiver.slice(0, idx) };
    }
    case 'substringAfterLast': {
      const d = strVal(pos[0]);
      const idx = receiver.lastIndexOf(d);
      return {
        handled: true,
        value: idx === -1 ? (pos[1] !== undefined ? strVal(pos[1]) : receiver) : receiver.slice(idx + d.length),
      };
    }
    case 'substring':
      return {
        handled: true,
        value:
          pos[1] !== undefined
            ? receiver.slice(Math.trunc(numVal(pos[0])), Math.trunc(numVal(pos[1])))
            : receiver.slice(Math.trunc(numVal(pos[0]))),
      };
    case 'replace': {
      if (isTagged(pos[0], 'proxy') && (pos[0] as KProxyVal).kind === 'Regex') {
        try {
          const re = new RegExp(strVal((pos[0] as KProxyVal).data.pattern), 'g');
          return { handled: true, value: receiver.replace(re, strVal(pos[1])) };
        } catch {
          return { handled: true, value: receiver };
        }
      }
      return { handled: true, value: receiver.split(strVal(pos[0])).join(strVal(pos[1])) };
    }
    case 'split': {
      const delim = strVal(pos[0]);
      const limit = Math.trunc(numVal(named.limit ?? pos[1], 0));
      if (limit > 1 && delim.length > 0) {
        const parts: string[] = [];
        let rem = receiver;
        for (let k = 0; k < limit - 1; k++) {
          const idx = rem.indexOf(delim);
          if (idx === -1) break;
          parts.push(rem.slice(0, idx));
          rem = rem.slice(idx + delim.length);
        }
        parts.push(rem);
        return { handled: true, value: parts };
      }
      return { handled: true, value: receiver.split(delim) };
    }
    case 'lines':
      return { handled: true, value: receiver.split(/\r?\n/) };
    case 'take':
      return { handled: true, value: receiver.slice(0, Math.max(0, Math.trunc(numVal(pos[0])))) };
    case 'takeLast': {
      const n = Math.max(0, Math.trunc(numVal(pos[0])));
      return { handled: true, value: n === 0 ? '' : receiver.slice(-n) };
    }
    case 'drop':
      return { handled: true, value: receiver.slice(Math.max(0, Math.trunc(numVal(pos[0])))) };
    case 'dropLast': {
      const n = Math.max(0, Math.trunc(numVal(pos[0])));
      return { handled: true, value: receiver.slice(0, Math.max(0, receiver.length - n)) };
    }
    case 'padStart':
      return { handled: true, value: receiver.padStart(Math.trunc(numVal(pos[0])), strVal(pos[1] ?? ' ')) };
    case 'toInt':
    case 'toLong':
      return { handled: true, value: Math.trunc(Number(receiver)) || 0 };
    case 'toIntOrNull':
    case 'toLongOrNull': {
      const trimmed = receiver.trim();
      if (!/^-?\d+$/.test(trimmed)) return { handled: true, value: null };
      const n = parseInt(trimmed, 10);
      return { handled: true, value: Number.isNaN(n) ? null : n };
    }
    case 'toFloat':
    case 'toDouble':
      return { handled: true, value: Number(receiver) || 0 };
    case 'toFloatOrNull':
    case 'toDoubleOrNull': {
      const n = Number(receiver);
      return { handled: true, value: Number.isFinite(n) && receiver.trim() !== '' ? n : null };
    }
    case 'format':
      return { handled: true, value: formatKotlinString(receiver, pos) };
    default:
      return { handled: false, value: undefined };
  }
}
