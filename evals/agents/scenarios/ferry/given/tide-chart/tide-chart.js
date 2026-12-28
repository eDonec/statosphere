// Draws a tide curve into an element. Written by the harbour office.
export function tideChart(element, options) {
  let { heights, unit = "m", label = "Tide" } = options;
  const canvas = document.createElement("canvas");
  canvas.setAttribute("role", "img");
  element.append(canvas);

  const factor = () => (unit === "ft" ? 3.28084 : 1);

  function draw() {
    const width = Math.max(200, element.clientWidth || 600);
    const height = 180;
    canvas.width = width;
    canvas.height = height;
    canvas.setAttribute("aria-label", label);
    const context = canvas.getContext("2d");
    if (context === null) return;
    const top = Math.max(...heights, 1);
    context.clearRect(0, 0, width, height);
    context.strokeStyle = getComputedStyle(element).color;
    context.lineWidth = 2;
    context.beginPath();
    heights.forEach((value, at) => {
      const x = (at / (heights.length - 1)) * width;
      const y = height - 10 - (value / top) * (height - 30);
      if (at === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.stroke();
    element.dataset.unit = unit;
    element.dataset.draws = String(Number(element.dataset.draws ?? 0) + 1);
  }

  function move(event) {
    const box = canvas.getBoundingClientRect();
    const share = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
    const at = Math.round(share * (heights.length - 1));
    const minutes = Math.round((at / (heights.length - 1)) * 1440);
    element.dispatchEvent(new CustomEvent("tidehover", { bubbles: true, detail: { minutes, height: heights[at] * factor(), unit } }));
  }

  canvas.addEventListener("pointermove", move);
  const observer = new ResizeObserver(draw);
  observer.observe(element);
  element.dataset.charts = String(Number(element.dataset.charts ?? 0) + 1);
  draw();

  return {
    update(next) {
      ({ heights = heights, unit = unit, label = label } = next);
      draw();
    },
    destroy() {
      observer.disconnect();
      canvas.removeEventListener("pointermove", move);
      canvas.remove();
    },
  };
}
