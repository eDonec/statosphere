export function Note() {
  let n = $state(0);
  return (
    <p>
      Notes
      <div onClick={() => n++}>{n}</div>
    </p>
  );
}

export default function Page() {
  return <Note />;
}
