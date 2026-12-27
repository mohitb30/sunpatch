// Sunpatch: pull the sun, and watch where its light falls in your own room.
// Owns: the state (day of the year, hour, where the plant stands) and the order of things.
// Expects: a window anchor (on the wall, under the middle of the window, +z into the room), a sky dial, a place for the plant.
import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable";
import { Interactor, TargetingMode } from "InteractionKit.lspkg/Core/Interactor/Interactor";
import { InteractorEvent } from "InteractionKit.lspkg/Core/Interactor/InteractorEvent";
import { clockText, crossWindow, DECEMBER, hoursText, isLit, JUNE, MARCH, seasonText, shinesIn, SkyDial, Sun, sunAngles, sunFromWindow, windowRow, WindowSpec } from "./SunMath";
import { SunpatchLabelsUI } from "./SunpatchLabelsUI";
import { SunpatchMesh } from "./SunpatchMesh";
import { Openings, rayOnLevel, SunpatchRoom } from "./SunpatchRoom";
import { dayRing, glowDisc, plant, ribbon, Rgb, shafts, Shape as Drawing } from "./SunpatchShapes";

const GOLD: Rgb = [1, 0.6, 0.2], LINE: Rgb = [1, 0.8, 0.55], OFF: Rgb = [0.1, 0.09, 0.08];
const SLOTS = 288;                                       // the day in steps of five minutes

@component
export class SunpatchMain extends BaseScriptComponent {
    @ui.group_start("Scene")
    @input @hint("On the wall under the middle of the window; its blue axis points into the room") windowAnchor!: SceneObject;
    @input @hint("The little sky with the sun in it") dial!: SceneObject;
    @input @hint("Where the plant starts") plantSpot!: SceneObject;
    @input @hint("The words") labels!: SunpatchLabelsUI;
    @input @hint("The eyes") viewer!: SceneObject;
    @input @hint("Adds window light, with texture") sunlight!: Material;
    @input @hint("Adds plain light, colours from the mesh") glow!: Material;
    @input @hint("Solid things, colours from the mesh") solid!: Material;
    @ui.group_end
    @ui.group_start("Window")
    @input @hint("Width of the glass in cm") windowWidth: number = 95;
    @input @hint("Height of the glass in cm") windowHeight: number = 195;
    @input @hint("From the floor to the glass in cm") windowSill: number = 37;
    @input @hint("Equal windows side by side; the anchor is under the middle one") windowCount: number = 3;
    @input @hint("From the middle of one window to the middle of the next, in cm") windowSpacing: number = 174;
    @input @hint("Compass direction the window looks to: 180 is south") windowFacing: number = 180;
    @input @hint("How far north the room is") latitude: number = 48.1;
    @ui.group_end
    @ui.group_start("Start")
    @input @hint("Floor below the eyes in cm, until the glasses have seen it") floorGuess: number = -155;
    @input @hint("Strength of the light") strength: number = 0.95;
    @input @hint("Show the opening sweep") opening: boolean = true;
    @input @hint("Write the time each step takes to the log") timing: boolean = false;
    @ui.group_end

    private room!: SunpatchRoom;
    private sky!: SkyDial;
    private spec!: WindowSpec;
    private row!: Openings;
    private sunObject!: SceneObject;
    private sunDisc!: SunpatchMesh;
    private todayPath!: SunpatchMesh;
    private beams!: SunpatchMesh;
    private frame!: SunpatchMesh;
    private ring!: SunpatchMesh;

    private tilt = DECEMBER;
    private hour = 9.2;
    private wantTilt = DECEMBER;
    private wantHour = 9.2;
    private holding: "sun" | "plant" | null = null;
    private near: "sun" | "plant" | null = null;
    private swell = 1;
    private touched = false;
    private pulled = false;          // the sun has been held at least once
    private hintSeen = 0;
    private settling = 0;            // the first moments of a grab, while the hand is still closing
    private nextMeasure = 0;
    private lastWords = "";
    private frames = { n: 0, step: 0, measure: 0, from: 0 };
    private grabAt = vec3.zero();
    private grabLevel = 0;
    private sunSeen = 1;
    private hoursSeen = 0;
    private beamSeen = 0;
    private beamsOn = false;
    private quietFor = 0;
    private hours = 0;
    private started = -1;

