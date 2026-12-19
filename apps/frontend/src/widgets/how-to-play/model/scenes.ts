type Piece = {
  size: { width: number; height: number };
  facing: 0 | 90 | -90 | 180;
  shift: number;
};

type Scene = { mark: "cross" | "check"; axis: "x" | "y"; pieces: [Piece, Piece] };

const SMALL_PHONE = { height: 44, width: 80 };
const PHONE = { height: 48, width: 86 };
const LARGE_PHONE = { height: 62, width: 108 };
const TABLET = { height: 122, width: 92 };

const CYCLE_SECONDS = 10.8;
const APPROACH = 14;

const scenes: Scene[] = [
  {
    axis: "x",
    mark: "cross",
    pieces: [
      { facing: -90, shift: 0, size: PHONE },
      { facing: 0, shift: 0, size: TABLET },
    ],
  },
  {
    axis: "x",
    mark: "check",
    pieces: [
      { facing: -90, shift: 0, size: SMALL_PHONE },
      { facing: 90, shift: 0, size: LARGE_PHONE },
    ],
  },
  {
    axis: "y",
    mark: "cross",
    pieces: [
      { facing: 0, shift: -10, size: PHONE },
      { facing: 180, shift: 14, size: LARGE_PHONE },
    ],
  },
];

const offset = (axis: Scene["axis"], along: number, shift: number) =>
  axis === "x" ? `${along}px ${shift}px` : `${shift}px ${along}px`;

export const SCENES = scenes.map(({ axis, mark, pieces }, index) => ({
  axis,
  delay: `${(index * CYCLE_SECONDS) / scenes.length}s`,
  mark,
  pieces: pieces.map(({ size, facing, shift }, slot) => {
    const side = slot === 0 ? -1 : 1;
    const near = (side * (axis === "x" ? size.width : size.height)) / 2;
    return {
      facing,
      far: offset(axis, near + side * APPROACH, shift),
      key: `${index} ${side}`,
      near: offset(axis, near, shift),
      size,
    };
  }),
}));
