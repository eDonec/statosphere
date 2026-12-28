export function Lock() {
  $effect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  });
  return <p>Locked</p>;
}

export function Clock({ step }: { step: number }) {
  let ticks = $state(0);
  const latest = $resource(async () => step);
  $effect(() => {
    document.title = String(ticks);
  });
  $effect(() => {
    const timer = setInterval(() => (ticks += step), 1000);
    return () => clearInterval(timer);
  });
  return (
    <p>
      {ticks} of {latest.value ?? 0}
    </p>
  );
}

export function Dialog() {
  let open = $state(false);
  return (
    <section>
      <button onClick={() => (open = !open)}>Toggle</button>
      {open && (
        <div>
          <Lock />
          <Clock step={2} />
        </div>
      )}
    </section>
  );
}

export default function Page() {
  return (
    <main>
      <Dialog />
    </main>
  );
}
