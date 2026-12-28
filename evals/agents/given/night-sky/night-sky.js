export function nightSky(canvas, { stars, colour }) {
  const pen = canvas.getContext("2d");
  const sky = Array.from({ length: stars }, () => ({ x: Math.random(), y: Math.random(), size: Math.random() * 2 }));
  const draw = () => {
    if (pen === null) return;
    pen.clearRect(0, 0, canvas.width, canvas.height);
    pen.fillStyle = colour;
    for (const { x, y, size } of sky) pen.fillRect(x * canvas.width, y * canvas.height, size, size);
  };
  const fall = () => {
    draw();
    canvas.dispatchEvent(new CustomEvent("starfall", { bubbles: true, detail: { brightness: Math.ceil(Math.random() * 5) } }));
  };
  draw();
  const timer = setInterval(fall, 1500);
  return () => clearInterval(timer);
}
