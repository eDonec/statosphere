export function Note() {
  let n = $state(0);
  return (
    <div>
      Notes
      <div onClick={() => n++}>{n}</div>
    </div>
  );
}

export default function Page() {
  return <Note />;
}
