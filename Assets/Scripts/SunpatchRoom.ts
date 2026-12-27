// Sunpatch: sunlight on the real room.
// Owns: the depth session, one mesh made of the surfaces the glasses see, and a height map of the room.
// Each corner of that mesh asks "through which spot of the window does my sunlight come?" and uses the answer as its
// place in the window-light texture. Light then bends over the sofa and the table by itself.
// Must not: create UI, read hands, or keep any picture. It uses distances only, never the camera image.
import { Sun, shinesIn } from "./SunMath";

/** A row of equal windows. The light texture shows one window and the wall around it (one bay) and repeats along the wall. */
export interface Openings { left: number; bottom: number; bay: number; height: number; count: number }

const STEP = 3;                 // use every 3rd depth reading in both directions
const CELL = 6;                 // height map cell, cm
const GRID = 320;               // cells along each side of the height map: a little over 19 m, the start in its middle
const UNSEEN = -1e6;
const TALL = 130;               // higher than this above the floor is wall or lamp, not furniture
const FRAMES = 4;               // the light is never older than this many frames, even when the glasses are busy
const BUDGET = 10;              // milliseconds of light work in one frame; the rest waits for the next, so that no frame is late
const JUMP = 14;                // a bigger step than this between neighbours is an edge, not a surface

export class SunpatchRoom {
    onFirstLook: (() => void) | null = null;
    floorY: number;
    /** 0 to 1: the light fades up at the start. */
    glow = 0;

    private visual: RenderMeshVisual;
    private builder: MeshBuilder | null = null;
    private cols = 0;
    private rows = 0;
    private rays: Float32Array | null = null;
    private world: Float32Array | null = null;
    private near: Uint8Array | null = null;          // 1 where the reading can be trusted
    private corners: Float32Array | null = null;
    private shine: Float32Array | null = null;       // how bright each corner is, before softening
    private shade: Float32Array | null = null;       // how much sun the furniture leaves it; -1 where nobody asked
    private heights = new Float32Array(GRID * GRID).fill(UNSEEN);
    private looks = 0;
    private nextRow = 0;
    private lastLook = -1;
    private seenFrom: vec3 | null = null;            // where the last look was taken from, and which way
    private seenAlong: vec3 | null = null;
    private fresh = true;                            // the room was looked at again since the light was last laid
    private laid = "";                               // the sun the light was last laid for
    private pass: { toWindow: mat4; kx: number; ky: number; dir: vec3; colour: vec3; amount: number } | null = null;
    /** Milliseconds spent, for the log. */
    spent = { look: 0, looks: 0, light: 0, lights: 0 };

    constructor(host: SceneObject, material: Material, floorGuess: number) {
        this.floorY = floorGuess;
        this.visual = host.createComponent("Component.RenderMeshVisual") as RenderMeshVisual;
        this.visual.mainMaterial = material;
    }

    /** Call from OnStart: depth sessions cannot be made earlier. */
    start(): void {
        const module: DepthModule = require("LensStudio:DepthModule");
        const session = module.createDepthFrameSession();
        session.onNewFrame.add((d: DepthFrameData) => this.look(d));
        session.start();
    }

    get ready(): boolean { return this.world !== null; }

