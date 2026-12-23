const plans = ["free", "pro", "team"];

export function Plans({ name }: { name: string }) {
  let plan = $state("free");
  return (
    <fieldset class="plans">
      <legend>{name}</legend>
      {plans.map((option) => (
        <label>
          <input type="radio" name={name} value={option} checked={plan === option} onChange={() => (plan = option)} />
          {option}
        </label>
      ))}
      <button type="button" onClick={() => (plan = "team")}>Team</button>
      <button type="button" onClick={() => (plan = "")}>None</button>
      <output>{plan}</output>
    </fieldset>
  );
}
