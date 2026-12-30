import random,sys
seed=int(sys.argv[1]); r=random.Random(seed); n=int(sys.argv[2]); out=[]
out.append('import type { Children } from "statosphere";')
mains=[]
for i in range(n):
    prov=r.random()<.7; fns=prov and r.random()<.5; fnread=r.random()<.5; own=r.random()<.25; store=r.random()<.5; begin=r.random()<.4; around=r.random()<.5; mapped=r.random()<.4
    if prov:
        out.append(f'const H{i} = $context<{{ picked: string; all: readonly string[]; open: boolean }}>();')
        if fns: out.append(f'const F{i} = $context<{{ key(one: string): string }}>();')
    sbody=r.choice(['{value ?? "none"}','{value === null ? <s>no</s> : <u>yes</u>}'])
    out.append(f'function S{i}({{ value, onPick }}: {{ value: string | null; onPick?: (to: string) => void }}) {{ return <button type="button" class="hit" onClick={{() => onPick?.("n")}}>{sbody}</button>; }}')
    out.append(f'function K{i}({{ word }}: {{ word: string }}) {{ let once = $state(word); return <i title={{once}}>'+r.choice(['{once}','{once === "a" ? <u>A</u> : <s>{once}</s>}','{[...once].length}','{once}-{word}'])+'</i>; }')
    parts=[]
    kinds=['<b>{picked}</b>','<b title={picked}>x</b>','<b>{picked === "a" ? <u>is a</u> : <s>not</s>}</b>','<b>{loud}</b>','<b>{all.map((one) => <u key={one}>{one}</u>)}</b>','<em lang={value}>{start ?? ""}</em>',f'<K{i} word={{picked}} />']
    for k in r.sample(kinds,r.randint(1,3)): parts.append(k)
    if store: parts.append(f'<S{i} value={{value ?? null}} onPick={{onPick}} />')
    if own: parts.append('<button type="button" class="hit" onClick={() => (n += picked.length)}>{n}</button>')
    parts.append('{children}'); r.shuffle(parts); inner=''.join(parts)
    decl='let picked = $state(value ?? start ?? "");'
    if 'loud' in inner: decl+=' const loud = $derived(picked + "!");'
    if 'all.map' in inner: decl+=' let all = $state([value ?? start ?? "", "x"]);'
    if begin: decl+=' let begin = $state(open ?? false);'
    if own: decl+=' let n = $state(0);'
    val='{ picked, all: '+('[picked].map((one) => one + "#")' if mapped else '[picked, "y"]')+', open: '+('begin' if begin else 'false')+' }'
    key='{ key: (one) => '+('(toText ? toText(one) : one)' if r.random()<.6 else 'one + "~"')+' }'
    body=f'<div class="r">{inner}</div>' if (around or not prov) else None
    if prov:
        w=lambda x: f'<H{i}.Provider value={{{val}}}>'+(f'<F{i}.Provider value={{{key}}}>{x}</F{i}.Provider>' if fns else x)+f'</H{i}.Provider>'
        body=w(body) if around else f'<div class="r">'+w(f'<span>{inner}</span>')+'</div>'
    out.append(f'function R{i}({{ value, start, open, onPick, toText, children }}: {{ value?: string; start?: string; open?: boolean; onPick?: (to: string) => void; toText?: (one: string) => string; children?: Children }}) {{ {decl} return {body}; }}')
    readers=''
    if prov:
        rs=[]
        for j in range(r.randint(1,2)):
            uf=fns and r.random()<.6; press=r.random()<.35
            u=f'const {{ picked, all, open }} = $use(H{i});'+(f' const {{ key }} = $use(F{i});' if uf else '')
            e=r.choice(['{picked}','{all.map((one) => <u key={one}>{one}</u>)}','{open ? "open" : "shut"}{picked}']+(['{key(picked)}','{all.some((one) => key(one) === "a#") ? "has" : "lacks"}']*2 if uf else []))
            if press: out.append(f'function T{i}_{j}() {{ {u} let n = $state("-"); return <button type="button" class="hit" onClick={{() => (n += '+('key(picked)' if uf else 'picked')+f')}}>{{n}}<b>{e}</b></button>; }}')
            else:
                a=r.choice([' hidden={!open}',' title={picked}','']) ; a='' if 'hidden' in a else a
                out.append(f'function T{i}_{j}() {{ {u} return <p{a}>{e}</p>; }}')
            rs.append(f'<T{i}_{j} />')
        readers=''.join(rs)
    uses=[]
    def use(v):
        a=v
        if r.random()<.3: a+=' open'
        if r.random()<.25: a+=' onPick={(by) => (to += by)}'
        if r.random()<.25: a+=r.choice([' toText={(one) => one.toUpperCase()}',' toText={(one) => one + word}'])
        kids=readers if r.random()<.85 else '<i>k</i>'
        return f'<R{i}{a}>{kids}</R{i}>'
    uses.append('<ul>{rows.map((row) => <li key={row.id}>'+use(' value={row.pick}').replace(' + word',' + "w"').replace('(to += by)','(to += by)')+'</li>)}</ul>')
    uses.append('<div class="fix">'+use(' start="a"')+use(' value="a"')+'</div>')
    if r.random()<.6: uses.append('<div>'+use(' value={word}')+'</div>')
    if r.random()<.6: uses.append('{on && <section>'+use(' start="q"')+(use(' value={word}') if r.random()<.6 else '')+'</section>}')
    r.shuffle(uses); mains.append(f'<article id="c{i}">'+''.join(uses)+'</article>')
out.append('export function Main() { let rows = $state<{ id: number; pick: string }[]>([{ id: 0, pick: "a" }]); let word = $state("a"); let on = $state(false); let to = $state("-"); return <main><button type="button" class="more" onClick={() => (rows = [...rows, { id: rows.length, pick: "b" }])}>Add</button><button type="button" class="word" onClick={() => (word += "b")}>word</button><button type="button" class="turn" onClick={() => (on = !on)}>turn</button><em>{to}</em>'+''.join(mains)+'</main>; }')
open(sys.argv[3],"w").write("\n".join(out)+"\n")
