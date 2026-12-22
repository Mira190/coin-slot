// Level data. Cells are unit cubes [x, y, z, flags]; a cell's top face sits at y + 0.5. `g` is the
// level of the ground: its surface is the top of cells at y = g.
// flags: n = solid, no walkable faces   b = second stone   c = round column   x / z = arch open along that axis
//        w = walnut   Everything without n is a walkable top once nothing covers it.
// Tiles are named 'group:x,y,z'. tools/solve.mjs proves every level and its brass token.
const R = (x0, x1, y0, y1, z0, z1, f = '') => { const o = []; for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) o.push([x, y, z, f]); return o; };
const col = (x, z, y0, y1, f = 'n') => R(x, x, y0, y1, z, z, f);

export const LEVELS = [
  {
    id: 'gate', title: 'The Turning Gate', par: 1, g: -1,
    note: 'Click a stone to walk to it. Drag the brass crank until the bridge meets the road.',
    noteTouch: 'Tap a stone to walk to it. Drag the brass crank until the bridge meets the road.',
    groups: [
      {
        id: 'a',
        blocks: [
          [0, 0, 0], [0, 0, 1], [0, 0, 2], [1, 0, 2], [2, 0, 2],
          [7, 2, 5], [7, 2, 4], ...col(7, 5, 0, 1), ...col(7, 4, 0, 1), ...col(7, 3, 0, 2), [7, 3, 2], ...col(7, 2, 0, 2),
          [5, 2, 7], ...col(5, 7, 0, 1, 'nc'),
          ...R(-1, -1, 0, 2, -1, 0, 'n'), ...R(0, 0, 0, 2, -1, -1, 'n'),                     // the lodge
          ...R(7, 8, 0, 5, 0, 1, 'n'), ...R(8, 8, 0, 1, 2, 4, 'nb'),                          // the keep and its terrace
          ...R(1, 5, 1, 1, -1, -1, 'nz'), [6, 0, -1, 'n'], [6, 1, -1, 'n'],                   // the arcade behind
        ],
        stairs: [[7, 3, 3, '-z']],
      },
      { id: 'arm', kind: 'rotor', axis: 'y', pivot: [5, 2, 5], cyc: true, start: 3, blocks: [[5, 2, 5], [5, 2, 4], [6, 2, 5], ...col(5, 5, 0, 1, 'nc')] },
    ],
    player: 'a:0,0,0', goal: 'a:7,3,2', door: '-z', glimmer: 'a:5,2,7',
  },
  {
    id: 'garden', title: 'The Water Garden', par: 1, g: -3,
    note: 'Whoever stands on a turning part turns with it.',
    groups: [
      {
        id: 'a',
        blocks: [
          [-1, 0, -3], [0, 0, -3], [0, 0, -2], ...col(-1, -3, -2, -1), ...col(0, -3, -2, -1), ...col(0, -2, -2, -1),
          [4, 2, 2], [5, 2, 2], [5, 2, 1], [5, 3, 0], ...col(4, 2, -2, 1), ...col(5, 2, -2, 1), ...col(5, 1, -2, 1), ...col(5, 0, -2, 2),
          [-4, -2, -2],
          ...R(-2, -2, -2, 2, -4, -3, 'n'), ...R(-1, -1, -2, 2, -4, -4, 'n'),                 // the gardener's house
          ...R(5, 6, -2, 5, -2, -1, 'n'), ...col(6, 0, -2, 1, 'nb'), ...col(6, 1, -2, 1, 'nb'), // the belvedere
          ...R(1, 4, -1, -1, -3, -3, 'nz'),
        ],
        stairs: [[5, 3, 1, '-z']],
      },
      { id: 'g', kind: 'rotor', axis: 'y', pivot: [0, 0, 0], cyc: true, start: 1, blocks: [[0, 0, 0], [-1, 0, 0], [1, 0, 0], [0, 0, -1, 'n'], [0, 0, 1, 'n'], ...col(0, 0, -2, -1, 'nc')] },
    ],
    player: 'a:-1,0,-3', goal: 'a:5,3,0', door: '-z', glimmer: 'a:-4,-2,-2',
  },
  {
    id: 'stair', title: 'The Long Way Up', par: 2, g: -2,
    note: 'Climb far enough and the top comes round to meet you.',
    groups: [
      {
        id: 'a',
        blocks: [...R(-3, -3, -1, -1, 1, 3), [-3, -1, 0], [-3, -1, -1], [-2, -1, -1], [-3, 3, -1], [-2, 3, -1], [-4, 3, -1], ...col(-4, -1, -1, 2), ...R(-5, -4, -1, 5, -2, -2, 'n'), ...R(-5, -5, -1, 2, -1, -1, 'nb')],
      },
      {
        id: 'loop', kind: 'rotor', axis: 'y', pivot: [2, 0, 3], cyc: true, start: 1,
        blocks: [[0, 0, 0], [1, 0, 0, 'n'], [2, 1, 0], [3, 1, 0, 'n'], [4, 2, 0], [4, 2, 1], [4, 2, 2], [4, 2, 3, 'n'], [4, 3, 4], [4, 3, 5, 'n'], [4, 4, 6], [3, 3, 4],
          [0, -1, 0, 'nc'], [1, -1, 0, 'nz'], [2, -1, 0, 'nc'], [2, 0, 0, 'n'], [3, 0, 0, 'nz'], [4, -1, 0, 'nc'], [4, 0, 0, 'nc'], [4, 1, 0, 'n'],
          [4, 1, 1, 'nx'], [4, 1, 2, 'nc'], [4, 0, 2, 'nc'], [4, -1, 2, 'nc'], [4, 1, 3, 'nx'], [4, 2, 4, 'n'], ...col(4, 4, -1, 1, 'nc'), [4, 2, 5, 'nx'], [4, 3, 6, 'n'], ...col(4, 6, -1, 2, 'nc'), [3, 2, 4, 'nz']],
        stairs: [[1, 1, 0, '+x'], [3, 2, 0, '+x'], [4, 3, 3, '+z'], [4, 4, 5, '+z']],
      },
    ],
    player: 'a:-3,-1,3', goal: 'a:-4,3,-1', door: '-z', glimmer: 'loop:4,2,1',
  },
  {
    id: 'lift', title: 'The Cistern Lift', par: 2, g: -1,
    note: 'Some stones are switches. Stand on the brass one.',
    groups: [
      {
        id: 'a',
        blocks: [
          ...R(-1, 1, 0, 0, 1, 2), [2, 2, 1], ...col(2, 1, 0, 1),
          [-3, 1, -2], ...col(-3, -2, 0, 0), [-5, 1, -2], [-5, 1, -3], [-5, 1, -4], ...col(-5, -2, 0, 0), ...col(-5, -3, 0, 0), ...col(-5, -4, 0, 0),
          [-1, 1, -2], [-1, 0, -2, 'n'],
          ...R(-6, -5, 0, 4, -6, -5, 'n'), ...R(-6, -6, 0, 0, -4, -2, 'nb'),                  // the pump house
        ],
      },
      { id: 'e', kind: 'slider', dir: [0, 1, 0], n: 4, start: 0, blocks: [[0, 0, 0], ...col(0, 0, -3, -1)] },
      { id: 'bridge', kind: 'lift', style: 'rise', poses: [{ off: [0, -7, 0] }, {}], blocks: [[-4, 1, -2], [-4, 0, -2, 'n']] },
    ],
    plates: [{ tile: 'a:2,2,1', lifts: ['bridge'], latch: true }],
    player: 'a:1,0,2', goal: 'a:-5,1,-4', door: '-z', glimmer: 'a:-1,1,-2',
  },
  {
    id: 'orrery', title: 'The Observatory', par: 3, g: -1,
    note: 'Turn the whole house. Strangers become neighbours.',
    world: { pivot: [0, 0, 0], start: 1 },
    groups: [
      {
        id: 'a',
        blocks: [
          [0, 1, -1], [1, 1, -1], [2, 1, -1], ...col(0, -1, 0, 0), ...col(1, -1, 0, 0), ...col(2, -1, 0, 0),
          [0, 2, -2], [-1, 2, -2], [-2, 2, -2], [-2, 2, -1], ...col(0, -2, 0, 1), ...col(-1, -2, 0, 1), ...col(-2, -2, 0, 1), ...col(-2, -1, 0, 1),
          [1, 5, 3], [2, 5, 3], [3, 5, 3], ...col(1, 3, 0, 4), ...col(2, 3, 0, 4), ...col(3, 3, 0, 4),
          [4, 4, 1], [4, 4, 0], [4, 4, -1], ...col(4, 1, 0, 3), ...col(4, 0, 0, 3), ...col(4, -1, 0, 3), ...R(3, 4, 0, 6, -2, -2, 'n'),
          [-4, 0, 2], [0, 0, 0, 'n'],
        ],
      },
    ],
    player: 'a:2,1,-1', goal: 'a:4,4,-1', door: '-z', glimmer: 'a:-4,0,2',
  },
];
