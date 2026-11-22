function Box(props: { "data-r"?: string }) {
  return <p>{props["data-r"]}</p>;
}

export function Card() {
  return (
    <div data-role="x">
      <Box data-r="x" />
    </div>
  );
}