    onAwake(): void {
        if (!this.windowAnchor || !this.dial || !this.plantSpot || !this.labels || !this.viewer || !this.sunlight || !this.glow || !this.solid) {
            print("Sunpatch: an input of SunpatchMain is not wired.");
            return;
        }
        this.sky = new SkyDial(this.latitude, 1.5, 0.16);
        this.row = { left: -this.windowSpacing / 2, bottom: this.windowSill, bay: this.windowSpacing, height: this.windowHeight, count: this.windowCount };
        this.spec = { panes: windowRow(crossWindow(this.windowWidth, this.windowHeight, this.windowSill, 5), this.windowCount, this.windowSpacing), facingDeg: this.windowFacing, latitudeDeg: this.latitude };
        this.room = new SunpatchRoom(this.child("RoomLight", null), this.sunlight, this.floorGuess);
        this.buildDial();
        this.buildWindow();
        this.buildPlant();
        this.createEvent("OnStartEvent").bind(() => this.begin());
    }

    // ---------------------------------------------------------------- building

    private child(name: string, parent: SceneObject | null): SceneObject {
        const o = global.scene.createSceneObject(name);
        if (parent) o.setParent(parent);
        return o;
    }

    private buildDial(): void {
        for (const [t, b] of [[DECEMBER, 0.34], [MARCH, 0.16], [JUNE, 0.34]] as [number, number][]) new SunpatchMesh(this.child("Path", this.dial), this.glow).set(ribbon(this.sky.path(t, 40), 0.12, LINE, b));
        const ends = [this.sky.path(JUNE, 2)[0], this.sky.path(JUNE, 2)[1]];
        new SunpatchMesh(this.child("Horizon", this.dial), this.glow).set(ribbon(ends, 0.1, LINE, 0.22));
        this.todayPath = new SunpatchMesh(this.child("Today", this.dial), this.glow);
        this.sunObject = this.child("Sun", this.dial);
        this.sunDisc = new SunpatchMesh(this.child("Disc", this.sunObject), this.glow);
        this.sunDisc.set(glowDisc(3.6, GOLD, 1, 0.42));
        this.grabbable(this.sunObject, 6.5, vec3.zero(), "sun");
    }

    private buildWindow(): void {
        this.frame = new SunpatchMesh(this.child("Frame", this.windowAnchor), this.glow);
        const s: Drawing = { corners: [], triangles: [] };
        for (const p of this.spec.panes) {
            const more = ribbon([{ x: p.x0, y: p.y0 }, { x: p.x1, y: p.y0 }, { x: p.x1, y: p.y1 }, { x: p.x0, y: p.y1 }], 1, LINE, 0.3, true), n = s.corners.length / 7;
            s.corners.push(...more.corners);
            s.triangles.push(...more.triangles.map((i) => i + n));
        }
        this.frame.set(s);
        this.beams = new SunpatchMesh(this.child("Beams", this.windowAnchor), this.glow);
    }

    private buildPlant(): void {
        new SunpatchMesh(this.child("Leaves", this.plantSpot), this.solid).set(plant({ pot: [0.85, 0.42, 0.25], leaf: [0.25, 0.75, 0.3], vein: [0.5, 0.9, 0.45] }, 0.95));
        this.ring = new SunpatchMesh(this.child("Ring", this.plantSpot), this.glow);
        this.ring.set(dayRing([], 48, 11, 14, 0.6, GOLD, OFF));
        this.grabbable(this.plantSpot, 12, new vec3(0, 12, 0), "plant");
    }

