import assert from "node:assert/strict";
import { after, test } from "node:test";
import { openEmitter } from "./helpers/emit.ts";
import { removeSite } from "./helpers/site.ts";

const name = "changed-at-load";
const own = (read: string, more = ""): string => `export function Own() {\n  let n = $state(0);\n  ${more}\n  return <p onClick={() => { n = ${read}; }}>{n}</p>;\n}\n`;
const quiet = own("n + 1");
const page = (jsx: string): string => `export default function Page() {\n  return <main>${jsx}<Own /></main>;\n}\n`;
const row =
  `let mark = 'x';\nmark = 'y';\nfunction Row({ name }: { name: string }) {\n  return <li>{name + mark}</li>;\n}\nexport function Own() {\n  let names = $state(["a"]);\n  return <ul onClick={() => { names = [...names, "b"]; }}>{names.map((name) => <Row key={name} name={name} />)}</ul>;\n}\n`;

const refused: Readonly<Record<string, readonly [source: string, name: string, statement: string, line: number]>> = {
  assigned: [`let size = 1;\nsize = 2;\n${own("size")}`, "size", "size = 2;", 2],
  after: [`let size = 1;\n${own("size")}size += 1;\n`, "size", "size += 1;", 7],
  condition: [`let size = 1;\nif (Date.now() > 0) size = 2;\n${own("size")}`, "size", "size = 2;", 2],
  assigned2: [`const config = { size: 1 };\nObject.assign(config, { size: 2 });\n${own("config.size")}`, "config", "Object.assign(config, { size: 2 });", 2],
  assignedAlias: [`const lists = { all: { n: 0 } };\nconst alias = lists.all;\nObject.assign(alias, { n: 1 });\n${own("lists.all.n")}`, "lists", "Object.assign(alias, { n: 1 });", 3],
  assignedInside: [`const config = { size: { n: 1 } };\nObject.assign(config.size, { n: 2 });\n${own("config.size.n")}`, "config", "Object.assign(config.size, { n: 2 });", 2],
  assignedByFunction: [`const config = { size: 1 };\nfunction arm() {\n  Object.assign(config, { size: 2 });\n}\narm();\n${own("config.size")}`, "config", "arm();", 5],
  assignedProperty: [`function fmt(n: number) {\n  return n;\n}\nObject.assign(fmt, { step: 2 });\n${own("fmt((fmt as unknown as { step: number }).step)")}`, "fmt", "Object.assign(fmt, { step: 2 });", 4],
  defined: [`const config = { size: 1 };\nObject.defineProperty(config, "size", { value: 2 });\n${own("config.size")}`, "config", 'Object.defineProperty(config, "size", { value: 2 });', 2],
  filled: [`const map = new Map<string, number>();\nfor (const key of ["a"]) {\n  map.set(key, 1);\n}\n${own("map.size")}`, "map", "map.set(key, 1);", 3],
  callback: [`const list: number[] = [];\n[1, 2].forEach((one) => list.push(one));\n${own("list.length")}`, "list", "[1, 2].forEach((one) => list.push(one));", 2],
  called: [`const list: number[] = [];\nfunction add() {\n  list.push(1);\n}\nconst fill = () => add();\nfill();\n${own("list.length")}`, "list", "fill();", 6],
  through: [`let size = 1;\nsize = 2;\nconst twice = () => size * 2;\n${own("twice()")}`, "size", "size = 2;", 2],
  field: [`const config = { size: 1 };\nconfig.size = 2;\n${own("config.size")}`, "config", "config.size = 2;", 2],
  bound: [`const list: number[] = [];\nlist.push(1);\nexport function Own() {\n  let on = $state(false);\n  return <p title={on ? String(list.length) : ""} onClick={() => { on = true; }}>x</p>;\n}\n`, "list", "list.push(1);", 2],
  item: [`const items = [{ n: 0 }];\nfor (const item of items) item.n = 1;\n${own("items.length")}`, "items", "item.n = 1;", 2],
  each: [`const items = [{ n: 0 }];\nitems.forEach((item) => {\n  item.n = 1;\n});\n${own("items.length")}`, "items", "item.n = 1;", 3],
  alias: [`const lists = { all: [0] };\nconst alias = lists.all;\nalias.push(1);\n${own("lists.all.length")}`, "lists", "alias.push(1);", 3],
  aliased: [`const list = [0];\nconst alias = list;\nlist.push(1);\n${own("alias.length")}`, "list", "list.push(1);", 3],
  property: [`function fmt(n: number) {\n  return n;\n}\nfmt.step = 2;\n${own("fmt(fmt.step)")}`, "fmt", "fmt.step = 2;", 4],
  inside: [`function fmt(n: number) {\n  return n + fmt.step;\n}\nfmt.step = 2;\n${own("fmt(1)")}`, "fmt", "fmt.step = 2;", 4],
  namespace: [`import * as all from "./shared.ts";\nall.shared.push(1);\n${own("all.shared.length")}`, "all", "all.shared.push(1);", 2],
  second: [`let one = 1, two = 2;\ntwo = 3;\n${own("one + two")}`, "two", "two = 3;", 2],
  params: [`const query = new URLSearchParams();\nquery.append("a", "b");\n${own("query.toString().length")}`, "query", 'query.append("a", "b");', 2],
  untyped: [`const list = JSON.parse("{}");\nlist.add(1);\n${own("list.size")}`, "list", "list.add(1);", 2],
  warmed: [`let cache: number | undefined;\nfunction get() {\n  cache ??= 7;\n  return cache;\n}\nget();\n${own("get()")}`, "cache", "get();", 6],
  imported: [`import { shared } from "./shared.ts";\nshared.push(1);\n${own("shared.length")}`, "shared", "shared.push(1);", 2],
  orAssigned: [`const list = [0];\nlet cur: number[] | undefined = list;\ncur ??= [];\ncur.push(1);\n${own("list.length")}`, "list", "cur.push(1);", 4],
  movedLater: [`const list = [0];\nlet cur = list;\ncur.push(1);\ncur = [];\n${own("list.length")}`, "list", "cur.push(1);", 3],
  movedByFunction: [`const list = [0];\nlet cur = list;\ncur.push(1);\nexport function reset() {\n  cur = [];\n}\n${own("list.length")}`, "list", "cur.push(1);", 3],
  movedMiddle: [`const list = [0];\nlet a = list;\nconst b = a;\nb.push(1);\na = [];\n${own("list.length")}`, "list", "b.push(1);", 4],
  movedPerhaps: [`const list = [0];\nlet cur = list;\nif (Date.now() > 0) cur = [];\ncur.push(1);\n${own("list.length")}`, "list", "cur.push(1);", 4],
  movedInLoop: [`const list = [0];\nlet cur: number[] = [];\nfor (const n of [1, 2]) {\n  cur.push(n);\n  cur = list;\n}\n${own("list.length")}`, "list", "cur.push(n);", 4],
  movedAfterCall: [`const list = [0];\nlet cur = list;\nfunction add() {\n  cur.push(1);\n}\nadd();\ncur = [];\n${own("list.length")}`, "list", "add();", 6],
  givenLater: [`const list = [0];\nlet cur: number[] = [];\ncur = list;\ncur.push(1);\n${own("list.length")}`, "list", "cur.push(1);", 4],
  givenByNullish: [`const list = [0];\nconst spare: number[] | undefined = undefined;\nconst cur = spare ?? list;\ncur.push(1);\n${own("list.length")}`, "list", "cur.push(1);", 4],
  onNullish: [`const list = [0];\nconst given: number[] | undefined = undefined;\n(given ?? list).push(1);\n${own("list.length")}`, "list", "(given ?? list).push(1);", 3],
  onOr: [`const list = [0];\nconst given: number[] | undefined = undefined;\n(given || list).push(1);\n${own("list.length")}`, "list", "(given || list).push(1);", 3],
  onChoice: [`const list = [0];\nconst given: number[] | undefined = undefined;\n(Date.now() > 0 ? list : [1])!.push(1);\n${own("list.length")}`, "list", "(Date.now() > 0 ? list : [1])!.push(1);", 3],
  onAnd: [`const list = [0];\nconst given: number[] | undefined = undefined;\n(list.length > 0 && (list as number[]) || [1]).push(1);\n${own("list.length")}`, "list", "(list.length > 0 && (list as number[]) || [1]).push(1);", 3],
  onAssignment: [`const list = [0];\nlet other: number[] = [];\n(other = list).push(1);\n${own("list.length")}`, "list", "(other = list).push(1);", 3],
  onItem: [`const list = [0];\nconst given: number[] | undefined = undefined;\n(given ?? list)[0] = 1;\n${own("list.length")}`, "list", "(given ?? list)[0] = 1;", 3],
  onDeleted: [`const list: { n?: number } = { n: 1 };\nconst given: { n?: number } | undefined = undefined;\ndelete (given ?? list).n;\n${own("list.n")}`, "list", "delete (given ?? list).n;", 3],
  onDeeper: [`const list = { all: [0] };\nconst given: { all: number[] } | undefined = undefined;\n(given ?? list).all.push(1);\n${own("list.all.length")}`, "list", "(given ?? list).all.push(1);", 3],
  onAliasOfChoice: [`const list = [0];\nconst cur = list;\nconst given: number[] | undefined = undefined;\n(given ?? cur).push(1);\n${own("list.length")}`, "list", "(given ?? cur).push(1);", 4],
  givenByAnd: [`const list = [0];\nconst cur = list.length > 0 && list;\nif (cur) cur.push(1);\n${own("list.length")}`, "list", "cur.push(1);", 3],
  givenByComma: [`const list = [0];\nconst cur = (0, list);\ncur.push(1);\n${own("list.length")}`, "list", "cur.push(1);", 3],
  givenByAssignment: [`const list = [0];\nlet other: number[] = [];\nconst cur = (other = list);\ncur.push(1);\n${own("list.length")}`, "list", "cur.push(1);", 4],
  givenByLateAssignment: [`const list = [0];\nlet other: number[] | undefined;\nconst cur = (other ??= list);\ncur.push(1);\n${own("list.length")}`, "list", "cur.push(1);", 4],
  givenInBuild: [`const list = [0];\nconst cur = typeof window === "undefined" ? list : [];\ncur.push(1);\n${own("list.length")}`, "list", "cur.push(1);", 3],
  hoistedThroughOther: [`const list = [0];\nlet cur = list;\n{\n  run();\n  cur = [];\n  function run() {\n    fill();\n  }\n  function fill() {\n    cur.push(1);\n  }\n}\n${own("list.length")}`, "list", "cur.push(1);", 10],
  hoistedInItsReset: [`const list = [0];\nlet cur = list;\n{\n  cur = [fill()];\n  function fill() {\n    return cur.push(1);\n  }\n}\n${own("list.length")}`, "list", "return cur.push(1);", 6],
  hoistedInSwitch: [`const list = [0];\nlet cur = list;\nswitch (list.length) {\n  case 1:\n    fill();\n    break;\n  case 2:\n    cur = [];\n    function fill() {\n      cur.push(1);\n    }\n}\n${own("list.length")}`, "list", "cur.push(1);", 10],
  storedThenGiven: [`const list = [0];\nlet cur = list;\nlet later: () => void = () => {};\n{\n  cur = [];\n  later = add;\n  function add() {\n    cur.push(1);\n  }\n}\ncur = list;\nlater();\n${own("list.length")}`, "list", "cur.push(1);", 8],
  storedInLoop: [`const list = [0];\nlet cur = list;\nlet later: () => void = () => {};\nfor (const n of [1, 2]) {\n  later();\n  cur = [];\n  add();\n  function add() {\n    cur.push(1);\n  }\n  later = add;\n  cur = list;\n}\n${own("list.length")}`, "list", "cur.push(1);", 9],
  storedArrow: [`const list = [0];\nlet cur = list;\nlet later: () => void = () => {};\n{\n  cur = [];\n  later = () => {\n    cur.push(1);\n  };\n}\ncur = list;\nlater();\n${own("list.length")}`, "list", "cur.push(1);", 7],
  storedConstant: [`const list = [0];\nlet cur = list;\nlet later: () => void = () => {};\n{\n  cur = [];\n  const add = () => {\n    cur.push(1);\n  };\n  later = add;\n}\ncur = list;\nlater();\n${own("list.length")}`, "list", "cur.push(1);", 7],
  storedShorthand: [`const list = [0];\nlet cur = list;\nconst box: { add?: () => void } = {};\n{\n  cur = [];\n  Object.assign(box, { add });\n  function add() {\n    cur.push(1);\n  }\n}\ncur = list;\nbox.add?.();\n${own("list.length")}`, "list", "cur.push(1);", 8],
  storedHandler: [`const list = [0];\nlet cur = list;\nconst target = new EventTarget();\n{\n  cur = [];\n  target.addEventListener("x", add);\n  function add() {\n    cur.push(1);\n  }\n}\ncur = list;\ntarget.dispatchEvent(new Event("x"));\n${own("list.length")}`, "list", "cur.push(1);", 8],
  storedCaller: [`const list = [0];\nlet cur = list;\nlet later: () => void = () => {};\n{\n  cur = [];\n  later = run;\n  function run() {\n    add();\n  }\n  function add() {\n    cur.push(1);\n  }\n}\ncur = list;\nlater();\n${own("list.length")}`, "list", "cur.push(1);", 11],
  laterOverloaded: [`const list = [0];\nlet cur: number[] = [];\nlet later: () => void = () => {};\nfunction add(): void;\nfunction add(n: number): void;\nfunction add() {\n  cur.push(1);\n}\nadd();\nlater = add;\ncur = list;\nlater();\n${own("list.length")}`, "list", "add();", 9],
  laterExported: [`const list = [0];\nlet cur: number[] = [];\nfunction add() {\n  cur.push(1);\n}\nexport { add as more };\nadd();\ncur = list;\n${own("list.length")}`, "list", "add();", 7],
  asyncPastWait: [`const list = [0];\nlet cur: number[] = [];\nasync function add() {\n  await null;\n  cur.push(1);\n}\nvoid add();\ncur = list;\n${own("list.length")}`, "list", "void add();", 7],
  asyncWaitsInCall: [`const list = [0];\nlet cur: number[] = [];\nasync function add() {\n  cur.push(await 1);\n}\nvoid add();\ncur = list;\n${own("list.length")}`, "list", "void add();", 6],
  asyncForAwait: [`const list = [0];\nlet cur: number[] = [];\nasync function add() {\n  for await (const n of [1]) cur.push(n);\n}\nvoid add();\ncur = list;\n${own("list.length")}`, "list", "void add();", 6],
  asyncArgument: [`const list = [0];\nlet cur: number[] = [];\nasync function add() {\n  await cur.push(await 1);\n}\nvoid add();\ncur = list;\n${own("list.length")}`, "list", "void add();", 6],
  asyncWaitedUnnamed: [`const list = [0];\nlet cur: number[] = [];\nasync function add() {\n  await (async () => {\n    await null;\n    cur.push(1);\n  })();\n}\nvoid add();\ncur = list;\n${own("list.length")}`, "list", "void add();", 9],
  asyncWaitedThen: [`const list = [0];\nlet cur: number[] = [];\nasync function add() {\n  await Promise.resolve().then(() => {\n    cur.push(1);\n  });\n}\nvoid add();\ncur = list;\n${own("list.length")}`, "list", "void add();", 8],
  asyncWaitedQueue: [`const list = [0];\nlet cur: number[] = [];\nasync function add() {\n  await new Promise<void>((done) => {\n    queueMicrotask(() => {\n      cur.push(1);\n      done();\n    });\n  });\n}\nvoid add();\ncur = list;\n${own("list.length")}`, "list", "void add();", 11],
  asyncUnnamed: [`const list = [0];\nlet cur: number[] = [];\nvoid (async () => {\n  await null;\n  cur.push(1);\n})();\ncur = list;\n${own("list.length")}`, "list", "cur.push(1);", 5],
  asyncCalls: [`const list = [0];\nlet cur: number[] = [];\nfunction add() {\n  cur.push(1);\n}\nasync function run() {\n  await null;\n  add();\n}\nvoid run();\ncur = list;\n${own("list.length")}`, "list", "void run();", 10],
  asyncWaitsWithin: [`const list = [0];\nlet cur: number[] = [];\nasync function add() {\n  await null;\n  cur.push(1);\n}\nasync function run() {\n  await add();\n}\nvoid run();\ncur = list;\n${own("list.length")}`, "list", "void run();", 10],
  generatorSteps: [`const list = [0];\nlet cur: number[] = [];\nlet it: Generator | undefined;\nfunction* steps() {\n  yield 0;\n  cur.push(1);\n}\nit = steps();\nit.next();\ncur = list;\nit.next();\n${own("list.length")}`, "list", "it = steps();", 8],
  storedInCalled: [`const list = [0];\nlet cur = list;\nlet later: () => void = () => {};\nfunction setup() {\n  later();\n  cur = [];\n  add();\n  function add() {\n    cur.push(1);\n  }\n  later = add;\n  cur = list;\n}\nsetup();\nsetup();\n${own("list.length")}`, "list", "setup();", 14],
  storedExport: [`const list = [0];\nlet cur = list;\nconst all: { run?: () => void } = {};\nexport function fill() {\n  cur.push(1);\n}\ncur = [];\nfill();\nall.run = fill;\ncur = list;\nall.run();\n${own("list.length")}`, "list", "fill();", 8],
  givenByChoice: [`const list = { all: [0] };\nconst cur = Date.now() > 0 ? (list || { all: [] }).all : [];\ncur.push(1);\n${own("list.all.length")}`, "list", "cur.push(1);", 3],
  movedInOneBranch: [`const list = [0];\nlet cur = list;\nif (Date.now() > 0) cur = [];\nelse void 0;\ncur.push(1);\n${own("list.length")}`, "list", "cur.push(1);", 5],
  hoistedInBlock: [`const list = [0];\nlet cur = list;\n{\n  fill();\n  cur = [];\n  function fill() {\n    cur.push(1);\n  }\n}\n${own("list.length")}`, "list", "cur.push(1);", 7],
  movedInOpenChain: [`const list = [0];\nlet cur = list;\nif (list.length > 5) cur = [];\nelse if (list.length > 3) cur = [1];\ncur.push(1);\n${own("list.length")}`, "list", "cur.push(1);", 5],
  givenInFirstOfChain: [`const list = [0];\nlet cur: number[] = [];\nif (list.length > 0) cur = list;\nelse if (list.length > 3) cur = [1];\nelse cur = [2];\ncur.push(1);\n${own("list.length")}`, "list", "cur.push(1);", 6],
  givenInLastOfChain: [`const list = [0];\nlet cur: number[] = [];\nif (list.length > 5) cur = [];\nelse if (list.length > 3) cur = [1];\nelse cur = list;\ncur.push(1);\n${own("list.length")}`, "list", "cur.push(1);", 6],
  givenInBranch: [`const list = [0];\nlet cur: number[] = [];\nif (Date.now() > 0) cur = [];\nelse cur = list;\ncur.push(1);\n${own("list.length")}`, "list", "cur.push(1);", 5],
  itemOfName: [`const list = [{ n: 1 }];\nlet one = { n: 0 };\nfor (one of list) one.n = 5;\n${own("list.length")}`, "list", "one.n = 5;", 3],
  importedTwice: [`import { shared, shared as again } from "./shared.ts";\nagain.push(1);\n${own("shared.length")}`, "shared", "again.push(1);", 2],
  importedWhole: [`import { shared } from "./shared.ts";\nimport * as all from "./shared.ts";\nall.shared.push(1);\n${own("shared.length")}`, "shared", "all.shared.push(1);", 3],
  importedBeside: [`import { shared } from "./shared.ts";\nimport * as all from "./shared.ts";\nshared.push(1);\n${own("all.shared.length")}`, "all", "shared.push(1);", 3],
};
const kept: Readonly<Record<string, string>> = {
  counted: `let count = 0;\nconst next = () => (count += 1);\n${own("next() + count")}`,
  assignedFrom: `const config = { size: 1 };\nconst copy = {};\nObject.assign(copy, config);\n${own("config.size")}`,
  assignedCopy: `const config = { size: 1 };\nconst copy = Object.assign({}, config, { size: 2 });\nvoid copy;\n${own("config.size")}`,
  assignedOtherProperty: `function fmt(n: number) {\n  return n;\n}\nObject.assign(fmt, { step: 2 });\n${own("fmt(1)")}`,
  build: `const map = new Map<string, number>();\nfor (const key of ["a"]) map.set(key, 1);\nmap.set("b", 2);\n${quiet}${page("<b>{map.size}</b>")}`,
  list: `const list: string[] = [];\nlist.push("a");\nlist.push("b");\n${quiet}${page("<ul>{list.map((one) => <li>{one}</li>)}</ul>")}`,
  captured: `let size = 1;\nsize = 2;\n${own("held", "const held = size;")}`,
  shadowed: `let size = 1;\n{\n  let size = 3;\n  size = 4;\n}\n${own("size")}`,
  beside: `let one = 1, two = 2;\ntwo = 3;\n${own("one")}`,
  called: `const list: number[] = [];\nfunction fill() {\n  let at = 0;\n  at += 1;\n  list.push(at);\n}\nfill();\n${own("n + 1")}`,
  projection: `const items = [{ id: "a", text: "A" }];\nitems.push({ id: "b", text: "B" });\nexport function Own() {\n  let word = $state("");\n  return <div><input value={word} onInput={(event) => { word = event.currentTarget.value; }} /><ul>{items.filter((item) => item.text.includes(word)).map((item) => <li key={item.id}>{item.text}</li>)}</ul></div>;\n}\n`,
  "fixed-final": `const map = new Map([["a", 1]]);\n${own("map.size")}`,
  "fixed-imported": `import { changed } from "./changed.ts";\n${own("changed.length")}`,
  "fixed-local": `import { shared } from "./shared.ts";\nshared.push(1);\n${own("held", "const held = shared.length;")}`,
  window: `let width = 0;\nif (typeof window !== "undefined") width = 1;\nif (typeof document === "undefined") {\n} else width = 2;\ntypeof window !== "undefined" && (width = 3);\n${own("width")}`,
  moved: `const list = [0];\nlet cur = list;\ncur = [];\ncur.push(1);\n${own("list.length")}`,
  movedApart: `const list = [0];\nlet cur = list;\n[cur] = [[9]];\ncur.push(1);\n${own("list.length")}`,
  movedInCase: `const list = [0];\nlet cur = list;\nswitch (list.length) {\n  case 1:\n    cur = [];\n    cur.push(1);\n    break;\n  default:\n    cur = [2];\n    cur.push(3);\n}\n${own("list.length")}`,
  onChoiceInBrowser: `const list = [0];\n(typeof window === "undefined" ? [1] : list).push(1);\n${own("list.length")}`,
  onTested: `const list = [0];\n(list && [1]).push(1);\n(list.length > 0 ? [1] : [2]).push(1);\n${own("list.length")}`,
  onReadOnly: `const list = [0];\nconst given: number[] | undefined = undefined;\nvoid (given ?? list).slice();\nvoid (given ?? list).length;\n${own("list.length")}`,
  hoistedAfterReset: `const list = [0];\nlet cur = list;\n{\n  cur = [];\n  fill();\n  function fill() {\n    cur.push(1);\n  }\n}\n${own("list.length")}`,
  hoistedInCalled: `const list = [0];\nlet cur = list;\nsetup();\nfunction setup() {\n  cur = [];\n  add(1);\n  function add(n: number) {\n    cur.push(n);\n  }\n}\n${own("list.length")}`,
  hoistedInInnerBlock: `const list = [0];\nlet cur = list;\ncur = [];\n{\n  fill();\n  function fill() {\n    cur.push(1);\n  }\n}\n${own("list.length")}`,
  hoistedInLoop: `const list = [0];\nlet cur = list;\nfor (const n of [1, 2]) {\n  cur = [];\n  add();\n  function add() {\n    cur.push(n);\n  }\n}\n${own("list.length")}`,
  storedOnly: `const list = [0];\nlet cur = list;\nconst target = new EventTarget();\n{\n  cur = [];\n  target.addEventListener("x", add);\n  function add() {\n    cur.push(1);\n  }\n}\n${own("list.length")}`,
  storedArrowOnly: `const list = [0];\nlet cur = list;\nlet later: () => void = () => {};\ncur = [];\nlater = () => {\n  cur.push(1);\n};\nlater();\n${own("list.length")}`,
  passedInLoop: `const list = [0];\nlet cur = list;\nfor (const n of [1, 2]) {\n  cur = [];\n  [n].forEach(add);\n  function add() {\n    cur.push(1);\n  }\n}\n${own("list.length")}`,
  storedNameParameter: `const list = [0];\nlet cur: number[] = [];\nfunction add() {\n  cur.push(1);\n}\nconst twice = [1].map((add) => add * 2);\nadd();\nvoid twice;\ncur = list;\n${own("list.length")}`,
  storedNameLoop: `const list = [0];\nlet cur: number[] = [];\nfunction add() {\n  cur.push(1);\n}\nlet sum = 0;\nadd();\nfor (const add of [1, 2]) sum += add;\ncur = list;\n${own("list.length")}`,
  storedNameCatch: `const list = [0];\nlet cur: number[] = [];\nfunction add() {\n  cur.push(1);\n}\nadd();\ntry {\n  JSON.parse("{");\n} catch (add) {\n  void add;\n}\ncur = list;\n${own("list.length")}`,
  storedNameLocal: `const list = [0];\nlet cur: number[] = [];\nfunction add() {\n  cur.push(1);\n}\nfunction other() {\n  const add = 1;\n  return add;\n}\nadd();\nvoid other();\ncur = list;\n${own("list.length")}`,
  asyncBeforeWait: `const list = [0];\nlet cur: number[] = [];\nasync function add() {\n  cur.push(1);\n  await null;\n}\nvoid add();\ncur = list;\n${own("list.length")}`,
  asyncWaitedFor: `const list = [0];\nlet cur: number[] = [];\nasync function add() {\n  await null;\n  cur.push(1);\n}\nawait add();\ncur = list;\n${own("list.length")}`,
  asyncInWaited: `const list = [0];\nlet cur: number[] = [];\nfunction add() {\n  cur.push(1);\n}\nasync function outer() {\n  await add();\n}\nvoid outer();\ncur = list;\n${own("list.length")}`,
  asyncAsWaited: `const list = [0];\nlet cur: number[] = [];\nasync function add() {\n  await cur.push(1);\n}\nvoid add();\ncur = list;\n${own("list.length")}`,
  declaredBefore: `const list = [0];\nlet cur: number[] = [];\ndeclare function gtag(...args: unknown[]): void;\nfunction add() {\n  cur.push(1);\n}\nadd();\nif (typeof gtag === "function") gtag(1);\ncur = list;\n${own("list.length")}`,
  callEachOther: `const list = [0];\nlet cur: number[] = [];\nfunction one(n: number) {\n  cur.push(1);\n  if (n > 0) two(n - 1);\n}\nfunction two(n: number) {\n  if (n > 0) one(n - 1);\n}\none(3);\ncur = list;\n${own("list.length")}`,
  resetsInside: `const list = [0];\nlet cur = list;\nlet later: () => void = () => {};\n{\n  later = add;\n  function add() {\n    cur = [];\n    cur.push(1);\n  }\n}\ncur = list;\nlater();\n${own("list.length")}`,
  callbackThenGiven: `const list = [0];\nlet cur = list;\ncur = [];\n[1, 2].forEach((n) => cur.push(n));\ncur = list;\n${own("list.length")}`,
  hoistedCallsOther: `const list = [0];\nlet cur = list;\nfunction fill() {\n  cur.push(1);\n}\n{\n  cur = [];\n  run();\n  function run() {\n    fill();\n  }\n}\n${own("list.length")}`,
  givenInBrowser: `const list = [0];\nconst cur = typeof window === "undefined" ? [] : list;\ncur.push(1);\n${own("list.length")}`,
  givenByAndInBrowser: `const list = [0];\nconst cur = typeof window !== "undefined" && list;\nif (cur) cur.push(1);\n${own("list.length")}`,
  testedByAnd: `const list = [0];\nconst cur = list && [1];\ncur.push(1);\n${own("list.length")}`,
  movedInChain: `const list = [0];\nlet cur = list;\nif (list.length > 5) cur = [];\nelse if (list.length > 3) cur = [1];\nelse {\n  if (list.length > 2) {\n    cur = [2];\n  } else cur = [3];\n}\ncur.push(1);\n${own("list.length")}`,
  movedInBoth: `const list = [0];\nlet cur = list;\nif (list.length > 5) cur = [];\nelse {\n  cur = [7];\n}\ncur.push(1);\n${own("list.length")}`,
  movedBeforeCall: `const list = [0];\nlet cur = list;\nfunction add() {\n  cur.push(1);\n}\ncur = [];\nadd();\n${own("list.length")}`,
  movedInCall: `const list = [0];\nlet cur = list;\nfunction add() {\n  cur = [];\n  cur.push(1);\n}\nadd();\n${own("list.length")}`,
  movedInBody: `const list = [{ n: 1 }];\nconst spare = { n: 0 };\nfor (let one of list) {\n  one = spare;\n  one.n = 5;\n}\n${own("list.length")}`,
  movedOn: `const list = [0];\nlet cur: number[] = [];\ncur.push(1);\ncur = list;\n${own("list.length")}`,
  itemOfOther: `const list = [{ n: 1 }];\nlet one = list[0];\nfor (one of [{ n: 2 }]) one.n = 5;\n${own("list.length")}`,
  importedOther: `import { shared, twice } from "./shared.ts";\nimport * as all from "./shared.ts";\nshared.push(1);\n${own("twice(1) + all.twice(1)")}`,
  listener: `let width = 0;\nprocess.on("exit", () => {\n  width = 1;\n});\n${own("width")}`,
  label: `function fmt(n: number) {\n  return n;\n}\nfmt.label = "x";\nclass Shape {\n  static count = 0;\n  size = 7;\n}\nShape.count = 1;\n${own("fmt(new Shape().size)")}`,
  importedLabel: `import { twice } from "./shared.ts";\ntwice.label = "x";\n${own("twice(1)")}`,
  otherOfNamespace: `import * as all from "./shared.ts";\nall.shared.push(1);\n${own("all.twice(1)")}`,
  noChange: `const calc = { add: (a: number, b: number) => a + b, set: (n: number) => n };\nvoid calc.add(1, 2);\nvoid calc.set(1);\n${own("calc.add(1, 2)")}`,
  shadowedCall: `const list: number[] = [];\nfunction fill() {\n  list.push(1);\n}\n{\n  const fill = () => 0;\n  fill();\n}\n[() => 0].forEach((fill) => fill());\n${own("list.length")}`,
  made: `const make = () => {\n  const list: number[] = [];\n  list.push(1);\n  return list;\n};\nconst list = make();\n${own("list.length")}`,
};
const over = "function over(n: number): string;\nfunction over(n: string): string;\nfunction over(n: number | string): string {\n  return `over ${n}`;\n}\n";
const overloads: Readonly<Record<string, string>> = {
  called: `${over}${own("over(1).length")}`,
  through: `${over}const both = (n: number) => over(n) + over(String(n));\n${own("both(1).length")}`,
  exported: `${over.replaceAll("function over", "export function over")}${quiet}`,
  listed: `${over}export { over as shown };\n${quiet}`,
};

