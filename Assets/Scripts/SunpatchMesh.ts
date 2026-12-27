// Sunpatch: puts a Shape (plain numbers) into a mesh on a scene object. Owns nothing but its own visual.
import { Shape } from "./SunpatchShapes";

export class SunpatchMesh {
    readonly visual: RenderMeshVisual;
    private builder: MeshBuilder;
    private count = 0;

    constructor(host: SceneObject, material: Material) {
        this.visual = host.createComponent("Component.RenderMeshVisual") as RenderMeshVisual;
        this.visual.mainMaterial = material;
        this.builder = new MeshBuilder([{ name: "position", components: 3 }, { name: "color", components: 4 }]);
        this.builder.topology = MeshTopology.Triangles;
        this.builder.indexType = MeshIndexType.UInt16;
        this.visual.mesh = this.builder.getMesh();
    }

    set(s: Shape): void {
        const n = s.corners.length / 7;
        if (this.count > 0) this.builder.eraseVertices(0, this.count);
        this.builder.appendVerticesInterleaved(s.corners);
        if (n !== this.count) {
            const old = this.builder.getIndicesCount();
            if (old > 0) this.builder.eraseIndices(0, old);
            this.builder.appendIndices(s.triangles);
        }
        this.count = n;
        if (this.builder.isValid()) this.builder.updateMesh();
    }
}
