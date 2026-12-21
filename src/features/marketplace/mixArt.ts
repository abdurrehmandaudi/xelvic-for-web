/** Orthographic models in a 760 x 680 studio. Only the active model is allocated. */
type Brush = CanvasRenderingContext2D;
type Point = [number, number];
type Stops = [number, string][];
const { sin, cos, PI, sqrt, floor } = Math;
const full = PI * 2;

function surface(width: number, height = width) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext("2d")!;
}

function gradient(fill: CanvasGradient, stops: Stops) {
  for (const [offset, color] of stops) fill.addColorStop(offset, color);
  return fill;
}

function ellipse(g: Brush, x: number, y: number, w: number, h: number, fill: string | CanvasGradient) {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, w, h, 0, 0, full);
  g.fill();
}

function orb(g: Brush, x: number, y: number, r: number, color: string) {
  ellipse(g, x, y, r, r, color);
  const light = g.createRadialGradient(x - .38*r, y - .49*r, 0, x, y, r);
  ellipse(g, x, y, r, r, gradient(light, [
    [0, "#fff"], [.15, "#ffffffbd"], [.46, "#ffffff20"], [.83, "#130b413d"], [1, "#ffffffad"],
  ]));
}

function shadow(g: Brush, y: number, width: number) {
  g.save();
  g.translate(380, y);
  g.scale(1, .17);
  ellipse(g, 0, 0, width, width, gradient(g.createRadialGradient(0, 0, 0, 0, 0, width), [
    [0, "#160c3750"], [.64, "#160c3716"], [1, "#160c3700"],
  ]));
  g.restore();
}

function satellites(g: Brush, colors: string[], angle: number, beads: number[][]) {
  beads.forEach(([x, y, r], i) =>
    orb(g, x + 12*sin(angle + i), y + 14*cos(angle + i*4), r, colors[i % colors.length]));
}

function ribbon(colors: string[], width: number) {
  const g = surface(width, 1);
  const paint = g.createLinearGradient(0, 0, width, 0);
  colors.forEach((c, i) => {
    paint.addColorStop(i / colors.length, c);
    paint.addColorStop((i + .22) / colors.length, c);
  });
  paint.addColorStop(1, colors[0]);
  g.fillStyle = paint;
  g.fillRect(0, 0, width, 1);
  return g.getImageData(0, 0, width, 1).data;
}

// Bake the sphere's UVs once. During rotation only the longitude changes.
// The texture wraps at 1024 so dragging through a full turn has no seam.
function sphereMap(size: number) {
  const uv = new Int32Array(size * size).fill(-1);
  const waves = new Uint16Array(1024 * size);
  for (let row = 0; row < size; row++) {
    const y = 2 * (row + .5) / size - 1;
    const radius = sqrt(1 - y*y);
    for (let col = 0; col < 1024; col++) {
      const longitude = col * full / 1024;
      const x = radius * sin(longitude), z = radius * cos(longitude);
      const curl = 2.7*y - 1.65*x + 1.27*sin(2.95*x + 1.36*z - 2.2*y) + .58*sin(4*y + 3*z) + .72*z;
      waves[row*1024 + col] = floor(1024 * (.51 + curl*.166 + .029*sin(8*curl))) & 1023;
    }
    for (let col = 0; col < size; col++) {
      const x = 2 * (col + .5) / size - 1;
      if (Math.abs(x) <= radius) uv[row*size + col] = floor(Math.asin(x/radius) * 1024/full) & 1023;
    }
  }
  return { waves, uv };
}

let sphere: ReturnType<typeof sphereMap> | undefined;

