// Sunpatch: the few words in the Lens. Owns the Text components and nothing else; SunpatchMain tells it what to say.
@component
export class SunpatchLabelsUI extends BaseScriptComponent {
    @input
    @hint("Size of the label next to the sun")
    timeSize: number = 48;

    @input
    @hint("Size of the label above the plant")
    hoursSize: number = 170;

    private time: Text | null = null;
    private month: Text | null = null;
    private hours: Text | null = null;
    private season: Text | null = null;
    private hint: Text | null = null;
    private sunHost: SceneObject | null = null;
    private hoursHost: SceneObject | null = null;

    /** Make the labels: two by the sun (on the dial), two above the plant. */
    build(dial: SceneObject): void {
        const sun = this.host("SunLabel", dial);
        this.sunHost = sun;
        this.time = this.make("Time", sun, this.timeSize, new vec4(1, 0.95, 0.85, 1), 1);
        this.month = this.make("Month", sun, this.timeSize * 0.68, new vec4(1, 0.8, 0.5, 1), -1.2);
        this.hint = this.make("Hint", sun, this.timeSize * 0.68, new vec4(1, 0.95, 0.85, 1), -9.6);
        this.hint.text = "Pull the sun";
        this.hoursHost = this.host("PlantLabel", null);
        this.hours = this.make("Hours", this.hoursHost, this.hoursSize, new vec4(1, 0.95, 0.85, 1), 4);
        this.season = this.make("Season", this.hoursHost, this.hoursSize * 0.62, new vec4(1, 0.8, 0.5, 1), -3.6);
    }

    showTime(time: string, month: string, x: number, y: number, seen: number): void {
        if (!this.time || !this.month || !this.sunHost) return;
        this.time.text = time;
        this.month.text = month;
        this.sunHost.getTransform().setLocalPosition(new vec3(x, y + 5.6, 0));
        this.fade(this.time, seen);
        this.fade(this.month, seen);
    }

    /** The line under the sun. */
    showHint(seen: number): void {
        if (this.hint) this.fade(this.hint, seen);
    }

    showHours(line: string, season: string, at: vec3, viewer: vec3, seen: number): void {
        if (!this.hours || !this.season || !this.hoursHost) return;
        this.hours.text = line;
        this.season.text = season;
        const t = this.hoursHost.getTransform(), to = viewer.sub(at);
        t.setWorldPosition(at);
        t.setWorldRotation(quat.lookAt(new vec3(to.x, to.y * 0.6, to.z).normalize(), vec3.up()));
        this.fade(this.hours, seen);
        this.fade(this.season, seen);
    }

    private fade(t: Text, seen: number): void {
        const c = t.textFill.color;
        c.w = seen;
        t.textFill.color = c;
        t.enabled = seen > 0.02;
    }

    private host(name: string, parent: SceneObject | null): SceneObject {
        const o = global.scene.createSceneObject(name);
        o.setParent(parent ?? this.getSceneObject());
        return o;
    }

    private make(name: string, parent: SceneObject, size: number, colour: vec4, y: number): Text {
        const o = this.host(name, parent), t = o.createComponent("Component.Text") as Text;
        o.getTransform().setLocalPosition(new vec3(0, y, 0));
        t.size = size;
        t.textFill.color = colour;
        t.horizontalAlignment = HorizontalAlignment.Center;
        t.verticalAlignment = VerticalAlignment.Center;
        t.horizontalOverflow = HorizontalOverflow.Overflow;
        t.text = "";
        return t;
    }
}
