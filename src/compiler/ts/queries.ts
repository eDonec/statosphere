import { fileURLToPath } from "node:url";
import { ObjectFlags, type ObjectType, type Type, TypeFlags } from "typescript/sync";
import type { Session, TypeProperties } from "./session.ts";

export type { Type } from "typescript/sync";

export type Verdict = "yes" | "html" | "promise" | "no" | "unknown";
export type Shape = "string" | "number" | "boolean" | "general";

// `either` may hold a component or the name of an element.
export type TagKind = readonly string[] | "component" | "either" | "other";

export interface Queries {
  prime(types: readonly Type[]): void;
  tags(types: readonly Type[]): readonly TagKind[];
  // `property` accepts `undefined`, which JSON leaves out of an object.
  serialisable(type: Type, property?: boolean): Verdict;
  // The first part of a type that JSON cannot hold: where it is, and its type, or none where a type holds itself.
  obstacle(type: Type, property?: boolean): Obstacle | undefined;
  // Of a serialisable type: whether every value has about the same size as JSON, with no `string` and no array in it.
  bounded(type: Type): boolean;
  literals(type: Type): readonly string[] | undefined;
  // Whether the key is a number and the base an array, so that the read is of one item.
  picksItem(base: Type, key: Type): boolean;
  shape(type: Type): Shape;
  // The shape of what is left of a type without `undefined`.
  givenShape(type: Type): Shape;
  // The type of a property, which may then be asked about like a primed one.
  member(type: Type, name: string): Type | undefined;
  // Whether every value is a string, a number, a boolean, `null` or `undefined`.
  plain(type: Type): boolean;
  // Whether every value is a string or a number, so that it can name a row.
  names(type: Type, field?: string): boolean;
  // Whether some values are strings and the others numbers, and whether it may be nothing besides.
  mixed(type: Type): { empty: boolean } | undefined;
  // Whether it is a function, or a function that may be missing.
  callable(type: Type): boolean;
  // The other members of a type that has a function among them, without `undefined`.
  besidesFunctions(type: Type): readonly Type[] | undefined;
  // Whether a value of the type, or the member of it with this name, may be a function.
  mayCall(type: Type, member?: string): boolean;
  // Whether every value of the type, or its member with this name, is a function.
  mustCall(type: Type, member?: string): boolean;
  // Whether the type says nothing: `any`, or an error type.
  loose(type: Type): boolean;
  // `unknown`, or arrays of it.
  // With `generic`, of a type parameter too.
  open(type: Type, generic?: boolean): boolean;
  // A function that may be absent.
  maybeCallable(type: Type): boolean;
  // The same for a type that nothing has fetched yet.
  isFunction(type: Type): boolean;
  // Whether a method of that name changes the value: one of an array, a `Map`, a `Set` and the like, or any of a type that is not known.
  changedBy(type: Type, method: string): boolean;
  holdsHtml(type: Type): boolean;
  rendersHtml(type: Type): boolean;
}

export interface Obstacle {
  path: string;
  type: Type | undefined;
  // A function, or a type that says nothing of what the value is: `unknown`, `any` or a type parameter.
  kind?: "function" | "open";
}

interface Known {
  members: readonly Type[] | undefined;
  parts: readonly Type[] | undefined;
  elements: readonly Type[] | undefined;
  object: TypeProperties | undefined;
}

const nothing: Known = { members: undefined, parts: undefined, elements: undefined, object: undefined };
const deepest = 100;
const arrayChanges: ReadonlySet<string> = new Set(["push", "pop", "shift", "unshift", "splice", "sort", "reverse", "fill", "copyWithin"]);
const keyedChanges: ReadonlySet<string> = new Set(["set", "add", "append", "delete", "clear", "sort"]);
const accepted =
  TypeFlags.StringLike | TypeFlags.NumberLike | TypeFlags.BooleanLike | TypeFlags.Null | TypeFlags.EnumLike;
