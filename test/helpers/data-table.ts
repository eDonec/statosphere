export const parts = `import type { Children, JSX } from "statosphere";

type Props<T extends keyof JSX.IntrinsicElements> = { children?: Children } & Omit<JSX.IntrinsicElements[T], "children">;

export function Table({ class: look, children, ...props }: Props<"table">) {
  return <div class="scroll"><table class={["table", look]} {...props}>{children}</table></div>;
}

export function TableHeader({ children, ...props }: Props<"thead">) {
  return <thead {...props}>{children}</thead>;
}

export function TableBody({ children, ...props }: Props<"tbody">) {
  return <tbody data-slot="body" {...props}>{children}</tbody>;
}

export function TableRow({ class: look, children, ...props }: Props<"tr">) {
  return <tr class={["row", look]} {...props}>{children}</tr>;
}

export function TableHead({ children, ...props }: Props<"th">) {
  return <th {...props}>{children}</th>;
}

export function TableCell({ class: look, children, ...props }: Props<"td">) {
  return <td class={["cell", look]} {...props}>{children}</td>;
}

export function Button({ children, ...props }: Props<"button">) {
  return <button type="button" {...props}>{children}</button>;
}

export function Input(props: JSX.IntrinsicElements["input"]) {
  return <input data-slot="input" {...props} />;
}

export function Checkbox({ checked, label, onChange }: { checked?: boolean; label: string; onChange?: JSX.IntrinsicElements["input"]["onChange"] }) {
  return <input type="checkbox" checked={checked} aria-label={label} onChange={onChange} />;
}

export function Menu({ label, children }: { label: string; children?: Children }) {
  let open = $state(false);
  return (
    <div class="menu">
      <button type="button" class="trigger" aria-expanded={open} onClick={() => (open = !open)}>{label}</button>
      <div role="menu" hidden={!open} onClick={() => (open = false)}>{children}</div>
    </div>
  );
}
`;

// A use that hides a row from state, on a page of its own.
export const hidden = `import { Table, TableBody, TableCell, TableRow } from "../components/parts.tsx";

function Hidden() {
  let shut = $state(false);
  return (
    <div>
      <button type="button" onClick={() => (shut = !shut)}>Turn</button>
      <Table><TableBody><TableRow hidden={shut}><TableCell>Row</TableCell></TableRow></TableBody></Table>
    </div>
  );
}

export default () => <main><Hidden /></main>;
`;

export const tabs = `import type { Children } from "statosphere";

const Picked = $context.live<{ picked: string; asked: string }>();
const Root = $context<{ id: string }>();

export function Tabs({ class: look, first, children, onClick, ...props }: { first: string; children?: Children } & JSX.IntrinsicElements["div"]) {
  const id = $id();
  let picked = $state(first);
  let asked = $state("");
  return (
    <div class={["tabs", look]} {...props} data-picked={picked} onClick={(event) => { onClick?.(event); if (asked !== "") picked = asked; asked = ""; }}>
      <Root.Provider value={{ id }}><Picked.Provider value={{ picked, asked }}>{children}</Picked.Provider></Root.Provider>
    </div>
  );
}

export function Tab({ value, children }: { value: string; children?: Children }) {
  const { id } = $use(Root);
  const tabs = $use(Picked);
  return <button type="button" role="tab" id={\`\${id}-\${value}\`} aria-selected={tabs.picked === value} onClick={() => (tabs.asked = value)}>{children}</button>;
}
`;

export const table = `import { Tab, Tabs } from "./tabs.tsx";
import { Button, Checkbox, Input, Menu, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./parts.tsx";

export interface Payment {
  id: string;
  amount: number;
  status: string;
  email: string;
}

const size = 3;

export function DataTable({ payments }: { payments: Payment[] }) {
  let query = $state("");
  let order = $state(0);
  let from = $state(0);
  let shut = $state<string[]>([]);
  let picked = $state<string[]>([]);
  let copied = $state("");
  const found = $derived(payments.filter((payment) => payment.email.toLowerCase().includes(query.toLowerCase())));
  const sorted = $derived(found.toSorted((a, b) => (a.email.toLowerCase() < b.email.toLowerCase() ? -1 : 1) * order));
  const shown = $derived(sorted.slice(from, from + size));
  const ids = $derived(shown.map((payment) => payment.id));
  const all = $derived(ids.length > 0 && ids.every((id) => picked.includes(id)));

  function toggle(column: string) {
    shut = shut.includes(column) ? shut.filter((other) => other !== column) : [...shut, column];
  }

  return (
    <Tabs class="data" first="table">
      <p><Tab value="table">Table</Tab><Tab value="notes">Notes</Tab></p>
      <Input placeholder="Filter emails..." value={query} onInput={(event) => { query = event.currentTarget.value; from = 0; }} />
      <Menu label="Columns">
        {["status", "email", "amount"].map((column) => <Checkbox label={column} checked={!shut.includes(column)} onChange={() => toggle(column)} />)}
      </Menu>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead><Checkbox label="Select all" checked={all} onChange={() => (picked = all ? picked.filter((id) => !ids.includes(id)) : [...new Set([...picked, ...ids])])} /></TableHead>
            <TableHead hidden={shut.includes("status")}>Status</TableHead>
            <TableHead hidden={shut.includes("email")}><Button class="sort" onClick={() => (order = order === 1 ? -1 : 1)}>Email</Button></TableHead>
            <TableHead hidden={shut.includes("amount")}>Amount</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.map((payment) => (
            <TableRow key={payment.id} data-state={picked.includes(payment.id) ? "selected" : undefined}>
              <TableCell><Checkbox label="Select row" checked={picked.includes(payment.id)} onChange={() => (picked = picked.includes(payment.id) ? picked.filter((id) => id !== payment.id) : [...picked, payment.id])} /></TableCell>
              <TableCell class="status" hidden={shut.includes("status")}>{payment.status}</TableCell>
              <TableCell class="email" hidden={shut.includes("email")}>{payment.email}</TableCell>
              <TableCell class="amount" hidden={shut.includes("amount")}>{payment.amount}</TableCell>
              <TableCell><Menu label="Open menu"><Button class="copy" onClick={() => (copied = payment.id)}>Copy payment ID</Button></Menu></TableCell>
            </TableRow>
          ))}
          {shown.length === 0 && <TableRow class="none"><TableCell colspan={5}>No results.</TableCell></TableRow>}
        </TableBody>
      </Table>
      <p class="count">{picked.length} of {found.length} row(s) selected.</p>
      <output>{copied}</output>
      <Button class="previous" disabled={from === 0} onClick={() => (from -= size)}>Previous</Button>
      <Button class="next" disabled={from + size >= found.length} onClick={() => (from += size)}>Next</Button>
    </Tabs>
  );
}
`;

export const payments = [
  { id: "m5gr84i9", amount: 316, status: "success", email: "ken99@example.com" },
  { id: "3u1reuv4", amount: 242, status: "success", email: "Abe45@example.com" },
  { id: "derv1ws0", amount: 837, status: "processing", email: "Monserrat44@example.com" },
  { id: "5kma53ae", amount: 874, status: "success", email: "Silas22@example.com" },
  { id: "bhqecj4p", amount: 721, status: "failed", email: "carmella@example.com" },
];
