function Card({ className }: { className: string }) {
  return <div class={className}>Card</div>;
}

export default function Page() {
  return (
    <main>
      <Card className="card" />
      <svg viewBox="0 0 10 10"></svg>
    </main>
  );
}
