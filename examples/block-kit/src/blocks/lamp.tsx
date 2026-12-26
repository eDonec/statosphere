import off from "../assets/corner.svg";
import on from "../assets/logo.svg";

export function Lamp({ label }: { label: string }) {
  let picture = $state(off);
  return (
    <button aria-label={label} aria-pressed={picture === on} onClick={() => (picture = picture === on ? off : on)}>
      <img src={picture} alt="" width="16" height="16" />
    </button>
  );
}
