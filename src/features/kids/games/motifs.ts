export interface KidPoint {
  x: number;
  y: number;
}

export interface KidPiece {
  path: string;
  label: KidPoint;
  contains: (x: number, y: number) => boolean;
}

type Speed = () => number;

const TAU = Math.PI * 2;

function roll(seed: number): Speed {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function clamp(value: number, least: number, most: number): number {
  return Math.max(least, Math.min(most, value));
}

function holds(points: KidPoint[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const a = points[i];
    const b = points[j];
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function outline(points: KidPoint[]): string {
  const head = `M ${round(points[0].x)} ${round(points[0].y)}`;
  const rest = points
    .slice(1)
    .map((one) => ` L ${round(one.x)} ${round(one.y)}`)
    .join("");
  return `${head}${rest} Z`;
}

function piece(points: KidPoint[], label: KidPoint): KidPiece {
  return {
    path: outline(points),
    label,
    contains: (x: number, y: number) => holds(points, x, y),
  };
}

function ring(x: number, y: number, r: number, steps: number): KidPoint[] {
  return Array.from({ length: steps }, (_, i) => {
    const a = (i * TAU) / steps;
    return { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r };
  });
}

function star(centre: KidPoint, radius: number): KidPoint[] {
  return Array.from({ length: 5 }, (_, i) => {
    const a = -Math.PI / 2 + (i * TAU) / 5;
    return { x: centre.x + Math.cos(a) * radius, y: centre.y + Math.sin(a) * radius };
  });
}

class Sheet {
  readonly size: number;
  readonly budget: number;
  readonly roll: Speed;
  private readonly middle: KidPoint;
  private readonly span: number;

  constructor(size: number, budget: number, roll: Speed) {
    this.size = size;
    this.budget = budget;
    this.roll = roll;
    this.middle = { x: size / 2, y: size / 2 };
    this.span = (size / 2) * 0.92;
  }

  at(x: number, y: number): KidPoint {
    return { x: this.middle.x + x * this.span, y: this.middle.y + y * this.span };
  }

  reach(v: number): number {
    return v * this.span;
  }

  circle(x: number, y: number, r: number): KidPoint[] {
    const centre = this.at(x, y);
    return ring(centre.x, centre.y, this.reach(r), 40);
  }

  oval(x: number, y: number, rx: number, ry: number, turn = 0): KidPoint[] {
    const centre = this.at(x, y);
    const ax = this.reach(rx);
    const ay = this.reach(ry);
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    return Array.from({ length: 56 }, (_, i) => {
      const a = (i * TAU) / 56;
      const dx = Math.cos(a) * ax;
      const dy = Math.sin(a) * ay;
      return {
        x: centre.x + dx * cos - dy * sin,
        y: centre.y + dx * sin + dy * cos,
      };
    });
  }

  poly(points: readonly KidPoint[]): KidPoint[] {
    return points.map((one) => this.at(one.x, one.y));
  }

  wedge(x: number, y: number, r0: number, r1: number, a0: number, a1: number): KidPoint[] {
    const centre = this.at(x, y);
    const outer = this.reach(r1);
    const inner = this.reach(r0);
    const sweep = a1 - a0;
    const steps = clamp(Math.ceil(Math.abs(sweep) / (Math.PI / 24)), 4, 96);
    const points: KidPoint[] = [];
    for (let i = 0; i <= steps; i += 1) {
      const a = a0 + (sweep * i) / steps;
      points.push({ x: centre.x + Math.cos(a) * outer, y: centre.y + Math.sin(a) * outer });
    }
    for (let i = steps; i >= 0; i -= 1) {
      const a = a0 + (sweep * i) / steps;
      points.push({ x: centre.x + Math.cos(a) * inner, y: centre.y + Math.sin(a) * inner });
    }
    return points;
  }

  bar(a: KidPoint, b: KidPoint, width: number): KidPoint[] {
    const from = this.at(a.x, a.y);
    const to = this.at(b.x, b.y);
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
    const half = Math.hypot(to.x - from.x, to.y - from.y) / 2;
    const r = this.reach(width) / 2;
    const dirX = Math.cos(angle);
    const dirY = Math.sin(angle);
    const cap = 8;
    const points: KidPoint[] = [];
    for (let i = 0; i <= cap; i += 1) {
      const a = angle - Math.PI / 2 + (Math.PI * i) / cap;
      points.push({
        x: mid.x + dirX * half + Math.cos(a) * r,
        y: mid.y + dirY * half + Math.sin(a) * r,
      });
    }
    for (let i = 0; i <= cap; i += 1) {
      const a = angle + Math.PI / 2 + (Math.PI * i) / cap;
      points.push({
        x: mid.x - dirX * half + Math.cos(a) * r,
        y: mid.y - dirY * half + Math.sin(a) * r,
      });
    }
    return points;
  }

  centrePiece(): KidPiece {
    return piece(this.circle(0, 0, 0.16), this.middle);
  }

  finish(drawn: KidPiece[], pieces: number): KidPiece[] {
    const out = drawn.slice();
    if (!out.some((one) => one.contains(this.middle.x, this.middle.y))) {
      out.unshift(this.centrePiece());
    }
    if (out.length > pieces) return out.slice(0, pieces);
    const short = pieces - out.length;
    for (let i = 0; i < short; i += 1) {
      let spot: KidPoint | null = null;
      let size = 0;
      for (let attempt = 0; attempt < 12 && spot === null; attempt += 1) {
        const share = (i + 0.5) / short + attempt * 0.037;
        const angle = share * TAU;
        const radius = attempt % 2 === 0 ? 0.92 : 0.99;
        const candidate = this.at(Math.cos(angle) * radius, Math.sin(angle) * radius);
        if (out.some((one) => one.contains(candidate.x, candidate.y))) continue;
        spot = candidate;
        size = this.reach(0.052 + this.roll() * 0.018);
      }
      if (spot === null) {
        spot = this.at(
          Math.cos((i / short) * TAU) * 0.94,
          Math.sin((i / short) * TAU) * 0.94,
        );
      }
      if (size === 0) size = this.reach(0.055);
      const points = i % 3 === 0 ? star(spot, size) : ring(spot.x, spot.y, size, 40);
      out.push(piece(points, spot));
    }
    return out;
  }
}

function flower(s: Sheet): KidPiece[] {
  const petals = clamp(s.budget - 4, 7, 26);
  const lean = s.roll() * 0.5;
  const out: KidPiece[] = [
    piece(s.bar({ x: 0, y: 0.1 }, { x: 0, y: 0.86 }, 0.1), s.at(0, 0.55)),
    piece(s.oval(-0.28, 0.55, 0.22, 0.11, -0.5), s.at(-0.28, 0.55)),
    piece(s.oval(0.3, 0.4, 0.22, 0.11, 0.5), s.at(0.3, 0.4)),
  ];
  for (let at = 0; at < petals; at += 1) {
    const angle = lean + (at * TAU) / petals;
    const x = Math.cos(angle) * 0.44;
    const y = Math.sin(angle) * 0.44 - 0.12;
    out.push(piece(s.oval(x, y, 0.26, 0.16, angle), s.at(x, y)));
  }
  out.push(piece(s.circle(0, -0.12, 0.24), s.at(0, -0.12)));
  return out;
}

function sun(s: Sheet): KidPiece[] {
  const rays = clamp(s.budget - 1, 8, 28);
  const out: KidPiece[] = [];
  for (let at = 0; at < rays; at += 1) {
    const a = (at * TAU) / rays;
    const w = 0.13;
    const a0 = a - 0.09;
    const a1 = a + 0.09;
    out.push(
      piece(
        s.poly([
          { x: Math.cos(a0) * 0.55, y: Math.sin(a0) * 0.55 },
          { x: Math.cos(a1) * 0.55, y: Math.sin(a1) * 0.55 },
          { x: Math.cos(a + w) * 0.98, y: Math.sin(a + w) * 0.98 },
          { x: Math.cos(a - w) * 0.98, y: Math.sin(a - w) * 0.98 },
        ]),
        s.at(Math.cos(a) * 0.78, Math.sin(a) * 0.78),
      ),
    );
  }
  out.push(piece(s.circle(0, 0, 0.52), s.at(0, 0)));
  return out;
}

function fish(s: Sheet): KidPiece[] {
  const out: KidPiece[] = [
    piece(s.oval(-0.06, 0, 0.62, 0.42), s.at(-0.06, 0)),
    piece(
      s.poly([
        { x: 0.5, y: 0 },
        { x: 0.98, y: -0.42 },
        { x: 0.92, y: 0.06 },
        { x: 0.98, y: 0.46 },
      ]),
      s.at(0.78, 0.02),
    ),
    piece(
      s.poly([
        { x: -0.1, y: -0.38 },
        { x: 0.18, y: -0.34 },
        { x: -0.02, y: -0.82 },
      ]),
      s.at(0.04, -0.55),
    ),
    piece(
      s.poly([
        { x: -0.1, y: 0.38 },
        { x: 0.18, y: 0.34 },
        { x: -0.02, y: 0.82 },
      ]),
      s.at(0.04, 0.55),
    ),
    piece(s.circle(-0.44, -0.1, 0.13), s.at(-0.44, -0.1)),
    piece(s.oval(-0.2, 0.02, 0.22, 0.07, 0.2), s.at(-0.2, 0.02)),
    piece(s.oval(0.14, -0.02, 0.22, 0.07, -0.2), s.at(0.14, -0.02)),
  ];
  for (let at = 0; at < 3; at += 1) {
    const x = -0.42 + at * 0.16;
    const y = -0.8 - at * 0.1;
    out.push(piece(s.circle(x, y, 0.07), s.at(x, y)));
  }
  const scales = clamp(s.budget - 10, 0, 12);
  for (let at = 0; at < scales; at += 1) {
    const x = -0.44 + (at % 4) * 0.2;
    const y = -0.18 + Math.floor(at / 4) * 0.18;
    out.push(piece(s.circle(x, y, 0.055), s.at(x, y)));
  }
  return out;
}

function butterfly(s: Sheet): KidPiece[] {
  const out: KidPiece[] = [
    piece(s.oval(-0.44, -0.44, 0.42, 0.34, -0.5), s.at(-0.5, -0.5)),
    piece(s.oval(0.44, -0.44, 0.42, 0.34, 0.5), s.at(0.5, -0.5)),
    piece(s.oval(-0.38, 0.34, 0.34, 0.26, 0.4), s.at(-0.44, 0.38)),
    piece(s.oval(0.38, 0.34, 0.34, 0.26, -0.4), s.at(0.44, 0.38)),
    piece(s.oval(0, 0, 0.12, 0.56), s.at(0, 0.12)),
    piece(s.circle(0, -0.56, 0.15), s.at(0, -0.56)),
  ];
  for (const side of [-1, 1]) {
    out.push(
      piece(
        s.bar({ x: 0, y: -0.64 }, { x: side * 0.3, y: -0.98 }, 0.05),
        s.at(side * 0.16, -0.82),
      ),
    );
    out.push(piece(s.circle(side * 0.34, -0.62, 0.09), s.at(side * 0.34, -0.62)));
    out.push(piece(s.circle(side * 0.36, 0.34, 0.09), s.at(side * 0.36, 0.34)));
  }
  const spots = clamp(s.budget - 10, 0, 10);
  for (let at = 0; at < spots; at += 1) {
    const side = at % 2 === 0 ? -1 : 1;
    const x = side * (0.3 + (at % 4) * 0.08);
    const y = Math.floor(at / 2) % 2 === 0 ? -0.44 : 0.3;
    out.push(piece(s.circle(x, y, 0.055), s.at(x, y)));
  }
  return out;
}

function house(s: Sheet): KidPiece[] {
  return [
    piece(
      s.poly([
        { x: -0.78, y: -0.18 },
        { x: 0, y: -0.92 },
        { x: 0.78, y: -0.18 },
      ]),
      s.at(0, -0.44),
    ),
    piece(
      s.poly([
        { x: -0.66, y: -0.18 },
        { x: 0.66, y: -0.18 },
        { x: 0.66, y: 0.78 },
        { x: -0.66, y: 0.78 },
      ]),
      s.at(0, 0.36),
    ),
    piece(s.oval(-0.3, 0.18, 0.15, 0.24), s.at(-0.3, 0.18)),
    piece(s.oval(0.3, 0.18, 0.15, 0.24), s.at(0.3, 0.18)),
    piece(
      s.poly([
        { x: -0.16, y: 0.78 },
        { x: 0.16, y: 0.78 },
        { x: 0.16, y: 0.34 },
        { x: -0.16, y: 0.34 },
      ]),
      s.at(0, 0.56),
    ),
    piece(s.circle(0.84, -0.62, 0.18), s.at(0.84, -0.62)),
    piece(s.circle(0.52, -0.7, 0.14), s.at(0.52, -0.7)),
    piece(s.oval(0, 0.92, 0.94, 0.12), s.at(0, 0.92)),
  ];
}

function rocket(s: Sheet): KidPiece[] {
  const out: KidPiece[] = [
    piece(s.oval(0, -0.1, 0.3, 0.62), s.at(0, -0.1)),
    piece(
      s.poly([
        { x: -0.22, y: -0.52 },
        { x: 0.22, y: -0.52 },
        { x: 0, y: -0.98 },
      ]),
      s.at(0, -0.7),
    ),
    piece(s.circle(0, -0.3, 0.15), s.at(0, -0.3)),
    piece(
      s.poly([
        { x: -0.28, y: 0.3 },
        { x: -0.62, y: 0.74 },
        { x: -0.28, y: 0.66 },
      ]),
      s.at(-0.38, 0.55),
    ),
    piece(
      s.poly([
        { x: 0.28, y: 0.3 },
        { x: 0.62, y: 0.74 },
        { x: 0.28, y: 0.66 },
      ]),
      s.at(0.38, 0.55),
    ),
    piece(
      s.poly([
        { x: -0.16, y: 0.52 },
        { x: 0.16, y: 0.52 },
        { x: 0, y: 0.98 },
      ]),
      s.at(0, 0.7),
    ),
  ];
  for (let at = 0; at < 3; at += 1) {
    const x = -0.82 + at * 0.1;
    const y = -0.86 + at * 0.34;
    out.push(piece(s.circle(x, y, 0.055), s.at(x, y)));
  }
  return out;
}

function cat(s: Sheet): KidPiece[] {
  const out: KidPiece[] = [
    piece(s.circle(0, 0.06, 0.62), s.at(0, 0.1)),
    piece(
      s.poly([
        { x: -0.62, y: -0.34 },
        { x: -0.4, y: -0.98 },
        { x: -0.1, y: -0.52 },
      ]),
      s.at(-0.38, -0.58),
    ),
    piece(
      s.poly([
        { x: 0.62, y: -0.34 },
        { x: 0.4, y: -0.98 },
        { x: 0.1, y: -0.52 },
      ]),
      s.at(0.38, -0.58),
    ),
    piece(s.oval(-0.26, -0.02, 0.13, 0.17), s.at(-0.26, -0.02)),
    piece(s.oval(0.26, -0.02, 0.13, 0.17), s.at(0.26, -0.02)),
    piece(
      s.poly([
        { x: -0.08, y: 0.2 },
        { x: 0.08, y: 0.2 },
        { x: 0, y: 0.3 },
      ]),
      s.at(0, 0.23),
    ),
    piece(s.oval(-0.3, 0.46, 0.16, 0.1), s.at(-0.3, 0.46)),
    piece(s.oval(0.3, 0.46, 0.16, 0.1), s.at(0.3, 0.46)),
  ];
  for (const side of [-1, 1]) {
    for (let at = 0; at < 2; at += 1) {
      out.push(
        piece(
          s.bar(
            { x: side * 0.52, y: 0.16 + at * 0.12 },
            { x: side * 0.96, y: 0.1 + at * 0.16 },
            0.045,
          ),
          s.at(side * 0.74, 0.14 + at * 0.14),
        ),
      );
    }
  }
  return out;
}

function tree(s: Sheet): KidPiece[] {
  const out: KidPiece[] = [
    piece(
      s.poly([
        { x: -0.14, y: 0.3 },
        { x: 0.14, y: 0.3 },
        { x: 0.2, y: 0.96 },
        { x: -0.2, y: 0.96 },
      ]),
      s.at(0, 0.64),
    ),
    piece(s.circle(-0.34, -0.16, 0.4), s.at(-0.36, -0.2)),
    piece(s.circle(0.34, -0.16, 0.4), s.at(0.36, -0.2)),
    piece(s.circle(0, -0.54, 0.46), s.at(0, -0.54)),
    piece(s.oval(0, 0.94, 0.92, 0.1), s.at(0, 0.94)),
  ];
  for (let at = 0; at < 3; at += 1) {
    const x = -0.4 + at * 0.4;
    const y = -0.42 + (at % 2 === 1 ? 0.26 : 0);
    out.push(piece(s.circle(x, y, 0.09), s.at(x, y)));
  }
  return out;
}

function balloons(s: Sheet): KidPiece[] {
  const out: KidPiece[] = [];
  const bases = [-0.4, 0.1, 0.52];
  for (let at = 0; at < 3; at += 1) {
    const x = bases[at];
    const y = -0.34 + (at % 2 === 1 ? -0.14 : 0);
    out.push(piece(s.oval(x, y, 0.24, 0.3), s.at(x, y)));
    out.push(
      piece(
        s.poly([
          { x: x - 0.06, y: y + 0.3 },
          { x: x + 0.06, y: y + 0.3 },
          { x, y: y + 0.4 },
        ]),
        s.at(x, y + 0.35),
      ),
    );
  }
  out.push(piece(s.oval(0, 0.94, 0.94, 0.1), s.at(0, 0.94)));
  return out;
}

function cupcake(s: Sheet): KidPiece[] {
  const out: KidPiece[] = [
    piece(
      s.poly([
        { x: -0.52, y: 0.14 },
        { x: 0.52, y: 0.14 },
        { x: 0.34, y: 0.86 },
        { x: -0.34, y: 0.86 },
      ]),
      s.at(0, 0.5),
    ),
    piece(s.circle(-0.26, -0.1, 0.26), s.at(-0.26, -0.1)),
    piece(s.circle(0.26, -0.1, 0.26), s.at(0.26, -0.1)),
    piece(s.circle(0, -0.36, 0.3), s.at(0, -0.36)),
    piece(s.circle(0, -0.72, 0.13), s.at(0, -0.72)),
  ];
  for (let at = 0; at < 4; at += 1) {
    const x = -0.32 + at * 0.21;
    const y = 0.36 + (at % 2 === 1 ? 0.16 : 0);
    out.push(piece(s.circle(x, y, 0.055), s.at(x, y)));
  }
  return out;
}

function umbrella(s: Sheet): KidPiece[] {
  const points = 16;
  const rim: KidPoint[] = Array.from({ length: points }, (_, i) => {
    const angle = Math.PI + (i * Math.PI) / (points - 1);
    return {
      x: Math.cos(angle) * 0.94,
      y: Math.sin(angle) * 0.74 + 0.1,
    };
  });
  const out: KidPiece[] = [
    piece(
      s.poly([
        ...rim,
        { x: 0.62, y: 0.24 },
        { x: 0.32, y: 0.1 },
        { x: 0, y: 0.24 },
        { x: -0.32, y: 0.1 },
        { x: -0.62, y: 0.24 },
      ]),
      s.at(0, -0.24),
    ),
    piece(s.bar({ x: 0, y: 0.2 }, { x: 0, y: 0.84 }, 0.07), s.at(0, 0.52)),
    piece(s.bar({ x: 0, y: 0.84 }, { x: -0.28, y: 0.96 }, 0.07), s.at(-0.15, 0.92)),
  ];
  for (let at = 0; at < 3; at += 1) {
    const x = 0.54 + at * 0.18;
    const y = -0.3 + at * 0.36;
    out.push(piece(s.circle(x, y, 0.065), s.at(x, y)));
  }
  return out;
}

function boat(s: Sheet): KidPiece[] {
  return [
    piece(
      s.poly([
        { x: -0.66, y: 0.28 },
        { x: 0.66, y: 0.28 },
        { x: 0.44, y: 0.68 },
        { x: -0.44, y: 0.68 },
      ]),
      s.at(0, 0.46),
    ),
    piece(
      s.poly([
        { x: 0, y: 0.24 },
        { x: 0, y: -0.86 },
        { x: -0.56, y: 0.24 },
      ]),
      s.at(-0.2, -0.16),
    ),
    piece(
      s.poly([
        { x: 0.08, y: 0.24 },
        { x: 0.08, y: -0.5 },
        { x: 0.56, y: 0.24 },
      ]),
      s.at(0.26, 0.04),
    ),
    piece(s.circle(-0.72, -0.62, 0.2), s.at(-0.72, -0.62)),
    piece(s.oval(0, 0.9, 0.94, 0.16), s.at(0, 0.9)),
  ];
}

function ladybug(s: Sheet): KidPiece[] {
  const out: KidPiece[] = [
    piece(s.oval(0, 0.1, 0.6, 0.56), s.at(0, 0.1)),
    piece(s.circle(0, -0.52, 0.3), s.at(0, -0.52)),
    piece(s.oval(-0.14, -0.56, 0.1, 0.12), s.at(-0.14, -0.56)),
    piece(s.oval(0.14, -0.56, 0.1, 0.12), s.at(0.14, -0.56)),
    piece(s.bar({ x: 0, y: -0.2 }, { x: 0, y: 0.62 }, 0.05), s.at(0, 0.18)),
  ];
  const spots = clamp(s.budget - 5, 4, 14);
  for (let at = 0; at < spots; at += 1) {
    const side = at % 2 === 0 ? -1 : 1;
    const x = side * (0.2 + (at % 4) * 0.09);
    const y = -0.14 + Math.floor(at / 2) * 0.22;
    out.push(piece(s.circle(x, y, 0.085), s.at(x, y)));
  }
  return out;
}

function crown(s: Sheet): KidPiece[] {
  const out: KidPiece[] = [
    piece(
      s.poly([
        { x: -0.82, y: 0.56 },
        { x: 0.82, y: 0.56 },
        { x: 0.82, y: -0.1 },
        { x: 0.46, y: 0.14 },
        { x: 0, y: -0.72 },
        { x: -0.46, y: 0.14 },
        { x: -0.82, y: -0.1 },
      ]),
      s.at(0, 0.2),
    ),
  ];
  for (let at = 0; at < 3; at += 1) {
    const x = -0.52 + at * 0.52;
    out.push(piece(s.circle(x, 0.34, 0.11), s.at(x, 0.34)));
  }
  return out;
}

function kite(s: Sheet): KidPiece[] {
  return [
    piece(
      s.poly([
        { x: 0, y: -0.92 },
        { x: 0.62, y: 0 },
        { x: 0, y: 0.72 },
        { x: -0.62, y: 0 },
      ]),
      s.at(0, -0.06),
    ),
    piece(
      s.poly([
        { x: 0, y: -0.4 },
        { x: 0.24, y: 0 },
        { x: 0, y: 0.32 },
        { x: -0.24, y: 0 },
      ]),
      s.at(0, -0.02),
    ),
    piece(s.bar({ x: 0, y: 0.72 }, { x: 0.34, y: 0.96 }, 0.05), s.at(0.16, 0.84)),
    piece(s.oval(0.44, 0.86, 0.14, 0.09, 0.6), s.at(0.44, 0.86)),
  ];
}

function rainbow(s: Sheet): KidPiece[] {
  const out: KidPiece[] = [];
  const bands = 5;
  for (let at = 0; at < bands; at += 1) {
    const r1 = 0.94 - at * 0.16;
    const r0 = r1 - 0.15;
    out.push(
      piece(s.wedge(0, 0.46, r0, r1, Math.PI, TAU), s.at(0, 0.46 - (r0 + r1) / 2)),
    );
  }
  for (const side of [-1, 1]) {
    out.push(piece(s.circle(side * 0.8, 0.56, 0.2), s.at(side * 0.8, 0.56)));
    out.push(piece(s.circle(side * 0.56, 0.62, 0.15), s.at(side * 0.56, 0.62)));
  }
  out.push(piece(s.circle(0, 0.8, 0.14), s.at(0, 0.8)));
  return out;
}

function iceCream(s: Sheet): KidPiece[] {
  const out: KidPiece[] = [
    piece(
      s.poly([
        { x: -0.4, y: 0.06 },
        { x: 0.4, y: 0.06 },
        { x: 0, y: 0.94 },
      ]),
      s.at(0, 0.44),
    ),
    piece(s.circle(-0.18, -0.16, 0.28), s.at(-0.18, -0.16)),
    piece(s.circle(0.18, -0.16, 0.28), s.at(0.18, -0.16)),
    piece(s.circle(0, -0.5, 0.3), s.at(0, -0.5)),
    piece(s.circle(0, -0.86, 0.12), s.at(0, -0.86)),
    piece(s.bar({ x: -0.22, y: 0.3 }, { x: 0.06, y: 0.72 }, 0.05), s.at(-0.1, 0.48)),
  ];
  for (let at = 0; at < 3; at += 1) {
    const x = -0.24 + at * 0.24;
    const y = -0.66 + (at % 2 === 1 ? 0.12 : 0);
    out.push(piece(s.circle(x, y, 0.05), s.at(x, y)));
  }
  return out;
}

function snail(s: Sheet): KidPiece[] {
  const out: KidPiece[] = [
    piece(s.oval(-0.16, 0.46, 0.78, 0.22), s.at(-0.16, 0.46)),
    piece(s.circle(0.26, -0.06, 0.56), s.at(0.26, -0.06)),
  ];
  for (let turn = 0; turn < 3; turn += 1) {
    const outer = 0.4 - turn * 0.11;
    const inner = outer - 0.1;
    const start = turn * 2.1;
    out.push(
      piece(
        s.wedge(0.26, -0.06, inner, outer, start, start + 4.4),
        s.at(0.26, -0.06 - (inner + outer) / 2),
      ),
    );
  }
  out.push(
    piece(s.bar({ x: -0.52, y: 0.4 }, { x: -0.64, y: -0.3 }, 0.06), s.at(-0.58, 0.04)),
    piece(s.bar({ x: -0.58, y: 0.4 }, { x: -0.86, y: -0.2 }, 0.06), s.at(-0.72, 0.1)),
    piece(s.circle(-0.65, -0.36, 0.085), s.at(-0.65, -0.36)),
    piece(s.circle(-0.87, -0.26, 0.085), s.at(-0.87, -0.26)),
  );
  return out;
}

function child(s: Sheet): KidPiece[] {
  return [
    piece(
      s.poly([
        { x: -0.26, y: -0.3 },
        { x: 0.26, y: -0.3 },
        { x: 0.46, y: 0.34 },
        { x: -0.46, y: 0.34 },
      ]),
      s.at(0, 0.02),
    ),
    piece(s.circle(0, -0.54, 0.25), s.at(0, -0.54)),
    piece(s.wedge(0, -0.54, 0.18, 0.3, Math.PI, TAU), s.at(0, -0.68)),
    piece(s.circle(-0.09, -0.56, 0.045), s.at(-0.09, -0.56)),
    piece(s.circle(0.09, -0.56, 0.045), s.at(0.09, -0.56)),
    piece(s.oval(0, -0.43, 0.09, 0.05), s.at(0, -0.43)),
    piece(s.bar({ x: -0.24, y: -0.24 }, { x: -0.46, y: 0.14 }, 0.1), s.at(-0.36, -0.06)),
    piece(s.bar({ x: 0.24, y: -0.24 }, { x: 0.46, y: 0.14 }, 0.1), s.at(0.36, -0.06)),
    piece(s.bar({ x: -0.16, y: 0.32 }, { x: -0.18, y: 0.7 }, 0.11), s.at(-0.17, 0.52)),
    piece(s.bar({ x: 0.16, y: 0.32 }, { x: 0.18, y: 0.7 }, 0.11), s.at(0.17, 0.52)),
    piece(s.oval(-0.2, 0.78, 0.14, 0.08), s.at(-0.2, 0.78)),
    piece(s.oval(0.2, 0.78, 0.14, 0.08), s.at(0.2, 0.78)),
    piece(s.oval(0, 0.94, 0.92, 0.1), s.at(0, 0.94)),
  ];
}

function dog(s: Sheet): KidPiece[] {
  const out: KidPiece[] = [
    piece(s.oval(-0.06, 0.02, 0.54, 0.32), s.at(-0.06, 0.02)),
    piece(s.circle(0.56, -0.28, 0.3), s.at(0.56, -0.28)),
    piece(s.oval(0.34, -0.44, 0.15, 0.24, 0.4), s.at(0.32, -0.46)),
    piece(s.oval(0.86, -0.14, 0.2, 0.14), s.at(0.86, -0.14)),
    piece(s.circle(0.98, -0.2, 0.06), s.at(0.98, -0.2)),
    piece(s.circle(0.62, -0.34, 0.045), s.at(0.62, -0.34)),
    piece(s.bar({ x: -0.48, y: -0.08 }, { x: -0.84, y: -0.4 }, 0.08), s.at(-0.66, -0.24)),
  ];
  for (const x of [-0.4, -0.18, 0.2, 0.4]) {
    out.push(piece(s.bar({ x, y: 0.2 }, { x, y: 0.66 }, 0.13), s.at(x, 0.44)));
  }
  out.push(piece(s.oval(0, 0.92, 0.94, 0.1), s.at(0, 0.92)));
  return out;
}

function elephant(s: Sheet): KidPiece[] {
  const out: KidPiece[] = [
    piece(s.oval(-0.1, 0.06, 0.6, 0.4), s.at(-0.1, 0.06)),
    piece(s.circle(0.46, -0.18, 0.36), s.at(0.46, -0.18)),
    piece(s.oval(0.3, -0.16, 0.28, 0.34), s.at(0.28, -0.14)),
    piece(s.bar({ x: 0.76, y: 0 }, { x: 0.88, y: 0.36 }, 0.14), s.at(0.82, 0.18)),
    piece(s.bar({ x: 0.88, y: 0.36 }, { x: 0.84, y: 0.62 }, 0.1), s.at(0.86, 0.5)),
    piece(s.circle(0.58, -0.28, 0.045), s.at(0.58, -0.28)),
    piece(s.bar({ x: -0.62, y: 0.02 }, { x: -0.84, y: -0.2 }, 0.06), s.at(-0.72, -0.08)),
  ];
  for (const x of [-0.46, -0.22, 0.18, 0.4]) {
    out.push(piece(s.bar({ x, y: 0.3 }, { x, y: 0.68 }, 0.16), s.at(x, 0.5)));
  }
  out.push(piece(s.oval(0, 0.92, 0.94, 0.1), s.at(0, 0.92)));
  return out;
}

function bird(s: Sheet): KidPiece[] {
  return [
    piece(s.oval(0, 0.04, 0.44, 0.34), s.at(0, 0.04)),
    piece(s.circle(0.32, -0.38, 0.22), s.at(0.32, -0.38)),
    piece(
      s.poly([
        { x: 0.5, y: -0.42 },
        { x: 0.76, y: -0.36 },
        { x: 0.5, y: -0.3 },
      ]),
      s.at(0.62, -0.36),
    ),
    piece(s.oval(-0.1, 0.02, 0.26, 0.18, -0.35), s.at(-0.12, 0.02)),
    piece(
      s.poly([
        { x: -0.36, y: 0 },
        { x: -0.88, y: -0.26 },
        { x: -0.86, y: 0.14 },
      ]),
      s.at(-0.62, -0.04),
    ),
    piece(s.circle(0.36, -0.42, 0.04), s.at(0.36, -0.42)),
    piece(s.bar({ x: -0.1, y: 0.34 }, { x: -0.12, y: 0.7 }, 0.05), s.at(-0.11, 0.52)),
    piece(s.bar({ x: 0.1, y: 0.34 }, { x: 0.12, y: 0.7 }, 0.05), s.at(0.11, 0.52)),
    piece(s.bar({ x: -0.8, y: 0.74 }, { x: 0.8, y: 0.74 }, 0.1), s.at(0.52, 0.74)),
  ];
}

const FAMILIES: ((sheet: Sheet) => KidPiece[])[] = [
  flower,
  sun,
  fish,
  butterfly,
  house,
  rocket,
  cat,
  tree,
  balloons,
  cupcake,
  umbrella,
  boat,
  ladybug,
  crown,
  kite,
  rainbow,
  iceCream,
  snail,
];

const FIGURES: ((sheet: Sheet) => KidPiece[])[] = [
  child,
  dog,
  elephant,
  bird,
  cat,
  butterfly,
  fish,
  ladybug,
];

export function kidPictureFor(options: {
  level: number;
  page: number;
  pieces: number;
  size: number;
}): KidPiece[] {
  const { level, page, pieces, size } = options;
  const sheet = new Sheet(size, Math.max(1, pieces), roll(level * 977 + page * 31));
  const pool = level >= 61 ? FIGURES : FAMILIES;
  const family = pool[(level * 7 + page * 5) % pool.length];
  return sheet.finish(family(sheet), Math.max(1, pieces));
}
