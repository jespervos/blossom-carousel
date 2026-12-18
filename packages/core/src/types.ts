export interface HasOverflow {
  x: boolean;
  /** @deprecated Blossom only tracks horizontal overflow. */
  y: boolean;
}

export interface SnapPosition {
  target: HTMLElement | null;
  x: number;
  width?: number | undefined;
}

export interface CarouselOptions {
  repeat?: boolean;
}

export type AlignOption = "start" | "center" | "end";
