function Pair() {
  let a = $state(1)
  let b = $state(1)
  const both = () => {
    a = 2
    b = 2
  }
  return (
    <p class="pair">
      <button type="button" onClick={both}>Go</button>
      <output>{a} {b}</output>
    </p>
  )
}

function Steps() {
  const seen: string[] = []
  let count = $state(0)
  let last = $state(0)
  let runs = $state(0)
  const twice = $derived(count * 2)
  $effect(() => {
    twice
    runs = twice
  })
  ;["first", "second"].forEach((name) => seen.push(name))
  const go = async () => {
    if (count === 0) count = 1
    else count++
    last = twice
    await Promise.resolve()
    ;[count, last] = [last, count]
    count += 10
    last--
  }
  return (
    <p class="steps" title={seen.join()}>
      <button type="button" onClick={go}>Step</button>
      <output>{`${count} ${last} ${twice} ${runs}`}</output>
    </p>
  )
}

export default function Page() {
  return (
    <main>
      <Pair />
      <Steps />
    </main>
  )
}
