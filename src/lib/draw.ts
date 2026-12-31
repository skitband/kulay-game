import {
  BlurStyle,
  ClipOp,
  createPicture,
  PaintStyle,
  Skia,
  StrokeJoin,
  TileMode,
  type SkCanvas,
  type SkPath,
  type SkPicture,
  type SkSVG,
} from '@shopify/react-native-skia';

import { CUBE_FACES, HALF_DIE } from './cube';
import { DICE_COLORS } from './dice';
import { rotate, type Quat, type Vec3 } from './math3d';
import { CAMERA, project, RIM_HEIGHT, RIM_WIDTH, type Scene } from './scene';
import { DIE_STRIDE, STARTING_SPOT_HALF_SIZE, startingSpots } from './throw';

type Rgb = readonly [number, number, number];

const EDGE: Rgb = [0.96, 0.93, 0.87];
const SHADE: Rgb = [0.09, 0.04, 0.2];

/** Direction towards the lamp: above, a little left and in front. */
const LIGHT: Vec3 = [-0.36, 0.88, 0.31];

const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
] as const;

function lit(color: Rgb, brightness: number, alpha = 1): Float32Array {
  'worklet';
  const mix = (i: 0 | 1 | 2) => Math.min(1, SHADE[i] + (color[i] - SHADE[i]) * brightness);
  return Float32Array.of(mix(0), mix(1), mix(2), alpha);
}

function polygon(scene: Scene, points: Vec3[]): SkPath {
  'worklet';
  return Skia.Path.Polygon(
    points.map((p) => project(scene, p)),
    true,
  );
}

function drawShadow(canvas: SkCanvas, scene: Scene, center: Vec3, q: Quat) {
  'worklet';
  const builder = Skia.PathBuilder.Make();
  for (const { n, u, v } of CUBE_FACES) {
    const points = CORNERS.map(([a, b]) => {
      const corner = rotate(q, [
        HALF_DIE * (n[0] + a * u[0] + b * v[0]),
        HALF_DIE * (n[1] + a * u[1] + b * v[1]),
        HALF_DIE * (n[2] + a * u[2] + b * v[2]),
      ]);
      const y = Math.max(0, center[1] + corner[1]);
      return project(scene, [
        center[0] + corner[0] - (LIGHT[0] / LIGHT[1]) * y,
        0,
        center[2] + corner[2] - (LIGHT[2] / LIGHT[1]) * y,
      ]);
    });
    // Same winding for every face, so overlapping ones add up instead of cancelling out.
    const area = points.reduce((sum, p, i) => {
      const next = points[(i + 1) % 4];
      return sum + p.x * next.y - next.x * p.y;
    }, 0);
    builder.addPoly(area < 0 ? points.reverse() : points, true);
  }

  const height = Math.max(0, center[1] - HALF_DIE);
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  paint.setColor(Float32Array.of(0.03, 0, 0.1, 0.62 / (1 + height * 0.7)));
  paint.setMaskFilter(
    Skia.MaskFilter.MakeBlur(BlurStyle.Normal, scene.unit * (0.05 + height * 0.12), true),
  );
  canvas.drawPath(builder.build(), paint);
}

function drawDie(canvas: SkCanvas, scene: Scene, center: Vec3, q: Quat) {
  'worklet';
  const visible = CUBE_FACES.map((face) => {
    const n = rotate(q, face.n);
    const facing =
      n[0] * (CAMERA[0] - center[0]) + n[1] * (CAMERA[1] - center[1]) + n[2] * (CAMERA[2] - center[2]);
    const light = n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2];
    return { face, shown: facing > HALF_DIE, brightness: 0.5 + 0.56 * Math.max(0, light) };
  }).filter(({ shown }) => shown);

  const corners = ({ n, u, v }: (typeof CUBE_FACES)[number], inset: number): Vec3[] =>
    CORNERS.map(([a, b]) => {
      const p = rotate(q, [
        HALF_DIE * (n[0] + inset * (a * u[0] + b * v[0])),
        HALF_DIE * (n[1] + inset * (a * u[1] + b * v[1])),
        HALF_DIE * (n[2] + inset * (a * u[2] + b * v[2])),
      ]);
      return [center[0] + p[0], center[1] + p[1], center[2] + p[2]];
    });

  const fill = Skia.Paint();
  fill.setAntiAlias(true);
  // A round-joined outline in the same color is what rounds off the corners.
  const outline = Skia.Paint();
  outline.setAntiAlias(true);
  outline.setStyle(PaintStyle.Stroke);
  outline.setStrokeJoin(StrokeJoin.Round);

  outline.setStrokeWidth(scene.unit * 0.12);
  for (const { face, brightness } of visible) {
    const path = polygon(scene, corners(face, 0.88));
    const color = lit(EDGE, brightness);
    fill.setColor(color);
    outline.setColor(color);
    canvas.drawPath(path, fill);
    canvas.drawPath(path, outline);
  }

  outline.setStrokeWidth(scene.unit * 0.13);
  for (const { face, brightness } of visible) {
    const points = corners(face, 0.75);
    const path = polygon(scene, points);
    const towardsLight = (p: Vec3) => p[0] * LIGHT[0] + p[1] * LIGHT[1] + p[2] * LIGHT[2];
    let near = points[0];
    let far = points[0];
    for (const p of points) {
      if (towardsLight(p) > towardsLight(near)) near = p;
      if (towardsLight(p) < towardsLight(far)) far = p;
    }
    const base = DICE_COLORS[face.kulay];
    const shader = Skia.Shader.MakeLinearGradient(
      project(scene, near),
      project(scene, far),
      [lit(base, brightness * 1.06), lit(base, brightness * 0.9)],
      null,
      TileMode.Clamp,
    );
    fill.setShader(shader);
    outline.setShader(shader);
    canvas.drawPath(path, fill);
    canvas.drawPath(path, outline);
  }
}