    /** One collider, one Interactable: something you can pinch and pull. */
    private grabbable(host: SceneObject, radius: number, middle: vec3, what: "sun" | "plant"): void {
        const o = this.child(what === "sun" ? "GrabSun" : "GrabPlant", host);
        o.getTransform().setLocalPosition(middle);
        const c = o.createComponent("Physics.ColliderComponent") as ColliderComponent, ball = Shape.createSphereShape();
        ball.radius = radius;
        c.shape = ball;
        const hand = o.createComponent(Interactable.getTypeName()) as unknown as Interactable;
        hand.targetingMode = TargetingMode.Direct | TargetingMode.Indirect;
        hand.enableInstantDrag = true;
        this.createEvent("OnStartEvent").bind(() => {
            hand.onHoverEnter.add(() => { this.near = what; });
            hand.onHoverExit.add(() => { if (this.near === what) this.near = null; });
            hand.onTriggerStart.add((e: InteractorEvent) => this.grab(what, e.interactor));
            hand.onDragUpdate.add((e: InteractorEvent) => this.pull(what, e.interactor));
            const end = () => this.letGo();
            hand.onTriggerEnd.add(end);
            hand.onTriggerEndOutside.add(end);
            hand.onTriggerCanceled.add(end);
        });
    }

    // ---------------------------------------------------------------- running

    private begin(): void {
        this.labels.build(this.dial);
        this.room.onFirstLook = () => { this.started = getTime(); this.settlePlant(); };
        this.room.start();
        this.placeOnFloor();
        this.placeSun();
        this.createEvent("UpdateEvent").bind(() => this.step(Math.min(0.1, getDeltaTime())));
        print("Sunpatch: ready");
    }

    private placeOnFloor(): void {
        const t = this.windowAnchor.getTransform(), p = t.getWorldPosition();
        if (Math.abs(p.y - this.room.floorY) > 0.5) t.setWorldPosition(new vec3(p.x, this.room.floorY, p.z));
    }

    private step(dt: number): void {
        const t0 = Date.now();
        const since = this.started < 0 ? 0 : getTime() - this.started;
        this.room.glow = Math.min(1, since / 1.5);
        if (this.opening && !this.touched && this.started >= 0) this.sweep(since);
        const ease = 1 - Math.exp(-dt * (this.holding === "sun" ? 18 : 6));
        this.tilt += (this.wantTilt - this.tilt) * ease;
        this.hour += (this.wantHour - this.hour) * ease;
        this.placeSun();
        this.layLight();

        if (this.holding !== "plant" && getTime() > this.nextMeasure) { this.nextMeasure = getTime() + (this.holding === "sun" ? 0.12 : Math.abs(this.wantTilt - this.tilt) > 0.05 ? 0.3 : 1.5); this.measure(); }
        this.quietFor = this.holding === "sun" || (this.opening && !this.touched) ? 0 : this.quietFor + dt;
        this.sunSeen = this.toward(this.sunSeen, this.quietFor < 2 ? 1 : 0, dt * 3);
        this.beamSeen = this.toward(this.beamSeen, this.quietFor < 0.6 ? 1 : 0, dt * 1.6);
        this.hoursSeen = this.toward(this.hoursSeen, this.holding === "plant" ? 0.25 : this.lookingAtPlant() ? 1 : 0, dt * 3);
        const at = this.sky.toDial(this.tilt, this.hour);
        this.invite(dt);
        this.labels.showTime(clockText(this.hour), seasonText(this.tilt), at.x, at.y, this.sunSeen);
        const p = this.plantSpot.getTransform().getWorldPosition();
        this.labels.showHours(hoursText(this.hours), "in " + seasonText(this.tilt), p.add(new vec3(0, 38, 0)), this.viewer.getTransform().getWorldPosition(), this.hoursSeen);
        if (this.timing) this.clock(Date.now() - t0);
    }

    private clock(ms: number): void {
        const f = this.frames, s = this.room.spent;
        f.n++; f.step += ms;
        if (getTime() - f.from < 3) return;
        const per = (a: number, b: number) => (b ? (a / b).toFixed(1) : "-");
        print(`Sunpatch time: ${(f.n / (getTime() - f.from)).toFixed(1)} fps, step ${per(f.step, f.n)} ms, look ${per(s.look, s.looks)} ms, light ${per(s.light, s.lights)} ms, measuring ${f.measure} ms`);
        this.frames = { n: 0, step: 0, measure: 0, from: getTime() };
        s.look = s.looks = s.light = s.lights = 0;
    }

