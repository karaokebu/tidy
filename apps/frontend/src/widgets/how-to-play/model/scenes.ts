type Piece = {
  size: { width: number; height: number };
  turn: 0 | 90 | -90;
  tilt: 0 | -90;
  shift: number;
};

type Scene = { mark: "cross" | "check"; axis: "x" | "y"; pieces: [Piece, Piece] };

const CYCLE_SECONDS = 10.8;
const APPROACH = 14;

const scenes: Scene[] = [
  {
    axis: "x",
    mark: "cross",
    pieces: [
      { shift: 0, size: { height: 96, width: 48 }, tilt: 0, turn: 0 },
      { shift: 0, size: { height: 96, width: 48 }, tilt: -90, turn: 0 },
    ],
  },
  {
    axis: "x",
    mark: "check",
    pieces: [
      { shift: 0, size: { height: 96, width: 48 }, tilt: 0, turn: 0 },
      { shift: 0, size: { height: 48, width: 96 }, tilt: 0, turn: 90 },
    ],
  },
  {
    axis: "y",
    mark: "cross",
    pieces: [
      { shift: -10, size: { height: 48, width: 86 }, tilt: 0, turn: -90 },
      { shift: 14, size: { height: 62, width: 108 }, tilt: 0, turn: 90 },
    ],
  },
];

const offset = (axis: Scene["axis"], along: number, shift: number) =>
  axis === "x" ? `${along}px ${shift}px` : `${shift}px ${along}px`;

export const SCENES = scenes.map(({ axis, mark, pieces }, index) => ({
  axis,
  delay: `${(index * CYCLE_SECONDS) / scenes.length}s`,
  mark,
  pieces: pieces.map(({ size, turn, tilt, shift }, slot) => {
    const side = slot === 0 ? -1 : 1;
    const near = (side * (axis === "x" ? size.width : size.height)) / 2;
    const reach = (side * ((axis === "x") === (tilt === 0) ? size.width : size.height)) / 2;
    return {
      crop: axis === "x" ? `${-reach} 0` : `0 ${-reach}`,
      far: offset(axis, near + side * APPROACH, shift),
      key: `${index} ${side}`,
      near: offset(axis, near, shift),
      size,
      tilt,
      turn,
    };
  }),
}));
