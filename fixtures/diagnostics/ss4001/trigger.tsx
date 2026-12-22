export function Agent() {
  let n = $state(0);
  return (
    <div>
      <button onClick={() => n++}>Add</button>
      <output>{`${n} ${navigator.userAgent}`}</output>
    </div>
  );
}

export default function Page() {
  return <Agent />;
}