function pearl(g: Brush, colors: string[]) {
  const size = 416;
  const { waves, uv } = sphere ??= sphereMap(size);
  const palette = new Uint32Array(ribbon(colors, 1024).buffer);
  const ball = surface(size);
  const image = ball.createImageData(size, size);
  const pixels = new Uint32Array(image.data.buffer);
  const shell = surface(500);
  ellipse(shell, 250, 250, 250, 250, gradient(shell.createRadialGradient(154, 82, 5, 250, 250, 250), [
    [0, "#ffffff85"], [.34, "#ffffff2a"], [.68, "#0c014230"], [.84, "#180a4460"],
    [.938, "#ffffff24"], [.98, "#ffffffad"], [1, "#ffffff46"],
  ]));
  shell.filter = "blur(9px)";
  shell.translate(250, 250);
  shell.rotate(-.42);
  ellipse(shell, -18, -185, 93, 20, "#ffffffdc");
  ellipse(shell, 165, -18, 12, 79, "#ffffff98");
  ellipse(shell, -56, 198, 85, 12, "#ffffff9c");
  return (angle: number) => {
    const offset = floor(angle * 1024 / full);
    for (let i = 0; i < uv.length; i++) {
      if (uv[i] >= 0) pixels[i] = palette[waves[floor(i/size)*1024 + ((uv[i] + offset) & 1023)]];
    }
    ball.putImageData(image, 0, 0);
    shadow(g, 606, 241);
    function orbit(start: number) {
      g.beginPath();
      g.ellipse(380, 314, 330, 95, -.42 + .14*sin(angle), start, start + PI);
      g.lineWidth = 2.2;
      g.strokeStyle = "#ffffffb0";
      g.stroke();
    }
    orbit(PI);
    g.drawImage(ball.canvas, 138, 72, 484, 484);
    g.drawImage(shell.canvas, 138, 72, 484, 484);
    orbit(0);
    satellites(g, colors, angle, [[93,250,24],[627,134,35],[601,530,17],[183,96,12],[101,444,12],[693,364,10]]);
  };
}

// Sweep a circular section along a trefoil. At each pixel keep the nearest
// surface, then recover its normal from depth so highlights follow the tube.
function knot(g: Brush, colors: string[]) {
  const count = 360, size = 360;
  const paint = ribbon(colors, count);
  const path = Array.from({ length: count }, (_, i) => {
    const t = i * full / count;
    return { x: (sin(t) + 2*sin(2*t))*45, y: (cos(t) - 2*cos(2*t))*45, z: -sin(3*t)*60 };
  });
  const tube = surface(size);
  const image = tube.createImageData(size, size);
  const depth = new Float32Array(size*size);
  const tint = new Uint16Array(size*size);
  // Cache the lighting response so each fragment only needs a table lookup.
  const reflection = new Float32Array(256*256);
  for (let i = 0; i < reflection.length; i++) {
    const x = (i%256 - 128) / 128, y = (floor(i/256) - 128) / 128;
    const z = sqrt(Math.max(0, 1 - x*x - y*y));
    const strip = Math.exp(-(((x+.32)*7) ** 2 + ((y+.4)*2.4) ** 2));
    const rim = Math.exp(-(((z-.33)*12) ** 2));
    const glint = Math.exp(-(((x-.52)*14) ** 2 + (y*2.2) ** 2));
    reflection[i] = Math.min(1, .9*strip + .6*rim + .54*glint + .33*(1-z)**3);
  }
  const radius = 29;
  return (angle: number) => {
    const a = angle, b = .25*sin(angle);
    depth.fill(-1000);
    for (let i = 0; i < count; i++) {
      const p = path[i];
      const x = p.x*cos(a) - p.z*sin(a), z = p.x*sin(a) + p.z*cos(a);
      const y = p.y*cos(b) - z*sin(b);
      const d = z*cos(b) + p.y*sin(b);
      const cx = size/2 + x*cos(.17) - y*sin(.17);
      const cy = size/2 + y*cos(.17) + x*sin(.17);
      for (let row = Math.ceil(cy-radius); row <= cy+radius; row++) {
        const span = radius*radius - (row-cy)*(row-cy);
        const width = sqrt(span);
        for (let col = Math.ceil(cx-width); col <= cx+width; col++) {
          const j = row*size + col;
          const h = d + sqrt(span - (col-cx)*(col-cx));
          if (h > depth[j]) {
            depth[j] = h;
            tint[j] = i*4;
          }
        }
      }
    }
    const data = image.data;
    for (let i = 0; i < depth.length; i++) {
      const h = depth[i];
      if (h === -1000) { data[i*4+3] = 0; continue; }
      const dx = (depth[i-1] - depth[i+1])*.5;
      const dy = (depth[i-size] - depth[i+size])*.5;
      const nz = 1/sqrt(dx*dx + dy*dy + 1);
      const nx = dx*nz, ny = dy*nz;
      const shine = reflection[floor(128+nx*127) + floor(128+ny*127)*256];
      const light = .67 + .52 * Math.max(0, -.42*nx - .66*ny + .62*nz);
      const shadowed = depth[i-size*10-6] > h+24 ? .74 : 1;
      const base = light * shadowed * (1-shine);
      for (let k = 0; k < 3; k++) data[i*4+k] = paint[tint[i]+k]*base + 255*shine;
      data[i*4+3] = 255;
    }
    tube.putImageData(image, 0, 0);
    shadow(g, 605, 238);
    g.drawImage(tube.canvas, 78, 29, 604, 604);
    satellites(g, colors, angle, [[83,176,15],[621,537,22],[669,235,11],[116,489,22]]);
  };
}

