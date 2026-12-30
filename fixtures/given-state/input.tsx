import type { Children } from "statosphere";

interface Given {
  payload: string | null;
  onReset?: () => void;
}

const Size = $context.live<{ size: string }>();

function Popup({ children }: { children?: Children | ((given: Given) => Children) }) {
  let payload = $state<string | null>(null);
  return (
    <div>
      <button type="button" onClick={() => (payload = "one")}>One</button>
      <section>{typeof children === "function" ? children({ payload, onReset: () => (payload = null) }) : children}</section>
    </div>
  );
}

function Late({ render }: { render: (given: { step: number }) => JSX.Element }) {
  let step = $state(1);
  return <p onClick={() => (step += 1)}>{render({ step })}</p>;
}

function Sizes({ children }: { children: Children }) {
  let size = $state("m");
  return (
    <div onClick={() => (size += "l")}>
      <Size.Provider value={{ size }}>{children}</Size.Provider>
    </div>
  );
}

const renderStep = ({ step }: { step: number }) => <b>{step}</b>;

export default function Page({ label = "Chosen" }: { label?: string }) {
  return (
    <main>
      <Sizes>
        <Popup>
          {({ payload, onReset }) => {
            const context = $use(Size);
            const id = $id();
            return (
              <form class={context.size}>
                <label for={id}>{label} {payload ?? "none"}</label>
                <input id={id} />
                <button type="button" onClick={onReset}>Reset</button>
              </form>
            );
          }}
        </Popup>
      </Sizes>
      <Popup><i>Plain</i></Popup>
      <Late render={renderStep} />
    </main>
  );
}
