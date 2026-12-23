export const $Swatch = ($row, { color, width }) => {
  $row.style.setProperty("color", color);
  $row.style.setProperty("width", `${width}px`);
  $row.textContent = color;
};
