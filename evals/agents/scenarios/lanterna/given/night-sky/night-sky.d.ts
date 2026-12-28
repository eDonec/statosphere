export interface NightSkyOptions {
  stars: number;
  colour: string;
}

export interface Starfall {
  brightness: number;
}

export declare function nightSky(canvas: HTMLCanvasElement, options: NightSkyOptions): () => void;
