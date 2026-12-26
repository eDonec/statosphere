import "./counter.css";
import logo from "./logo.svg";
import { label } from "./names";
export function Counter({ start }: { start: number }) {
  let n = $state(start);
  return <button onClick={() => n++}><img src={logo} alt={label()} /><output>{n}</output></button>;
}
