export function Counter() {
  let count = $state(0);
  return (
    <button
      onClick={() => {
        if (count > 3) console.log("big");
        count += 1;
      }}
    >
      +
    </button>
  );
}
