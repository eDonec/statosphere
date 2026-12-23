export function Nested() {
  let log = $state<string[]>([]);
  const note = (text: string) => (log = [...log, text]);
  return (
    <section class="nested" onClickCapture={() => note("root capture")} onClick={() => note("root")}>
      <div onClick={(e) => note(`middle ${e.currentTarget.localName}`)}>
        <button type="button" class="plain" onClick={(e) => note(`inner ${e.currentTarget.localName}`)}><b>Plain</b></button>
        <button type="button" class="stop" onClick={(e) => { e.stopPropagation(); note("stopped"); }}><b>Stop</b></button>
        <button type="button" class="off" disabled onClick={() => note("disabled")}><b>Off</b></button>
      </div>
      <output>{log.join(", ")}</output>
    </section>
  );
}
