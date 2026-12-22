function Card() {
  return <button onClick={() => console.log("card")}>Card</button>;
}

export function Page() {
  return <main><Card load="visible" /></main>;
}