    /** The first seconds: a December day goes by, then the sun climbs to June and comes back. */
    private sweep(t: number): void {
        const s = (a: number, b: number) => { const x = Math.max(0, Math.min(1, (t - a) / (b - a))); return x * x * (3 - 2 * x); };
        this.wantHour = 9.2 + 4.6 * s(1, 5) - 1.8 * s(5.2, 7);
        this.wantTilt = DECEMBER + (JUNE - DECEMBER) * (s(6, 8.5) - s(9.5, 11.5));
        if (t > 12) { this.touched = true; this.measure(); }
    }

    /** Until the sun has been pulled once, a short line says that it can be, and the sun breathes. */
    private invite(dt: number): void {
        const wanted = !this.pulled && this.started >= 0 && (!this.opening || this.touched) && this.holding === null;
        this.hintSeen = this.toward(this.hintSeen, wanted ? 1 : 0, dt * 2);
        this.labels.showHint(this.hintSeen);
    }

    private toward(v: number, goal: number, by: number): number { return v < goal ? Math.min(goal, v + by) : Math.max(goal, v - by); }

    private placeSun(): void {
        const p = this.sky.toDial(this.tilt, this.hour);
        const t = this.sunObject.getTransform();
        t.setLocalPosition(new vec3(p.x, p.y, 0.2));
        const breath = this.hintSeen > 0 ? 0.14 * this.hintSeen * Math.sin(getTime() * 3.2) : 0;
        this.swell += ((this.holding === "sun" ? 1.35 : this.near === "sun" ? 1.2 : 1) - this.swell) * 0.2;        // it grows a little under your hand
        this.sunDisc.visual.getSceneObject().getTransform().setLocalScale(vec3.one().uniformScale(this.swell + breath));
        this.todayPath.set(ribbon(this.sky.path(this.tilt, 40), 0.2, GOLD, 0.8));
    }

    private sunNow(): Sun { return sunFromWindow(this.spec, this.tilt, this.hour); }

    private toWorld(sun: Sun): vec3 {
        return this.windowAnchor.getTransform().getWorldRotation().multiplyVec3(new vec3(sun.right, sun.up, -sun.out)).normalize();
    }

    private layLight(): void {
        this.placeOnFloor();
        const sun = this.sunNow(), high = sunAngles(this.latitude, this.tilt, this.hour).elevation;
        const warm = Math.max(0, Math.min(1, high / 30)), dim = Math.max(0, Math.min(1, high / 6));          // low sun is orange and weaker
        const colour = new vec3(1, 0.62 + 0.26 * warm, 0.26 + 0.42 * warm);
        this.room.light(this.windowAnchor.getTransform().getInvertedWorldTransform(), sun, this.toWorld(sun), this.row, colour, this.strength * (0.45 + 0.55 * dim));
        if (this.beamSeen > 0 || this.beamsOn) this.beams.set(shafts(this.spec.panes, sun, [colour.x, colour.y, colour.z], 0.13 * this.beamSeen * this.room.glow));
        this.beamsOn = this.beamSeen > 0;
    }

    // ---------------------------------------------------------------- hands

    private grab(what: "sun" | "plant", by: Interactor): void {
        this.holding = what;
        this.touched = true;
        if (what === "sun") {
            this.pulled = true;
            const p = this.onDial(by), at = this.sunObject.getTransform().getLocalPosition();
            this.grabAt = p ? at.sub(p) : vec3.zero();
            this.settling = 2;
        } else {
            const base = this.plantSpot.getTransform().getWorldPosition();
            this.grabLevel = (by.targetHitPosition ? by.targetHitPosition.y : base.y + 10) - base.y;
            const p = this.onLevel(by, base.y + this.grabLevel);
            this.grabAt = p ? base.sub(p) : vec3.zero();
        }
    }