function insideOfTray({ tray }: Scene, y: number): Vec3[] {
  'worklet';
  return [
    [-tray.x, y, -tray.z],
    [tray.x, y, -tray.z],
    [tray.x, y, tray.z],
    [-tray.x, y, tray.z],
  ];
}

/** `pose` holds the three dice, DIE_STRIDE numbers each. */
export function drawDice(scene: Scene, pose: number[]): SkPicture {
  'worklet';
  const dice = [0, 1, 2].map((die) => {
    const i = die * DIE_STRIDE;
    const center: Vec3 = [pose[i], pose[i + 1], pose[i + 2]];
    const q: Quat = [pose[i + 3], pose[i + 4], pose[i + 5], pose[i + 6]];
    const distance = Math.hypot(
      CAMERA[0] - center[0],
      CAMERA[1] - center[1],
      CAMERA[2] - center[2],
    );
    return { center, q, distance };
  });
  dice.sort((a, b) => b.distance - a.distance);

  return createPicture(
    (canvas) => {
      canvas.save();
      canvas.clipPath(polygon(scene, insideOfTray(scene, RIM_HEIGHT)), ClipOp.Intersect, true);
      for (const { center, q } of dice) drawShadow(canvas, scene, center, q);
      canvas.restore();
      for (const { center, q } of dice) drawDie(canvas, scene, center, q);
    },
    { width: scene.width, height: scene.height },
  );
}

/** The wooden tray. It never moves, so it is drawn once. */
export function drawTray(scene: Scene, logo: SkSVG | null): SkPicture {
  const { tray, unit } = scene;
  const ox = tray.x + RIM_WIDTH;
  const oz = tray.z + RIM_WIDTH;
  const h = RIM_HEIGHT;

  return createPicture(
    (canvas) => {
      const paint = Skia.Paint();
      paint.setAntiAlias(true);
      const block = (points: Vec3[], color: string, rounding = 0) => {
        const path = polygon(scene, points);
        paint.setColor(Skia.Color(color));
        paint.setStyle(PaintStyle.Fill);
        canvas.drawPath(path, paint);
        if (rounding === 0) return;
        paint.setStyle(PaintStyle.Stroke);
        paint.setStrokeJoin(StrokeJoin.Round);
        paint.setStrokeWidth(rounding);
        canvas.drawPath(path, paint);
      };

      const outer = (y: number): Vec3[] => [
        [-ox, y, -oz],
        [ox, y, -oz],
        [ox, y, oz],
        [-ox, y, oz],
      ];
      block(outer(0), '#5E3414', unit * 0.12);
      block([[-ox, 0, oz], [ox, 0, oz], [ox, h, oz], [-ox, h, oz]], '#6E3F1A', unit * 0.12);
      block(outer(h), '#B9763A', unit * 0.12);

      const [backLeft, backRight, frontRight, frontLeft] = insideOfTray(scene, h);
      const [floorBL, floorBR, floorFR, floorFL] = insideOfTray(scene, 0);
      canvas.save();
      canvas.clipPath(polygon(scene, insideOfTray(scene, h)), ClipOp.Intersect, true);
      block([backLeft, backRight, floorBR, floorBL], '#8A5226');
      block([backLeft, frontLeft, floorFL, floorBL], '#64381A');
      block([backRight, frontRight, floorFR, floorBR], '#9A5E2E');

      const middle = project(scene, [0, 0, 0]);
      paint.setStyle(PaintStyle.Fill);
      paint.setShader(
        Skia.Shader.MakeRadialGradient(
          middle,
          unit * tray.z * 1.25,
          [Skia.Color('#54379C'), Skia.Color('#321D68')],
          null,
          TileMode.Clamp,
        ),
      );
      canvas.drawPath(polygon(scene, insideOfTray(scene, 0)), paint);
      paint.setShader(null);

      if (logo) {
        const width = unit * tray.x * 1.32;
        const scale = width / logo.width();
        const height = logo.height() * scale;
        const x = middle.x - width / 2;
        const y = middle.y - height / 2;
        const padding = unit * 0.15;
        const radius = unit * 0.14;
        const backing = Skia.XYWHRect(x - padding, y - padding, width + 2 * padding, height + 2 * padding);
        paint.setColor(Skia.Color('#FFF6DF'));
        canvas.drawRRect(Skia.RRectXY(backing, radius, radius), paint);

        canvas.save();
        canvas.translate(x, y);
        canvas.scale(scale, scale);
        canvas.drawSvg(logo);
        canvas.restore();
      }

      const halfSpot = STARTING_SPOT_HALF_SIZE;
      for (const { x, z } of startingSpots(tray)) {
        const spot = CORNERS.map(([a, b]): Vec3 => [x + a * halfSpot, 0, z + b * halfSpot]);
        block(spot, '#2D1A5C', unit * 0.035);
        paint.setColor(Skia.Color('#C7A565'));
        paint.setStrokeWidth(unit * 0.025);
        canvas.drawPath(polygon(scene, spot), paint);
      }

      // Soft darkening where the walls meet the felt.
      paint.setStyle(PaintStyle.Stroke);
      paint.setStrokeWidth(unit * 0.3);
      paint.setColor(Skia.Color('rgba(12, 4, 36, 0.45)'));
      paint.setMaskFilter(Skia.MaskFilter.MakeBlur(BlurStyle.Normal, unit * 0.12, true));
      canvas.drawPath(polygon(scene, insideOfTray(scene, 0)), paint);
      canvas.restore();
    },
    { width: scene.width, height: scene.height },
  );
}
