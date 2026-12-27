// Sunpatch: the shapes, as plain numbers. Owns no scene objects; SunpatchMesh.ts puts these into MeshBuilders.
// A Shape always has the same number of corners for the same call, so a mesh can be moved without being rebuilt.
// Every corner is x, y, z, r, g, b, a. The display adds light: brightness is carried by the colour, black is nothing.
import { Pt, Pane, Sun, shinesIn } from "./SunMath";

export type Rgb = [number, number, number];
export interface Shape { corners: number[]; triangles: number[] }

const empty = (): Shape => ({ corners: [], triangles: [] });

function corner(s: Shape, x: number, y: number, z: number, c: Rgb, bright: number): number {
    s.corners.push(x, y, z, c[0] * bright, c[1] * bright, c[2] * bright, bright);
    return s.corners.length / 7 - 1;
}

/** Light lying on the floor. Shapes with fewer corners than `slots` repeat their last one. Seen from above. */
export function floorPatch(polys: Pt[][], slots: number, liftCm: number, c: Rgb, bright: number): Shape {
    const s = empty();
    for (const poly of polys) {
        const first = s.corners.length / 7;
        for (let i = 0; i < slots; i++) {
            const p = poly.length ? poly[Math.min(i, poly.length - 1)] : { x: 0, z: 0 };
            corner(s, p.x, liftCm, p.z, c, poly.length ? bright : 0);
        }
        for (let i = 1; i < slots - 1; i++) s.triangles.push(first, first + i, first + i + 1, first, first + i + 1, first + i);   // both sides
    }
    return s;
}

/** The light on its way from the glass to the floor: four thin sheets for each pane, brightest at the window. */
export function shafts(panes: Pane[], sun: Sun, c: Rgb, bright: number): Shape {
    const s = empty(), on = shinesIn(sun);
    for (const p of panes) {
        const ring: [number, number][] = [[p.x0, p.y0], [p.x1, p.y0], [p.x1, p.y1], [p.x0, p.y1]];
        const first = s.corners.length / 7;
        for (const [x, y] of ring) {
            corner(s, x, y, 0, c, on ? bright : 0);
            corner(s, on ? x - (sun.right / sun.up) * y : x, on ? 0 : y, on ? (sun.out / sun.up) * y : 0, c, 0);
        }
        for (let i = 0; i < 4; i++) {
            const a = first + i * 2, b = first + ((i + 1) % 4) * 2;
            s.triangles.push(a, a + 1, b, b, a + 1, b + 1, a, b, a + 1, b, b + 1, a + 1);
        }
    }
    return s;
}

/** A clock of light around the pot: one tile for each slot of the day, lit when the sun is on the plant. Noon points to the window. */
export function dayRing(lit: boolean[], tiles: number, innerCm: number, outerCm: number, liftCm: number, on: Rgb, off: Rgb): Shape {
    const s = empty(), per = lit.length / tiles, gap = 0.12;
    for (let i = 0; i < tiles; i++) {
        let n = 0;
        for (let k = Math.floor(i * per); k < Math.floor((i + 1) * per); k++) if (lit[k]) n++;
        const share = n / Math.max(1, Math.floor(per)), first = s.corners.length / 7;
        const c: Rgb = share > 0 ? on : off, bright = share > 0 ? 0.45 + 0.55 * share : 1;
        for (const at of [i + gap, i + 1 - gap]) {
            const a = (at / tiles) * 2 * Math.PI;                   // midnight away from the window; morning on the left when facing it
            for (const r of [innerCm, outerCm]) corner(s, -Math.sin(a) * r, liftCm, Math.cos(a) * r, c, bright);
        }
        s.triangles.push(first, first + 1, first + 2, first + 2, first + 1, first + 3, first, first + 2, first + 1, first + 2, first + 3, first + 1);
    }
    return s;
}

