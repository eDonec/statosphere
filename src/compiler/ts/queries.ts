import { fileURLToPath } from "node:url";
import { ObjectFlags, type ObjectType, type Type, TypeFlags } from "typescript/sync";
import type { Session, TypeProperties } from "./session.ts";

export type { Type } from "typescript/sync";

export type Verdict = "yes" | "html" | "promise" | "no" | "unknown";
export type Shape = "string" | "number" | "boolean" | "general";

export type TagKind = readonly string[] | "component" | "other";

export interface Queries {
  prime(types: readonly Type[]): void;
  tags(types: readonly Type[]): readonly TagKind[];
  // `property` accepts `undefined`, which JSON leaves out of an object.
  serialisable(type: Type, property?: boolean): Verdict;
  // The first part of a type that JSON cannot hold: where it is, and its type, or none for an array or object below the third level.
  obstacle(type: Type, property?: boolean): Obstacle | undefined;
  // Of a serialisable type: whether every value has about the same size as JSON, with no `string` and no array in it.
  bounded(type: Type): boolean;
  literals(type: Type): readonly string[] | undefined;
  // Whether the key is a number and the base an array, so that the read is of one item.
  picksItem(base: Type, key: Type): boolean;
  shape(type: Type): Shape;
  // The shape of what is left of a type without `undefined`.
  givenShape(type: Type): Shape;
  // Whether a value of it may be `null` or `undefined`, or anything.
  absent(type: Type): boolean;
  // The type of a property, which may then be asked about like a primed one.
  member(type: Type, name: string): Type | undefined;
  // Whether every value is a string, a number, a boolean, `null` or `undefined`.
  plain(type: Type): boolean;
  // Whether every value is a string or a number, so that it can name a row.
  names(type: Type, field?: string): boolean;
  holdsHtml(type: Type): boolean;
  rendersHtml(type: Type): boolean;
}

export interface Obstacle {
  path: string;
  type: Type | undefined;
}

interface Known {
  members: readonly Type[] | undefined;
  parts: readonly Type[] | undefined;
  elements: readonly Type[] | undefined;
  object: TypeProperties | undefined;
}

const nothing: Known = { members: undefined, parts: undefined, elements: undefined, object: undefined };
const maxDepth = 6;
const accepted =
  TypeFlags.StringLike | TypeFlags.NumberLike | TypeFlags.BooleanLike | TypeFlags.Null | TypeFlags.EnumLike;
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

function worst(verdicts: readonly Verdict[]): Verdict {
  return rank.find((verdict) => verdicts.includes(verdict)) ?? "yes";
}

