// Sunpatch: where the sun is, where a window throws its light, and how long a spot stays lit.
// Pure functions, no Lens Studio types, so the same file is tested in Node (test/sunmath.test.mjs).
//
// Window space, in centimetres: the origin is on the floor under the middle of the window.
// +x is to the right when you stand in the room and look out, +y is up, +z points into the room.

export interface Pt { x: number; z: number }
export interface Sun { right: number; up: number; out: number }          // unit vector towards the sun, seen from the window
export interface Pane { x0: number; x1: number; y0: number; y1: number }
export interface WindowSpec { panes: Pane[]; facingDeg: number; latitudeDeg: number }

const RAD = Math.PI / 180;
export const JUNE = 23.44, MARCH = 0, DECEMBER = -23.44;                   // the sun's tilt at its two turning points and between them

/** Tilt of the sun for a day of the year (1 to 365), in degrees. */
export function declination(dayOfYear: number): number {
    return -23.44 * Math.cos(RAD * (360 / 365) * (dayOfYear + 10));
}

/** Elevation and compass bearing of the sun for a season (its tilt, tiltDeg) at a solar hour (12 = highest). */
export function sunAngles(latitudeDeg: number, tiltDeg: number, hour: number): { elevation: number; azimuth: number } {
    const lat = latitudeDeg * RAD, dec = tiltDeg * RAD, h = (hour - 12) * 15 * RAD;
    const sinEl = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(h);
    const el = Math.asin(Math.max(-1, Math.min(1, sinEl)));
    const east = -Math.cos(dec) * Math.sin(h);
    const north = Math.cos(lat) * Math.sin(dec) - Math.sin(lat) * Math.cos(dec) * Math.cos(h);
    return { elevation: el / RAD, azimuth: ((Math.atan2(east, north) / RAD) + 360) % 360 };
}

/** The same sun, seen from a window that faces facingDeg (180 = south). */
export function sunFromWindow(w: WindowSpec, tiltDeg: number, hour: number): Sun {
    const a = sunAngles(w.latitudeDeg, tiltDeg, hour);
    const el = a.elevation * RAD, off = (a.azimuth - w.facingDeg) * RAD;
    return { right: Math.cos(el) * Math.sin(off), up: Math.sin(el), out: Math.cos(el) * Math.cos(off) };
}

/** True when sunlight can come in: the sun is up and in front of the glass. */
export function shinesIn(s: Sun): boolean {
    return s.up > 0.02 && s.out > 0.02;
}

/** A window with a cross in it: four panes, so the patch on the floor reads as window light. */
export function crossWindow(widthCm: number, heightCm: number, sillCm: number, barCm: number): Pane[] {
    const w = widthCm / 2, b = barCm / 2, mid = sillCm + heightCm / 2, top = sillCm + heightCm;
    return [
        { x0: -w, x1: -b, y0: sillCm, y1: mid - b }, { x0: b, x1: w, y0: sillCm, y1: mid - b },
        { x0: -w, x1: -b, y0: mid + b, y1: top }, { x0: b, x1: w, y0: mid + b, y1: top },
    ];
}

/** The same window several times along one wall, the middle one in the middle. */
export function windowRow(one: Pane[], count: number, spacingCm: number): Pane[] {
    const out: Pane[] = [];
    for (let i = 0; i < count; i++) {
        const by = (i - (count - 1) / 2) * spacingCm;
        for (const p of one) out.push({ x0: p.x0 + by, x1: p.x1 + by, y0: p.y0, y1: p.y1 });
    }
    return out;
}

/** Where the light of one pane lands on the floor: a parallelogram, cut off at the walls. */
export function patchOnFloor(p: Pane, s: Sun, halfWidthCm: number, depthCm: number): Pt[] {
    if (!shinesIn(s)) return [];
    const land = (x: number, y: number): Pt => ({ x: x - (s.right / s.up) * y, z: (s.out / s.up) * y });
    let poly = [land(p.x0, p.y0), land(p.x1, p.y0), land(p.x1, p.y1), land(p.x0, p.y1)];
    poly = clip(poly, (q) => q.x + halfWidthCm);
    poly = clip(poly, (q) => halfWidthCm - q.x);
    poly = clip(poly, (q) => depthCm - q.z);
    return poly;
}

/** Keep the part of a convex shape where inside() is not negative. */
function clip(poly: Pt[], inside: (p: Pt) => number): Pt[] {
    const out: Pt[] = [];
    for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length], da = inside(a), db = inside(b);
        if (da >= 0) out.push(a);
        if ((da >= 0) !== (db >= 0)) {
            const t = da / (da - db);
            out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
        }
    }
    return out;
}