// What a page shows as text or not at all.
export const textLike = accepted | TypeFlags.Undefined | TypeFlags.Void | TypeFlags.BigIntLike;
const notComponent = TypeFlags.AnyOrUnknown | TypeFlags.StringLike | TypeFlags.Never | TypeFlags.Instantiable;
const rank: readonly Verdict[] = ["unknown", "html", "promise", "no", "yes"];
const htmlFile = fileURLToPath(new URL("../../../dist/render/html.d.ts", import.meta.url));

function pathKey(path: string): string {
  return path.replaceAll("\\", "/").toLowerCase();
}

function isLibraryFile(path: string): boolean {
  return /(^|\/)lib\.[^/]*\.d\.ts$/.test(pathKey(path));
}

// An object JSON cannot hold whatever its properties are. `Pick` and the like are declared in a library file, and what they make is plain.
function isForeign(type: ObjectType, { signatures, declaredIn }: TypeProperties): boolean {
  if (signatures !== 0 || (type.objectFlags & ObjectFlags.Class) !== 0) return true;
  return declaredIn !== undefined && isLibraryFile(declaredIn) && (type.objectFlags & ObjectFlags.Mapped) === 0;
}

export function createQueries(session: Session): Queries {
  const known = new Map<number, Known>();
  const verdicts = new Map<string, Verdict>();
  const endless = new Set<number>();
  const tagKinds = new Map<number, TagKind>();
  let generation = session.generation();
  let fetching = false;

  const current = (): void => {
    if (session.generation() === generation) return;
    generation = session.generation();
    known.clear();
    verdicts.clear();
    endless.clear();
    tagKinds.clear();
  };

  const about = (type: Type): Known => {
    const found = known.get(type.id);
    if (found !== undefined) return found;
    if (!fetching) throw new Error("A type was asked about before Queries.prime fetched it.");
    const members = session.unionMembers(type);
    const structured = members === undefined && (type.flags & TypeFlags.Object) !== 0;
    const elements = structured ? session.elementTypes(type) : undefined;
    const object = structured && elements === undefined ? session.properties(type) : undefined;
    const parts = session.intersectionMembers(type);
    const fetched = { members, parts, elements, object };
    known.set(type.id, fetched);
    return fetched;
  };

  const verdict = (type: Type, property: boolean): Verdict => {
    const key = `${type.id}${property ? "?" : ""}`;
    const kept = verdicts.get(key);
    if (kept !== undefined) return kept;
    const found = new Set<Verdict>();
    const around = new Set<number>();
    const seen = new Set<number>();
    const visitObject = (object: ObjectType): void => {
      const { elements, object: properties } = about(object);
      if (elements !== undefined) {
        for (const element of elements) visit(element, false);
        return;
      }
      const declaredIn = properties?.declaredIn === undefined ? undefined : pathKey(properties.declaredIn);
      if (properties !== undefined && declaredIn === pathKey(htmlFile)) found.add("html");
      else if (properties?.members.some((member) => member.name === "then") === true) found.add("promise");
      else if (properties === undefined || isForeign(object, properties)) found.add("no");
      else for (const inner of [...properties.members.map((member) => member.type), ...properties.indexed]) visit(inner, true);
    };
    const visit = (inner: Type, optional: boolean): void => {
      if ((inner.flags & TypeFlags.AnyOrUnknown) !== 0 || inner.isErrorType()) found.add("unknown");
      else if ((inner.flags & TypeFlags.Undefined) !== 0) found.add(optional ? "yes" : "no");
      else if ((inner.flags & TypeFlags.Union) !== 0) for (const member of about(inner).members ?? []) visit(member, optional);
      else if ((inner.flags & accepted) !== 0) found.add("yes");
      else if ((inner.flags & TypeFlags.Intersection) !== 0) for (const part of about(inner).parts ?? []) visit(part, optional);
      else if (!inner.isObjectType()) found.add("no");
      else if (around.has(inner.id) || around.size === deepest || endless.has(inner.id) || [...around].some((id) => endless.has(id))) {
        found.add("no");
        if (around.size === deepest) for (const id of around) endless.add(id);
      } else if (!seen.has(inner.id)) {
        seen.add(inner.id);
        around.add(inner.id);
        visitObject(inner);
        around.delete(inner.id);
      }
    };
    visit(type, property);
    const answer = rank.find((one) => found.has(one)) ?? "yes";
    verdicts.set(key, answer);
    return answer;
  };

  const kindOf = (type: Type): Pick<Obstacle, "kind"> => {
    if ((type.flags & (TypeFlags.AnyOrUnknown | TypeFlags.TypeParameter)) !== 0) return { kind: "open" };
    return callableType(type) ? { kind: "function" } : {};
  };

  const obstacleIn = (type: Type, property: boolean, path: string, around: readonly number[]): Obstacle | undefined => {
    if (verdict(type, property) === "yes") return undefined;
    if (around.includes(type.id) || endless.has(type.id)) return { path, type: undefined };
    const above = type.isObjectType() ? [...around, type.id] : around;
    const firstOf = (inner: readonly Type[], isProperty: boolean, pathOf: (index: number) => string): Obstacle | undefined => {
      const index = inner.findIndex((one) => verdict(one, isProperty) !== "yes");
      return index === -1 ? undefined : obstacleIn(inner[index] as Type, isProperty, pathOf(index), above);
    };
    const { members, parts, elements, object } = (type.flags & (TypeFlags.UnionOrIntersection | TypeFlags.Object)) === 0 ? nothing : about(type);
    const same = members ?? parts;
    if (same !== undefined) return firstOf(same, property, () => path);
    if (elements === undefined && (object === undefined || isForeign(type as ObjectType, object))) return { path, type, ...kindOf(type) };
    return (
      firstOf(elements ?? [], false, () => `${path}[]`) ??
      firstOf(object?.members.map((member) => member.type) ?? [], true, (index) => `${path}.${object?.members[index]?.name}`) ??
      firstOf(object?.indexed ?? [], true, () => `${path}[…]`)
    );
  };

  const noValue = TypeFlags.Undefined | TypeFlags.Null | TypeFlags.Void;

  const mayBeComponent = (member: Type): boolean => {
    if ((member.flags & notComponent) !== 0 || member.isErrorType()) return false;
    return (session.intersectionMembers(member) ?? []).every(mayBeComponent);
  };

  const literalsOf = (members: readonly Type[]): readonly string[] | undefined => {
    const names = members.flatMap((member) => (member.isStringLiteralType() ? [member.value] : []));
    return names.length === members.length ? [...new Set(names)].sort() : undefined;
  };

  const isOpen = (type: Type): boolean => (type.flags & TypeFlags.Instantiable) !== 0 || (session.intersectionMembers(type) ?? []).some(isOpen);

  const tagKind = (type: Type): TagKind => {
    const members = (session.unionMembers(type) ?? [type]).flatMap((member): readonly Type[] => {
      const [constraint] = isOpen(member) ? session.constraints([member]) : [];
      return constraint === undefined ? [member] : (session.unionMembers(constraint) ?? [constraint]);
    });
    const names = members.filter((member) => member.isStringLiteralType());
    const others = members.filter((member) => !member.isStringLiteralType());
    return literalsOf(members) ?? (!others.every(mayBeComponent) ? "other" : names.length === 0 ? "component" : others.some(({ flags }) => (flags & noValue) !== 0) ? "other" : "either");
  };

  const shapeOf = (type: Type): Shape => {
    if ((type.flags & TypeFlags.AnyOrUnknown) !== 0) return "general";
    if ((type.flags & TypeFlags.Union) !== 0) {
      const shapes = new Set((about(type).members ?? []).map(shapeOf));
      const [only] = shapes;
      return shapes.size === 1 && only !== undefined ? only : "general";
    }
    if ((type.flags & TypeFlags.StringLike) !== 0) return "string";
    if ((type.flags & TypeFlags.NumberLike) !== 0) return "number";
    if ((type.flags & TypeFlags.BooleanLike) !== 0) return "boolean";
    return "general";
  };

  const isName = (type: Type | undefined, field: string | undefined): boolean => {
    if (type === undefined) return false;
    const found = known.get(type.id);
    if ((type.flags & TypeFlags.Union) !== 0) return found?.members?.every((member) => isName(member, field)) ?? false;
    if (field !== undefined) return isName(found?.object?.members.find(({ name }) => name === field)?.type, undefined);
    return (type.flags & (TypeFlags.StringLike | TypeFlags.NumberLike)) !== 0;
  };

  const boundedType = (type: Type): boolean => {
    if ((type.flags & TypeFlags.Union) !== 0) return (about(type).members ?? []).every(boundedType);
    if ((type.flags & TypeFlags.Intersection) !== 0) return (about(type).parts ?? []).every(boundedType);
    if (!type.isObjectType()) return (type.flags & TypeFlags.StringLike) === 0 || type.isStringLiteralType();
    const { object } = about(type);
    return object !== undefined && object.indexed.length === 0 && object.members.every((member) => boundedType(member.type));
  };

  const plainType = (type: Type): boolean =>
    (type.flags & TypeFlags.Union) !== 0 ? (about(type).members ?? []).every(plainType) : (type.flags & (accepted | TypeFlags.Undefined)) !== 0;

  const callableType = (type: Type): boolean => {
    if ((type.flags & TypeFlags.Union) === 0) return type.isObjectType() && (about(type).object?.signatures ?? 0) > 0;
    const present = (about(type).members ?? []).filter(({ flags }) => (flags & (TypeFlags.Null | TypeFlags.Undefined)) === 0);
    return present.length > 0 && present.every(callableType);
  };

  const fetched = <T>(ask: () => T): T => {
    current();
    const before = fetching;
    fetching = true;
    try {
      return ask();
    } finally {
      fetching = before;
    }
  };

  const changedType = (type: Type, method: string): boolean => {
    if ((type.flags & TypeFlags.AnyOrUnknown) !== 0) return true;
    const { members, parts, elements, object } = about(type);
    if (members !== undefined) return members.some((member) => changedType(member, method));
    if (parts !== undefined) return parts.some((part) => changedType(part, method));
    if (elements !== undefined) return arrayChanges.has(method);
    const named = new Set(object?.members.map(({ name }) => name));
    if (named.has("BYTES_PER_ELEMENT")) return arrayChanges.has(method) || method === "set";
    if (named.has("setFullYear")) return method.startsWith("set");
    return named.has("has") && named.has("delete") && keyedChanges.has(method);
  };

  return {
    isFunction: (type) => fetched(() => callableType(type)),
    changedBy: (type, method) => fetched(() => changedType(type, method)),
    callable(type) {
      current();
      return callableType(type);
    },
    besidesFunctions(type) {
      current();
      const members = (type.flags & TypeFlags.Union) !== 0 ? (about(type).members ?? []) : [type];
      const others = members.filter((member) => !callableType(member));
      return others.length === members.length ? undefined : others.filter(({ flags }) => (flags & (TypeFlags.Undefined | TypeFlags.Void)) === 0);
    },
    open(type, generic = false) {
      current();
      const isOpen = (inner: Type): boolean => (inner.flags & TypeFlags.Unknown) !== 0 || (generic && inner.isTypeParameter());
      const isOpenArray = (inner: Type): boolean => (generic && inner.isTypeParameter()) || (inner.isObjectType() && ((element) => element !== undefined && isOpen(element))(about(inner).elements?.[0]) && about(inner).elements?.length === 1);
      if ((type.flags & TypeFlags.Union) === 0) return isOpen(type) || isOpenArray(type);
      const present = (about(type).members ?? []).filter(({ flags }) => (flags & (TypeFlags.Null | TypeFlags.Undefined)) === 0);
      return present.length > 0 && present.every(isOpenArray);
    },
    loose: (type) => (type.flags & TypeFlags.Any) !== 0,
    mayCall(type, name) {
      current();
      const may = (inner: Type): boolean => ((inner.flags & TypeFlags.Union) !== 0 ? (about(inner).members ?? []).some(may) : callableType(inner));
      if (name === undefined) return may(type);
      const every = (type.flags & TypeFlags.Union) !== 0 ? (about(type).members ?? []) : (type.flags & TypeFlags.Intersection) !== 0 ? (about(type).parts ?? []) : [type];
      return every.some((one) => one.isObjectType() && about(one).object?.members.some((member) => member.name === name && may(member.type)) === true);
    },
    mustCall(type, name) {
      current();
      const must = (inner: Type): boolean => ((inner.flags & TypeFlags.Union) !== 0 ? (about(inner).members ?? []).every(must) : callableType(inner));
      if (name === undefined) return must(type);
      const holds = (one: Type): boolean => one.isObjectType() && about(one).object?.members.some((member) => member.name === name && must(member.type)) === true;
      if ((type.flags & TypeFlags.Union) !== 0) return (about(type).members ?? []).every(holds);
      return (type.flags & TypeFlags.Intersection) !== 0 ? (about(type).parts ?? []).some(holds) : holds(type);
    },
    maybeCallable(type) {
      current();
      return callableType(type) && (about(type).members ?? []).some(({ flags }) => (flags & (TypeFlags.Null | TypeFlags.Undefined)) !== 0);
    },
    prime(types) {
      current();
      fetching = true;
      try {
        for (const type of types) verdict(type, false);
      } finally {
        fetching = false;
      }
    },
    tags(types) {
      current();
      const parameters = new Map(types.filter((type) => type.isTypeParameter() && !tagKinds.has(type.id)).map((type) => [type.id, type]));
      const constraints = session.constraints([...parameters.values()]);
      [...parameters.keys()].forEach((id, index) => {
        const constraint = constraints[index];
        tagKinds.set(id, constraint === undefined ? "other" : tagKind(constraint));
      });
      return types.map((type) => {
        const kind = tagKinds.get(type.id) ?? tagKind(type);
        tagKinds.set(type.id, kind);
        return kind;
      });
    },
    serialisable(type, property = false) {
      current();
      return verdict(type, property);
    },
    obstacle(type, property = false) {
      current();
      return obstacleIn(type, property, "", []);
    },
    bounded(type) {
      current();
      return boundedType(type);
    },
    literals(type) {
      current();
      return literalsOf((type.flags & TypeFlags.Union) === 0 ? [type] : (about(type).members ?? []));
    },
    picksItem(base, key) {
      current();
      const each = (type: Type): readonly Type[] => ((type.flags & TypeFlags.Union) === 0 ? [type] : (about(type).members ?? []));
      const arrays = each(base).filter((type) => (type.flags & (TypeFlags.Undefined | TypeFlags.Null)) === 0);
      return each(key).every((type) => (type.flags & TypeFlags.NumberLike) !== 0) && arrays.length > 0 && arrays.every((type) => type.isObjectType() && about(type).elements !== undefined);
    },
    shape(type) {
      current();
      return shapeOf(type);
    },
    givenShape(type) {
      current();
      const members = (type.flags & TypeFlags.Union) === 0 ? [type] : (about(type).members ?? []);
      const shapes = new Set(members.filter(({ flags }) => (flags & TypeFlags.Undefined) === 0).map(shapeOf));
      const [only] = shapes;
      return shapes.size === 1 && only !== undefined ? only : "general";
    },
    member(type, name) {
      const found = session.properties(type).members.find((member) => member.name === name)?.type;
      if (found !== undefined) this.prime([found]);
      return found;
    },
    plain(type) {
      current();
      return plainType(type);
    },
    mixed(type) {
      current();
      const members = (type.flags & TypeFlags.Union) === 0 ? [] : (about(type).members ?? []);
      const present = members.filter(({ flags }) => (flags & (TypeFlags.Null | TypeFlags.Undefined)) === 0);
      const shapes = new Set(present.map(shapeOf));
      return shapes.size === 2 && shapes.has("string") && shapes.has("number") ? { empty: present.length < members.length } : undefined;
    },
    names(type, field) {
      current();
      return isName(type, field);
    },
    holdsHtml(type) {
      current();
      return verdict(type, false) !== "yes";
    },
    rendersHtml(type) {
      current();
      return ["html", "unknown"].includes(verdict(type, false));
    },
  };
}