export function createQueries(session: Session): Queries {
  const known = new Map<number, Known>();
  const tagKinds = new Map<number, TagKind>();
  let generation = session.generation();
  let fetching = false;

  const current = (): void => {
    if (session.generation() === generation) return;
    generation = session.generation();
    known.clear();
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

  const verdict = (type: Type, depth: number, property: boolean): Verdict => {
    if ((type.flags & TypeFlags.AnyOrUnknown) !== 0 || type.isErrorType()) return "unknown";
    if ((type.flags & TypeFlags.Undefined) !== 0) return property ? "yes" : "no";
    if ((type.flags & TypeFlags.Union) !== 0) {
      return worst((about(type).members ?? []).map((member) => verdict(member, depth, property)));
    }
    if ((type.flags & accepted) !== 0) return "yes";
    if ((type.flags & TypeFlags.Intersection) !== 0) return worst((about(type).parts ?? []).map((part) => verdict(part, depth, property)));
    if (!type.isObjectType()) return "no";
    const { elements, object } = about(type);
    if (elements !== undefined) {
      if (depth === maxDepth) return "no";
      return worst(elements.map((element) => verdict(element, depth + 1, false)));
    }
    if (object === undefined) return "no";
    const declaredIn = object.declaredIn === undefined ? undefined : pathKey(object.declaredIn);
    if (declaredIn === pathKey(htmlFile)) return "html";
    if (object.members.some((member) => member.name === "then")) return "promise";
    if (isForeign(type, object)) return "no";
    if (depth === maxDepth) return "no";
    return worst([...object.members.map((member) => verdict(member.type, depth + 1, true)), ...object.indexed.map((value) => verdict(value, depth + 1, true))]);
  };

  const obstacleIn = (type: Type, depth: number, property: boolean, path: string): Obstacle | undefined => {
    if (verdict(type, depth, property) === "yes") return undefined;
    const firstOf = (inner: readonly Type[], below: number, isProperty: boolean, pathOf: (index: number) => string): Obstacle | undefined => {
      const index = inner.findIndex((one) => verdict(one, below, isProperty) !== "yes");
      return index === -1 ? undefined : obstacleIn(inner[index] as Type, below, isProperty, pathOf(index));
    };
    const { members, parts, elements, object } = (type.flags & (TypeFlags.UnionOrIntersection | TypeFlags.Object)) === 0 ? nothing : about(type);
    const same = members ?? parts;
    if (same !== undefined) return firstOf(same, depth, property, () => path);
    if (elements === undefined && (object === undefined || isForeign(type as ObjectType, object))) return { path, type };
    if (depth === maxDepth) return { path, type: undefined };
    return (
      firstOf(elements ?? [], depth + 1, false, () => `${path}[]`) ??
      firstOf(object?.members.map((member) => member.type) ?? [], depth + 1, true, (index) => `${path}.${object?.members[index]?.name}`) ??
      firstOf(object?.indexed ?? [], depth + 1, true, () => `${path}[…]`)
    );
  };

  const mayBeComponent = (member: Type): boolean => {
    if ((member.flags & notComponent) !== 0 || member.isErrorType()) return false;
    return (session.intersectionMembers(member) ?? []).every(mayBeComponent);
  };

  const literalsOf = (members: readonly Type[]): readonly string[] | undefined => {
    const names = members.flatMap((member) => (member.isStringLiteralType() ? [member.value] : []));
    return names.length === members.length ? [...new Set(names)].sort() : undefined;
  };

  const tagKind = (type: Type): TagKind => {
    const members = session.unionMembers(type) ?? [type];
    return literalsOf(members) ?? (members.every(mayBeComponent) ? "component" : "other");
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

  const boundedType = (type: Type, depth: number): boolean => {
    if ((type.flags & TypeFlags.Union) !== 0) return (about(type).members ?? []).every((member) => boundedType(member, depth));
    if ((type.flags & TypeFlags.Intersection) !== 0) return (about(type).parts ?? []).every((part) => boundedType(part, depth));
    if (!type.isObjectType()) return (type.flags & TypeFlags.StringLike) === 0 || type.isStringLiteralType();
    const { object } = about(type);
    return object !== undefined && depth < maxDepth && object.indexed.length === 0 && object.members.every((member) => boundedType(member.type, depth + 1));
  };

  const plainType = (type: Type): boolean =>
    (type.flags & TypeFlags.Union) !== 0 ? (about(type).members ?? []).every(plainType) : (type.flags & (accepted | TypeFlags.Undefined)) !== 0;

  return {
    prime(types) {
      current();
      fetching = true;
      try {
        for (const type of types) verdict(type, 0, false);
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
      return verdict(type, 0, property);
    },
    obstacle(type, property = false) {
      current();
      return obstacleIn(type, 0, property, "");
    },
    bounded(type) {
      current();
      return boundedType(type, 0);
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
    absent(type) {
      current();
      const isAbsent = ({ flags }: Type): boolean => (flags & (TypeFlags.AnyOrUnknown | TypeFlags.Undefined | TypeFlags.Null)) !== 0;
      return isAbsent(type) || ((type.flags & TypeFlags.Union) !== 0 && (about(type).members ?? []).some(isAbsent));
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
    names(type, field) {
      current();
      return isName(type, field);
    },
    holdsHtml(type) {
      current();
      return verdict(type, 0, false) !== "yes";
    },
    rendersHtml(type) {
      current();
      return ["html", "unknown"].includes(verdict(type, 0, false));
    },
  };
}