/** Is a spot (heightCm above the floor) in the sun right now? */
export function isLit(w: WindowSpec, s: Sun, spot: Pt, heightCm: number): boolean {
    if (!shinesIn(s) || spot.z <= 0) return false;
    const t = spot.z / s.out, x = spot.x + s.right * t, y = heightCm + s.up * t;
    return w.panes.some((p) => x >= p.x0 && x <= p.x1 && y >= p.y0 && y <= p.y1);
}

/** The whole day for one spot: total hours of sun, and whether each slot of the day is lit. */
export function sunDay(w: WindowSpec, tiltDeg: number, spot: Pt, heightCm: number, stepMinutes = 5): { hours: number; lit: boolean[] } {
    const lit: boolean[] = [];
    let n = 0;
    for (let m = 0; m < 1440; m += stepMinutes) {
        const on = isLit(w, sunFromWindow(w, tiltDeg, (m + stepMinutes / 2) / 60), spot, heightCm);
        lit.push(on);
        if (on) n++;
    }
    return { hours: (n * stepMinutes) / 60, lit };
}

/** First and last hour with the sun above the horizon. */
export function daylight(latitudeDeg: number, tiltDeg: number): { rise: number; set: number } {
    const lat = latitudeDeg * RAD, dec = tiltDeg * RAD;
    const h = Math.acos(Math.max(-1, Math.min(1, -Math.tan(lat) * Math.tan(dec)))) / RAD / 15;
    return { rise: 12 - h, set: 12 + h };
}

export function hoursText(hours: number): string {
    const m = Math.round((hours * 60) / 5) * 5;
    if (m === 0) return "No sun";
    const h = Math.floor(m / 60), rest = m % 60;
    return h === 0 ? `${rest} min of sun` : rest === 0 ? `${h} h of sun` : `${h} h ${rest} min of sun`;
}

export function clockText(hour: number): string {
    const m = Math.round((hour * 60) / 5) * 5;
    return `${Math.floor(m / 60)}:${("0" + (m % 60)).slice(-2)}`;
}

/** The months in which the sun has this tilt. Every season but the two turning points comes round twice. */
export function seasonText(tiltDeg: number): string {
    const names = ["December", "January / November", "February / October", "March / September", "April / August", "May / July", "June"];
    const at = Math.acos(Math.max(-1, Math.min(1, -tiltDeg / JUNE))) / RAD / 30;           // 0 in December, 6 in June
    return names[Math.round(at)];
}

/** The little sky you hold the sun in: across is the hour, up is how high the sun stands. Both are true to the real sky. */
export class SkyDial {
    private latitudeDeg: number;
    private cmPerHour: number;
    private cmPerDegree: number;

    constructor(latitudeDeg: number, cmPerHour: number, cmPerDegree: number) {
        this.latitudeDeg = latitudeDeg;
        this.cmPerHour = cmPerHour;
        this.cmPerDegree = cmPerDegree;
    }

    toDial(tiltDeg: number, hour: number): { x: number; y: number } {
        return { x: (hour - 12) * this.cmPerHour, y: sunAngles(this.latitudeDeg, tiltDeg, hour).elevation * this.cmPerDegree };
    }

    /** Wherever the hand goes, the sun stays in a place it really visits: between the December and the June path, above the horizon. */
    fromDial(x: number, y: number): { tilt: number; hour: number } {
        const day = daylight(this.latitudeDeg, JUNE);
        const hour = Math.max(day.rise + 0.05, Math.min(day.set - 0.05, 12 + x / this.cmPerHour));
        const want = Math.max(0, y / this.cmPerDegree);
        let lo = DECEMBER, hi = JUNE;                                                        // higher sun = later in spring: search for it
        for (let i = 0; i < 30; i++) {
            const mid = (lo + hi) / 2;
            if (sunAngles(this.latitudeDeg, mid, hour).elevation < want) lo = mid; else hi = mid;
        }
        return { tilt: (lo + hi) / 2, hour };
    }

    /** The sun's path across the dial on one day, for the thin guide lines. */
    path(tiltDeg: number, points: number): { x: number; y: number }[] {
        const d = daylight(this.latitudeDeg, tiltDeg), out: { x: number; y: number }[] = [];
        for (let i = 0; i < points; i++) out.push(this.toDial(tiltDeg, d.rise + ((d.set - d.rise) * i) / (points - 1)));
        return out;
    }
}
