export interface TideOptions {
  /** Heights in metres, evenly spaced from midnight to midnight. At least two. */
  heights: readonly number[];
  unit?: "m" | "ft";
  label?: string;
}

/** `height` is in the unit of the chart, `minutes` counts from midnight. */
export interface TideHover {
  minutes: number;
  height: number;
  unit: "m" | "ft";
}

export interface TideChart {
  update(options: Partial<TideOptions>): void;
  destroy(): void;
}

export function tideChart(element: HTMLElement, options: TideOptions): TideChart;
