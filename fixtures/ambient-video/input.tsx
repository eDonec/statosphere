type Props = { src: string; poster: string; label: string };

export function AmbientVideo({ src, poster, label }: Props) {
  let inView = $state(false);
  let paused = $state(false);
  const video = $ref<HTMLVideoElement>();

  $client(() => {
    const io = new IntersectionObserver(([entry]) => (inView = entry.isIntersecting));
    io.observe(video);
    return () => io.disconnect();
  });

  $effect(() => {
    if (inView && !paused) video.play();
    else video.pause();
  });

  return (
    <figure>
      <video ref={video} src={src} poster={poster} muted loop playsinline />
      <button aria-label={label} aria-pressed={paused} onClick={() => (paused = !paused)} />
    </figure>
  );
}

export default function Page() {
  return <AmbientVideo src="/clip.webm" poster="/clip.jpg" label="Pause" />;
}
