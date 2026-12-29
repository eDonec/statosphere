import { Progress, ProgressValue } from "./progress.tsx";

export function Upload() {
  let sent = $state(10);
  return (
    <div>
      <button type="button" onClick={() => (sent += 10)}>
        More
      </button>
      <Progress value={sent}>
        <ProgressValue>{(value) => <b>{value} of 100</b>}</ProgressValue>
      </Progress>
      <Progress value={50}>
        <ProgressValue>{(value) => <b>{value} of 100</b>}</ProgressValue>
      </Progress>
    </div>
  );
}
