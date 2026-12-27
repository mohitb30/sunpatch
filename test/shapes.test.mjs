import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { pathToFileURL } from "node:url";
// Lens Studio imports have no file ending and Node needs one: test copies that have it.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sunpatch-")), src = new URL("../Assets/Scripts/", import.meta.url);
for (const f of ["SunMath.ts", "SunpatchShapes.ts"]) fs.writeFileSync(path.join(dir, f), fs.readFileSync(new URL(f, src), "utf8").replace(/import \{ Pt, Pane, Sun, shinesIn \} from "\.\/SunMath"/, 'import { shinesIn } from "./SunMath.ts"; import type { Pt, Pane, Sun } from "./SunMath.ts"'));
const S = await import(pathToFileURL(path.join(dir, "SunMath.ts"))), H = await import(pathToFileURL(path.join(dir, "SunpatchShapes.ts")));
const w = { panes: S.crossWindow(120, 130, 90, 6), facingDeg: 180, latitudeDeg: 48.14 }, gold = [1, 0.8, 0.4];
const sound = s => { assert.equal(s.corners.length % 7, 0); assert.ok(s.corners.every(Number.isFinite)); const n = s.corners.length / 7; assert.ok(s.triangles.every(i => i >= 0 && i < n)); assert.equal(s.triangles.length % 3, 0); return n; };
const at = (s, i) => s.corners.slice(i * 7, i * 7 + 7);
test("the patch keeps its corner count from dawn to dusk, so the mesh is only moved", () => { const seen = new Set();
  for (const tilt of [S.DECEMBER, 0, S.JUNE]) for (let h = 0; h < 24; h += 0.25) { const sun = S.sunFromWindow(w, tilt, h); seen.add(sound(H.floorPatch(w.panes.map(p => S.patchOnFloor(p, sun, 250, 600)), 7, 0.4, gold, 1))); for (const p of w.panes) assert.ok(S.patchOnFloor(p, sun, 250, 600).length <= 7); seen.add(sound(H.shafts(w.panes, sun, gold, 0.2)) - 4); }
  assert.equal(seen.size, 1); });
test("no light, no brightness", () => { const s = H.floorPatch(w.panes.map(() => []), 7, 0.4, gold, 1); assert.ok(s.corners.filter((_, i) => i % 7 >= 3).every(v => v === 0)); });
test("shafts end where the patch lies", () => { const sun = S.sunFromWindow(w, S.DECEMBER, 11), s = H.shafts(w.panes, sun, gold, 0.2), p = S.patchOnFloor(w.panes[0], sun, 1e6, 1e6); for (let i = 0; i < 4; i++) { const c = at(s, i * 2 + 1); assert.ok(Math.abs(c[0] - p[i].x) < 1e-6 && Math.abs(c[2] - p[i].z) < 1e-6 && c[1] === 0); } });
test("noon on the ring points to the window, morning lies on the left", () => { const lit = Array.from({ length: 288 }, (_, i) => i >= 138 && i < 150); const s = H.dayRing(lit, 48, 16, 20, 0.5, [1, 1, 1], [0.1, 0.1, 0.1]); sound(s);
  const on = []; for (let i = 0; i < s.corners.length / 7; i++) if (at(s, i)[3] > 0.3) on.push(at(s, i)); assert.equal(on.length, 8); assert.ok(on.every(c => c[2] < -15)); 
  const nine = H.dayRing(Array.from({ length: 288 }, (_, i) => i >= 108 && i < 114), 48, 16, 20, 0.5, [1, 1, 1], [0, 0, 0]); for (let i = 0; i < nine.corners.length / 7; i++) if (at(nine, i)[3] > 0.3) assert.ok(at(nine, i)[0] < 0 && at(nine, i)[2] < 0); });
test("a frame keeps its width in the corners", () => { const s = H.ribbon([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 80 }, { x: 0, y: 80 }], 2, [1, 1, 1], 1, true); assert.equal(sound(s), 8); const c = at(s, 0), d = at(s, 1); assert.ok(Math.abs(Math.hypot(c[0] - d[0], c[1] - d[1]) - 2 * Math.SQRT2) < 1e-6); });