    private pull(what: "sun" | "plant", by: Interactor): void {
        if (what === "sun") {
            const p = this.onDial(by);
            if (!p) return;
            if (this.settling > 0) {                    // closing the fingers moves the hand's ray: take hold again, so the sun does not jump
                this.settling--;
                this.grabAt = this.sunObject.getTransform().getLocalPosition().sub(p);
                return;
            }
            const s = this.sky.fromDial(p.x + this.grabAt.x, p.y + this.grabAt.y);
            this.wantHour = s.hour;
            this.wantTilt = s.tilt;
            return;
        }
        const t = this.plantSpot.getTransform(), now = t.getWorldPosition();
        let y = now.y;
        for (let i = 0; i < 3; i++) {
            const p = this.onLevel(by, y + this.grabLevel);
            if (!p) return;
            const x = p.x + this.grabAt.x, z = p.z + this.grabAt.z;
            const next = this.room.surfaceAt(x, z);
            if (Math.abs(next - y) < 1 || i === 2) {
                t.setWorldPosition(vec3.lerp(now, new vec3(x, next, z), 0.45));
                return;
            }
            y = next;
        }
    }

    private letGo(): void {
        if (this.holding === "plant") this.settlePlant();
        this.holding = null;
        this.measure();
    }

    private settlePlant(): void {
        const t = this.plantSpot.getTransform(), p = t.getWorldPosition();
        t.setWorldPosition(new vec3(p.x, this.room.surfaceAt(p.x, p.z), p.z));
        this.measure();
    }

    /** Where the hand or its ray is, on the little sky. */
    private onDial(by: Interactor): vec3 | null {
        const from = by.startPoint, dir = by.direction;
        if (!from || !dir) return null;
        const inv = this.dial.getTransform().getInvertedWorldTransform(), a = inv.multiplyPoint(from);
        if (by.activeTargetingMode === TargetingMode.Direct) return a;
        const d = inv.multiplyDirection(dir);
        if (Math.abs(d.z) < 0.02) return null;
        const k = -a.z / d.z;
        return k > 0 ? new vec3(a.x + d.x * k, a.y + d.y * k, 0) : null;
    }

    private onLevel(by: Interactor, y: number): vec3 | null {
        const from = by.startPoint, dir = by.direction;
        if (!from || !dir) return null;
        return by.activeTargetingMode === TargetingMode.Direct ? new vec3(from.x, y, from.z) : rayOnLevel(from, dir, y);
    }

    // ---------------------------------------------------------------- the answer

    /** Go through the day in five minute steps: is the sun on the plant, with the furniture in its way? */
    private measure(): void {
        const t0 = Date.now();
        const p = this.plantSpot.getTransform().getWorldPosition(), top = 14;
        const w = this.windowAnchor.getTransform().getInvertedWorldTransform().multiplyPoint(p);
        const lit: boolean[] = [];
        let n = 0;
        for (let i = 0; i < SLOTS; i++) {
            const sun = sunFromWindow(this.spec, this.wantTilt, ((i + 0.5) * 24) / SLOTS);
            const on = shinesIn(sun) && isLit(this.spec, sun, { x: w.x, z: w.z }, w.y + top) && this.room.clear(p.x, p.y + top, p.z, this.toWorld(sun), Math.min(200, w.z)) > 0.5;
            lit.push(on);
            if (on) n++;
        }
        this.hours = (n * 24) / SLOTS;
        this.ring.set(dayRing(lit, 48, 11, 14, 0.6, GOLD, OFF));
        const words = `${seasonText(this.wantTilt)}, plant ${w.z.toFixed(0)} cm from the window, ${hoursText(this.hours)}`;
        if (words !== this.lastWords) print("Sunpatch: " + words);
        this.lastWords = words;
        this.frames.measure += Date.now() - t0;
    }

    private lookingAtPlant(): boolean {
        const v = this.viewer.getTransform(), to = this.plantSpot.getTransform().getWorldPosition().add(new vec3(0, 12, 0)).sub(v.getWorldPosition());
        return v.getWorldRotation().multiplyVec3(new vec3(0, 0, -1)).dot(to.normalize()) > 0.93;
    }
}
