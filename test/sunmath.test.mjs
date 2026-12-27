import test from "node:test"; import assert from "node:assert/strict";
import * as S from "../Assets/Scripts/SunMath.ts";
const near = (a, b, e) => assert.ok(Math.abs(a - b) <= e, `${a} is not within ${e} of ${b}`);
const JUN = S.JUNE, DEC = S.DECEMBER, w = { panes: S.crossWindow(120, 130, 90, 6), facingDeg: 180, latitudeDeg: 48.14 };
test("noon sun over Munich: about 65 degrees in June, 18 in December", () => {
  near(S.sunAngles(48.14, JUN, 12).elevation, 65.3, 0.2); near(S.sunAngles(48.14, DEC, 12).elevation, 18.4, 0.2);
  near(S.sunAngles(48.14, DEC, 12).azimuth, 180, 0.01); assert.ok(S.sunAngles(48.14, DEC, 9).azimuth < 180); });
test("day length: about 16 h and 8 h", () => { const l = d => { const x = S.daylight(48.14, d); return x.set - x.rise; }; near(l(JUN), 16, 0.3); near(l(DEC), 8, 0.3); });
test("morning sun is on the left when you look out south, and the patch falls to the right", () => {
  const s = S.sunFromWindow(w, DEC, 10); assert.ok(s.right < 0); const p = S.patchOnFloor(w.panes[0], s, 1e6, 1e6); assert.ok(p.every(q => q.x > -60)); });
test("winter light reaches deep into the room, summer light stays by the window", () => {
  const far = d => Math.max(...w.panes.flatMap(p => S.patchOnFloor(p, S.sunFromWindow(w, d, 12), 1e6, 1e6)).map(q => q.z));
  near(far(DEC), 220 / Math.tan(18.4 * Math.PI / 180), 8); near(far(JUN), 220 / Math.tan(65.3 * Math.PI / 180), 3); assert.ok(far(DEC) > 5 * far(JUN)); });
test("a spot is lit exactly when it lies in the patch (floor level)", () => {
  const inside = (poly, q) => poly.length > 2 && [1, -1].some(g => poly.every((a, i) => { const b = poly[(i + 1) % poly.length]; return g * ((b.x - a.x) * (q.z - a.z) - (b.z - a.z) * (q.x - a.x)) >= 0; }));
  let on = 0; for (let k = 0; k < 20000; k++) { const s = S.sunFromWindow(w, S.declination(1 + Math.floor(k / 60)), 7 + (k % 60) / 6), q = { x: Math.sin(k) * 200, z: 5 + (k * 37 % 500) };
    const a = S.isLit(w, s, q, 0), b = w.panes.some(p => inside(S.patchOnFloor(p, s, 1e6, 1e6), q)); if (a) on++; assert.equal(a, b); } assert.ok(on > 500); });
test("light is cut off at the walls", () => { for (const p of w.panes) for (const q of S.patchOnFloor(p, S.sunFromWindow(w, DEC, 9.5), 180, 400)) { assert.ok(Math.abs(q.x) <= 180.001 && q.z <= 400.001); } });
test("no light at night or from behind the wall", () => { assert.equal(S.shinesIn(S.sunFromWindow(w, DEC, 3)), false); assert.equal(S.shinesIn(S.sunFromWindow({ ...w, facingDeg: 0 }, DEC, 12)), false); });
test("words", () => { assert.equal(S.hoursText(0), "No sun"); assert.equal(S.hoursText(2.5), "2 h 30 min of sun"); assert.equal(S.hoursText(0.5), "30 min of sun"); assert.equal(S.clockText(9.5), "9:30"); assert.equal(S.clockText(11.999), "12:00"); });
test("tilt through the year", () => { near(S.declination(172), 23.44, 0.05); near(S.declination(355), -23.44, 0.05); near(S.declination(80), 0, 1); });
test("the dial gives back what it was given, all day and all year", () => { const d = new S.SkyDial(48.14, 1.5, 0.16);
  for (let tilt = -23; tilt <= 23; tilt += 2) { const l = S.daylight(48.14, tilt); for (let h = l.rise + 0.2; h < l.set - 0.2; h += 0.37) { const p = d.toDial(tilt, h), b = d.fromDial(p.x, p.y); near(b.hour, h, 0.001); near(b.tilt, tilt, 0.01); } } });
test("the dial never lets the sun leave the sky", () => { const d = new S.SkyDial(48.14, 1.5, 0.16);
  for (let x = -60; x <= 60; x += 3) for (let y = -40; y <= 40; y += 3) { const b = d.fromDial(x, y); assert.ok(Math.abs(b.tilt) <= 23.45); assert.ok(S.sunAngles(48.14, b.tilt, b.hour).elevation > -0.1, `${x} ${y}`); } });
test("season names", () => { assert.equal(S.seasonText(S.DECEMBER), "December"); assert.equal(S.seasonText(0), "March / September"); assert.equal(S.seasonText(S.JUNE), "June"); assert.equal(S.seasonText(S.declination(319)), "January / November"); });
test("three windows in a row: the middle one stays, the others stand beside it", () => { const r = S.windowRow(S.crossWindow(95, 195, 37, 5), 3, 174); assert.equal(r.length, 12); assert.equal(r[4].x0, -47.5); assert.equal(r[0].x0, -47.5 - 174); assert.equal(r[11].x1, 47.5 + 174); });