    private look(d: DepthFrameData): void {
        if (getTime() - this.lastLook < 0.09) return;                    // ten looks a second are plenty for a room that stands still
        const pose = d.toWorldTrackingOriginFromDeviceRef, eye = pose.column3, along = pose.column2;
        const from = new vec3(eye.x, eye.y, eye.z), way = new vec3(along.x, along.y, along.z);
        const still = this.looks > 12 && this.seenFrom !== null && this.seenFrom.distance(from) < 0.5 && this.seenAlong!.distance(way) < 0.004;
        if (still && getTime() - this.lastLook < 0.6) return;            // the head rests: so does the room
        this.lastLook = getTime();
        this.seenFrom = from;
        this.seenAlong = way;
        this.fresh = true;
        const t0 = Date.now();
        const cam = d.deviceCamera, w = cam.resolution.x, h = cam.resolution.y;
        if (!this.rays || !this.world) {
            this.cols = Math.floor((w - 1) / STEP) + 1;
            this.rows = Math.floor((h - 1) / STEP) + 1;
            const n = this.cols * this.rows;
            this.rays = new Float32Array(n * 3);
            for (let r = 0, i = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++, i += 3) {
                const p = cam.unproject(new vec2((c * STEP + 0.5) / w, (r * STEP + 0.5) / h), 100);
                this.rays[i] = p.x / 100; this.rays[i + 1] = p.y / 100; this.rays[i + 2] = p.z / 100;
            }
            this.world = new Float32Array(n * 3);
            this.near = new Uint8Array(n);
            this.corners = new Float32Array(n * 9);
            this.shine = new Float32Array(n);
            this.shade = new Float32Array(n);
            this.makeMesh();
        }
        const m = pose, a = m.column0, b = m.column1, t = m.column2, o = m.column3;
        const f = d.depthFrame, rays = this.rays, out = this.world, near = this.near!;
        const m0 = a.x, m1 = a.y, m2 = a.z, m4 = b.x, m5 = b.y, m6 = b.z, m8 = t.x, m9 = t.y, m10 = t.z, m12 = o.x, m13 = o.y, m14 = o.z;
        for (let r = 0, i = 0, k = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++, i += 3, k++) {
            const z = f[r * STEP * w + c * STEP];
            const ok = z > 20 && z < 1200;
            near[k] = ok ? 1 : 0;
            const x = rays[i] * z, y = rays[i + 1] * z, q = rays[i + 2] * z;
            out[i] = m0 * x + m4 * y + m8 * q + m12;
            out[i + 1] = m1 * x + m5 * y + m9 * q + m13;
            out[i + 2] = m2 * x + m6 * y + m10 * q + m14;
        }
        this.looks++;
        if (this.looks % 4 === 1) this.remember();
        if (this.looks === 3 && this.onFirstLook) this.onFirstLook();
        this.spent.look += Date.now() - t0;
        this.spent.looks++;
    }

    /** Keep the highest surface over every patch of floor, and find the floor itself. */
    private remember(): void {
        const p = this.world!, ys: number[] = [];
        for (let k = 0, i = 0; k < this.near!.length; k++, i += 3) {
            if (!this.near![k]) continue;
            const y = p[i + 1];
            if (k % 5 === 0) ys.push(y);
            if (y > this.floorY + TALL) continue;
            const key = this.key(p[i], p[i + 2]);
            if (key < 0) continue;
            const old = this.heights[key];
            this.heights[key] = old === UNSEEN ? y : old + (Math.max(old, y) - old) * 0.7;
        }
        ys.sort((u, v) => u - v);
        if (ys.length > 200) {
            const low = ys[Math.floor(ys.length * 0.03)];
            if (low < -60 && low > -230 && Math.abs(low - this.floorY) > 3 && this.looks < 60) this.floorY += (low - this.floorY) * 0.5;
        }
    }

    private key(x: number, z: number): number {
        const i = Math.floor(x / CELL) + GRID / 2, j = Math.floor(z / CELL) + GRID / 2;
        return i < 1 || j < 1 || i > GRID - 3 || j > GRID - 3 ? -1 : i * GRID + j;
    }

