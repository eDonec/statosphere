export function Media({ sizes, plan }: { sizes: number[]; plan: string | undefined }) {
  let step = $state(0);
  return (
    <section>
      <button type="button" onClick={() => (step += 1)}>Next</button>
      <iframe title="Plan" src={step > 1 ? undefined : "/plan.html"} />
      <iframe title="Given" src={step > 0 ? plan : null} />
      <img alt="" src={sizes.length + step} />
      <object data={step > 1 ? "/b.svg" : "/a.svg"}>Drawing</object>
      <video poster={step > 1 ? "/b.png" : "/a.png"} />
      <a href={step > 1 ? "/b" : "/a"}>Page</a>
    </section>
  );
}

export default function Page() {
  return <main><Media sizes={[1, 2]} plan="/given.html" /></main>;
}