/** A thin flat line through points in the x-y plane (the sun's paths, the window frame). */
export function ribbon(points: { x: number; y: number }[], widthCm: number, c: Rgb, bright: number, closed = false): Shape {
    const s = empty(), n = points.length;
    for (let i = 0; i < n; i++) {
        const a = points[closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = points[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], p = points[i];
        const into = { x: p.x - a.x, y: p.y - a.y }, away = { x: b.x - p.x, y: b.y - p.y };
        const l1 = Math.hypot(into.x, into.y) || 1, l2 = Math.hypot(away.x, away.y) || 1;
        let nx = -(into.y / l1 + away.y / l2), ny = into.x / l1 + away.x / l2;
        const l = Math.hypot(nx, ny) || 1;
        nx /= l; ny /= l;
        const ux = into.x || into.y ? into : away, ul = Math.hypot(ux.x, ux.y) || 1;
        const half = widthCm / 2 / Math.max(0.35, Math.abs((-ux.y / ul) * nx + (ux.x / ul) * ny));       // keep the width in corners
        corner(s, p.x + nx * half, p.y + ny * half, 0, c, bright);
        corner(s, p.x - nx * half, p.y - ny * half, 0, c, bright);
    }
    for (let i = 0; i < (closed ? n : n - 1); i++) {
        const a = i * 2, b = ((i + 1) % n) * 2;
        s.triangles.push(a, a + 1, b, b, a + 1, b + 1, a, b, a + 1, b, b + 1, a + 1);
    }
    return s;
}

/** A soft glowing ball, drawn as a flat disc that always faces you: bright in the middle, nothing at the edge. */
export function glowDisc(radiusCm: number, c: Rgb, bright: number, core: number): Shape {
    const s = empty(), rim = 28;
    corner(s, 0, 0, 0, [1, 1, 1], bright);
    for (let i = 0; i < rim; i++) corner(s, Math.cos((i / rim) * 2 * Math.PI) * radiusCm * core, Math.sin((i / rim) * 2 * Math.PI) * radiusCm * core, 0, c, bright * 0.9);
    for (let i = 0; i < rim; i++) corner(s, Math.cos((i / rim) * 2 * Math.PI) * radiusCm, Math.sin((i / rim) * 2 * Math.PI) * radiusCm, 0, c, 0);
    for (let i = 0; i < rim; i++) {
        const a = 1 + i, b = 1 + ((i + 1) % rim), d = a + rim, e = b + rim;
        s.triangles.push(0, a, b, a, d, b, b, d, e);
    }
    return s;
}

/** A small plant in a pot, 25 cm tall: turned pot, arching leaves. Lit from above by its own colours. */
export function plant(c: { pot: Rgb; leaf: Rgb; vein: Rgb }, bright: number): Shape {
    const s = empty(), turns = 20, wall: [number, number, number][] = [[4.2, 0, 0.45], [5.6, 6.2, 0.8], [6.1, 6.2, 1], [6.1, 7.4, 1], [5.2, 7.4, 0.35]];
    const first = 0;
    for (const [r, y, l] of wall) for (let i = 0; i < turns; i++) {
        const a = (i / turns) * 2 * Math.PI;
        corner(s, Math.cos(a) * r, y, Math.sin(a) * r, c.pot, bright * l * (0.72 + 0.28 * Math.cos(a - 0.8)));
    }
    for (let k = 0; k < wall.length - 1; k++) for (let i = 0; i < turns; i++) {
        const a = first + k * turns + i, b = first + k * turns + ((i + 1) % turns);
        s.triangles.push(a, a + turns, b, b, a + turns, b + turns);
    }
    const leaves = 11;
    for (let n = 0; n < leaves; n++) {
        const turn = n * 2.39996, lean = 0.35 + 0.065 * n, long = 19 - n * 0.75, wide = 2.3 + 0.08 * n, seg = 8, base = s.corners.length / 7;
        for (let i = 0; i <= seg; i++) {
            const t = i / seg, out = 1.1 + Math.sin(lean) * long * t + 3.4 * t * t * lean, up = 7 + Math.cos(lean) * long * t - 7.5 * t * t * lean;
            const w = wide * Math.pow(Math.sin(Math.PI * Math.min(0.985, 0.06 + t * 0.93)), 0.8);
            for (const side of [-1, 0, 1]) {
                const x = Math.cos(turn) * out - Math.sin(turn) * w * side, z = Math.sin(turn) * out + Math.cos(turn) * w * side;
                corner(s, x, up + (side === 0 ? -0.45 : 0.25), z, side === 0 ? c.vein : c.leaf, bright * (0.55 + 0.45 * t) * (side < 0 ? 0.8 : 1));
            }
        }
        for (let i = 0; i < seg; i++) for (const j of [0, 1]) {
            const a = base + i * 3 + j;
            s.triangles.push(a, a + 3, a + 1, a + 1, a + 3, a + 4);
        }
    }
    return s;
}
