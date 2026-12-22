export function Signup() {
  let error = $state<{ message: string } | null>(null);
  const email = $ref<HTMLInputElement>();

  function submit(e: SubmitEvent) {
    e.preventDefault();
    error = email.value.includes("@") ? null : { message: `"${email.value}" is not an email address` };
  }

  return (
    <form onSubmit={submit}>
      <input ref={email} type="email" />
      {error && <p class="error" role="alert">{error.message}</p>}
      <button>Sign up</button>
    </form>
  );
}

export default function Page() {
  return <main><Signup /></main>;
}