    /** The surface under a point: a table top if there is one, else the floor. */
    surfaceAt(x: number, z: number): number {
        const seen: number[] = [], key = this.key(x, z);
        if (key < 0) return this.floorY;
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
            const h = this.heights[key + i * GRID + j];
            if (h !== UNSEEN) seen.push(h);
        }
        if (seen.length < 3) return this.floorY;
        seen.sort((a, b) => a - b);
        const mid = seen[seen[seen.length - 1] - seen[0] > 10 ? 0 : Math.floor(seen.length / 2)];      // over an edge a pot drops, it does not hang in the air
        return mid - this.floorY < 7 ? this.floorY : mid;
    }

    /** How much of the sun is left behind the furniture between this place and the window: 1 all, 0 none, soft in between. */
    clear(x: number, y: number, z: number, dir: vec3, reach: number): number {
        return this.march(x, y, z, dir.x, dir.y, dir.z, reach);
    }

    private march(x: number, y: number, z: number, dx: number, dy: number, dz: number, reach: number): number {
        const far = Math.min(reach, (this.floorY + TALL - y) / Math.max(0.02, dy)), hs = this.heights, half = GRID / 2 - 0.5;    // above the furniture nothing is in the way
        let left = 1;
        for (let s = 14; s < far; s += 11) {
            const fx = (x + dx * s) / CELL + half, fz = (z + dz * s) / CELL + half, ix = fx | 0, iz = fz | 0;
            if (ix < 1 || iz < 1 || ix > GRID - 3 || iz > GRID - 3) return left;
            const k = ix * GRID + iz, a = hs[k], ray = y + dy * s + 3;
            const b = hs[k + GRID], c = hs[k + 1], d = hs[k + GRID + 1];
            if (a <= ray && b <= ray && c <= ray && d <= ray) continue;
            const u = fx - ix, v = fz - iz, low = this.floorY;
            const h = ((a === UNSEEN ? low : a) * (1 - u) + (b === UNSEEN ? low : b) * u) * (1 - v) + ((c === UNSEEN ? low : c) * (1 - u) + (d === UNSEEN ? low : d) * u) * v;
            const over = h - ray;
            if (over > 0) {
                left = Math.min(left, 1 - over / 9);
                if (left <= 0) return 0;
            }
        }
        return left;
    }

    /** Lay the light, one share of it. Call every frame. toWindow turns world places into window space; sunWorld points to the sun in the world. */
    light(toWindow: mat4, sun: Sun, sunWorld: vec3, row: Openings, colour: vec3, strength: number): void {
        const t0 = Date.now(), p = this.world, v = this.corners;
        if (!p || !v || !this.builder) return;
        const on = shinesIn(sun) && this.glow > 0.01;
        this.visual.enabled = on;
        if (!on) { this.nextRow = 0; this.laid = ""; return; }
        if (this.nextRow === 0) {                                        // a new pass: one sun for all its rows, or the light would tear
            const now = `${sunWorld.x.toFixed(4)} ${sunWorld.y.toFixed(4)} ${sunWorld.z.toFixed(4)} ${(strength * this.glow).toFixed(2)}`;
            if (!this.fresh && now === this.laid) return;                // nothing moved
            this.fresh = false;
            this.laid = now;
            this.pass = { toWindow, kx: sun.right / sun.out, ky: sun.up / sun.out, dir: sunWorld, colour, amount: strength * this.glow };
        }
        const held = this.pass!;
        toWindow = held.toWindow; sunWorld = held.dir; colour = held.colour;
        const c0 = toWindow.column0, c1 = toWindow.column1, c2 = toWindow.column2, c3 = toWindow.column3;
        const h = row, side = (row.count - 1) / 2, lo = -side - 0.02, hi = side + 1.02, kx = held.kx, ky = held.ky, C = this.cols, near = this.near!, shine = this.shine!, shade = this.shade!;
        const amount = held.amount, sx = sunWorld.x, sy = sunWorld.y, sz = sunWorld.z, red = colour.x, green = colour.y, blue = colour.z;
        const m0 = c0.x, m1 = c0.y, m2 = c0.z, m4 = c1.x, m5 = c1.y, m6 = c1.z, m8 = c2.x, m9 = c2.y, m10 = c2.z, m12 = c3.x, m13 = c3.y, m14 = c3.z;
        let r = this.nextRow;
        const must = r + Math.ceil(this.rows / FRAMES);
        for (let i = r * C * 3, k = r * C, q = r * C * 9; r < this.rows && (r < must || r % 6 !== 0 || Date.now() - t0 < BUDGET); r++) for (let c = 0; c < C; c++, i += 3, k++, q += 9) {
            const x = p[i], y = p[i + 1], z = p[i + 2];
            v[q] = x; v[q + 1] = y; v[q + 2] = z;
            const wx = m0 * x + m4 * y + m8 * z + m12, wy = m1 * x + m5 * y + m9 * z + m13, wz = m2 * x + m6 * y + m10 * z + m14;
            const u = (wx + kx * wz - h.left) / h.bay, w = (wy + ky * wz - h.bottom) / h.height;
            v[q + 3] = u; v[q + 4] = w;
            let bright = 0;
            shade[k] = -1;
            const inBay = u - Math.floor(u);                             // the wall between the windows lets nothing through: no need to look
            if (near[k] && wz > 34 && u > lo && u < hi && inBay > 0.16 && inBay < 0.84 && w > -0.03 && w < 1.03 && c > 0 && r > 0 && c < C - 1 && r < this.rows - 1) {
                const l = i - 3, e = i + 3, a = i - C * 3, b = i + C * 3;
                const ax = p[e] - p[l], ay = p[e + 1] - p[l + 1], az = p[e + 2] - p[l + 2];
                const bx = p[b] - p[a], by = p[b + 1] - p[a + 1], bz = p[b + 2] - p[a + 2];
                const wide = JUMP + Math.abs(wz) * 0.02;
                if (ax * ax + ay * ay + az * az < wide * wide * 4 && bx * bx + by * by + bz * bz < wide * wide * 6) {
                    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
                    const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
                    const facing = Math.abs((nx * sx + ny * sy + nz * sz) / len);
                    const left = shade[k - 1], above = shade[k - C];         // every other corner asks its two neighbours, like the black squares of a chessboard
                    const open = ((r + c) & 1) === 1 && left >= 0 && above >= 0 ? (left + above) * 0.5 : this.march(x, y, z, sx, sy, sz, Math.min(190, wz));
                    shade[k] = open;
                    bright = Math.min(1, 0.25 + 1.1 * facing) * Math.min(1, (wz - 34) / 12) * open;
                }
            }
            shine[k] = bright;
        }
        this.nextRow = r < this.rows ? r : 0;
        this.spent.light += Date.now() - t0;
        this.spent.lights++;
        if (this.nextRow) return;                                        // the rest follows in the next frames
        const n = C * this.rows, last = this.rows - 1;
        for (let r = 0, k = 0, q = 0; r <= last; r++) for (let c = 0; c < C; c++, k++, q += 9) {
            let b = shine[k];
            if (b > 0 && c > 0 && r > 0 && c < C - 1 && r < last) {      // an edge fades over its neighbours instead of ending in teeth
                const across = shine[k - 1] + shine[k + 1] + shine[k - C] + shine[k + C];
                const corner = shine[k - C - 1] + shine[k - C + 1] + shine[k + C - 1] + shine[k + C + 1];
                const mean = (4 * b + 2 * across + corner) / 16;
                b = Math.min(b, mean * mean / b);                        // the inside keeps its light, the rim goes down quickly
            }
            b *= amount;
            v[q + 5] = red * b; v[q + 6] = green * b; v[q + 7] = blue * b; v[q + 8] = 1;
        }
        this.builder.eraseVertices(0, this.builder.getVerticesCount());
        this.builder.appendVerticesInterleavedFromTypedArray(v, n * 9);
        this.builder.updateMesh();
    }

    private makeMesh(): void {
        const b = new MeshBuilder([{ name: "position", components: 3 }, { name: "texture0", components: 2 }, { name: "color", components: 4 }]);
        b.topology = MeshTopology.Triangles;
        b.indexType = MeshIndexType.UInt16;
        const C = this.cols, tri = new Uint16Array((C - 1) * (this.rows - 1) * 6);
        let q = 0;
        for (let r = 0; r < this.rows - 1; r++) for (let c = 0; c < C - 1; c++) {
            const i = r * C + c;
            tri[q++] = i; tri[q++] = i + C; tri[q++] = i + 1; tri[q++] = i + 1; tri[q++] = i + C; tri[q++] = i + C + 1;
        }
        b.appendVerticesInterleavedFromTypedArray(this.corners!, C * this.rows * 9);
        b.appendIndicesFromTypedArray(tri, q);
        this.visual.mesh = b.getMesh();
        b.updateMesh();
        this.builder = b;
    }
}

/** Where a ray meets a level plane; null when it runs along it or away from it. */
export function rayOnLevel(from: vec3, dir: vec3, y: number): vec3 | null {
    if (Math.abs(dir.y) < 0.02) return null;
    const t = (y - from.y) / dir.y;
    return t > 5 && t < 1200 ? from.add(dir.uniformScale(t)) : null;
}
