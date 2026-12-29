import type { Children } from "statosphere";

const Bar = $context<{ value: number }>({ value: 0 });

function Progress({ value, children }: { value: number; children: Children }) {
  return (
    <div>
      <Bar.Provider value={{ value }}>{children}</Bar.Provider>
    </div>
  );
}

function ProgressValue({ look, children }: { look?: string; children?: (value: number) => Children }) {
  const bar = $use(Bar);
  return (
    <span class="value" title={look}>
      {children ? children(bar.value) : bar.value}
    </span>
  );
}

function Share({ value, children }: { value: number; children?: (value: string) => Children }) {
  const text = $derived(`${value}%`);
  return <b>{!children ? text : children(text)}</b>;
}

export default function App() {
  let sent = $state(10);
  return (
    <section>
      <button type="button" onClick={() => (sent += 10)}>
        More
      </button>
      <Progress value={sent}>
        <ProgressValue look={`sent ${sent}`} />
      </Progress>
      <Progress value={50}>
        <ProgressValue look={`beside ${sent}`}>{(value) => `${value} of 100`}</ProgressValue>
      </Progress>
      <Share value={sent} />
      {sent > 10 && (
        <p>
          <Share value={5}>{(text) => `about ${text}`}</Share>
        </p>
      )}
    </section>
  );
}