const chain = Array.from({ length: 300 }, (_, at) => `function f${at}() {\n  cur.push(1);\n${at === 299 ? "" : `  f${at + 1}();\n`}}\n`).join("");
const files = Object.fromEntries([["row.tsx", row], ["chain.tsx", `const list = [0];\nlet cur = list;\n${chain}cur = [];\nf0();\ncur = list;\nf0();\n${own("list.length")}`], ...Object.entries(refused).map(([key, [source]]) => [`refused-${key}.tsx`, source]), ...Object.entries(kept).map(([key, source]) => [`kept-${key}.tsx`, source]), ...Object.entries(overloads).map(([key, source]) => [`overload-${key}.tsx`, source])]);
const emitter = openEmitter(name, { ...files, "changed.ts": "export const changed: number[] = [];\nchanged.push(1);\n", "shared.ts": "export const shared: number[] = [];\nexport function twice(n: number) {\n  return n * 2;\n}\ntwice.label = '';\n" });
after(() => {
  emitter.close();
  removeSite(name);
});

for (const [key, [, read, statement, line]] of Object.entries(refused)) {
  test(`client code that reads a value which a bare statement changes is SS1134: ${key}`, () => {
    const { diagnostics } = emitter.emit(`refused-${key}.tsx`);
    assert.deepEqual(diagnostics.map(({ code }) => code), ["SS1134"], JSON.stringify(diagnostics));
    assert.ok(diagnostics[0]?.message.includes(`reads \`${read}\`, which \`${statement}\` in line ${line} changes`), diagnostics[0]?.message);
  });
}
for (const key of Object.keys(kept)) {
  test(`a value that the browser has right, or never reads, stays: ${key}`, () => {
    assert.deepEqual(emitter.emit(`kept-${key}.tsx`).diagnostics, []);
  });
}
test("what the fix advises is not refused", () => {
  const { diagnostics } = emitter.emit("refused-filled.tsx");
  assert.match(diagnostics[0]?.fix ?? "", /^Declare it with its final value, `const map = …;`, or let a function make it: `const map = make\(\);`\.$/);
  assert.match(emitter.emit("refused-imported.tsx").diagnostics[0]?.fix ?? "", /^Write the change in the module that declares `shared`, .* if that module holds no component, or read what you need of the value into a local in the component body\.$/);
  for (const key of ["fixed-final", "made", "fixed-imported", "fixed-local"]) assert.deepEqual(emitter.emit(`kept-${key}.tsx`).diagnostics, [], key);
});

for (const key of Object.keys(overloads)) {
  test(`the browser has the body of a function with overloads: ${key}`, () => {
    const { client, diagnostics } = emitter.emit(`overload-${key}.tsx`);
    assert.deepEqual(diagnostics, []);
    assert.match(client?.code ?? "", /return `over \$\{n\}`;/);
  });
}

test("a module with many functions that call each other takes no time to speak of", () => {
  // The time of the processor, since a busy machine makes any other longer.
  const start = process.cpuUsage();
  assert.deepEqual(emitter.emit("chain.tsx").diagnostics.map(({ code }) => code), ["SS1134"]);
  const { user, system } = process.cpuUsage(start);
  assert.ok(user + system < 4_000_000);
});

test("so is a row of a component", () => {
  const { diagnostics } = emitter.part("row.tsx", "Row");
  assert.deepEqual(diagnostics.map(({ code }) => code), ["SS1134"]);
  assert.match(diagnostics[0]?.message ?? "", /^The component `Row`, which runs in the browser because a client-list row uses it, reads `mark`, which `mark = 'y';` in line 2/);
});