function stack(g: Brush, colors: string[]) {
  function polygon(points: Point[], fill?: string | CanvasGradient, stroke?: string, width = 2) {
    g.beginPath();
    points.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
    g.closePath();
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = width; g.stroke(); }
  }
  const outline: Point[] = [];
  for (let corner = 0; corner < 4; corner++) {
    for (let j = 0; j <= 12; j++) {
      const t = corner*PI/2 + j*PI/24;
      outline.push([(corner === 0 || corner === 3 ? 157 : -157) + 42*cos(t),
        (corner < 2 ? 157 : -157) + 42*sin(t)]);
    }
  }
  const logo = [[-83,-67],[-27,-67],[0,-26],[27,-67],[83,-67],[33,0],[83,67],[27,67],[0,26],[-27,67],[-83,67],[-33,0]];
  return (angle: number) => {
    shadow(g, 586, 317);
    for (let i = colors.length - 1; i >= 0; i--) {
      const a = .68 + angle + i*.05;
      const h = 312 + (i - (colors.length - 1)/2)*(119 + 6*sin(2*angle));
      const color = colors[i];
      const project = (x: number, y: number): Point => [380 + x*cos(a) - y*sin(a), h + (x*sin(a) + y*cos(a))*.46];
      const top = outline.map(([x, y]) => project(x, y));
      const bottom = top.map(([x, y]): Point => [x, y + 42]);
      const side = gradient(g.createLinearGradient(113,0,650,0), [
        [0,color],[.08,"#ffffffaa"],[.2,color],[.45,color],[.52,"#170f4f77"],[.81,color],[.98,"#ffffffcc"],[1,color],
      ]);
      polygon(bottom, color, "#ffffffae", 4);
      const front = top.filter(([x], j) => top[(j+1)%top.length][0] < x);
      const left = top.reduce((p, q) => p[0] < q[0] ? p : q);
      front.push(left);
      front.sort((p, q) => q[0] - p[0]);
      const edge = [...front, ...front.slice().reverse().map(([x, y]): Point => [x, y+42])];
      polygon(edge, color);
      polygon(edge, side);
      const shine = gradient(g.createLinearGradient(243, h-130, 500, h+130), [
        [0,"#ffffffbb"],[.28,"#ffffff24"],[.62,color+"aa"],[1,"#ffffff7a"],
      ]);
      polygon(top, color);
      polygon(top, shine, "#ffffffe0", 4);
      polygon(outline.map(([x,y]) => project(.93*x,.93*y)), undefined, "#ffffff88");
      if (!i) polygon(logo.map(([x,y]) => project(x,y)), "#fffffff5");
    }
  };
}

export const models = { pearl, knot, stack };
