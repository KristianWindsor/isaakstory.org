// What a thing looks like once it has been knocked loose. Each of these follows a
// rigid body, and `restore` puts everything back as it stood.
import * as THREE from 'three';

/** Detach a building, a tree or one figure of a photograph from its batch. Only the
 *  index range changes in the original mesh, so the whole scene can be restored.
 *  `floor` lists plan outlines. It closes the underside, which nobody sees before. */
export class FlyingMesh extends THREE.Group {
  constructor(parent, body, range, floor) {
    super();
    this.body = body;
    const { x, y, z } = body.plan;
    const { mesh, start, count, firstIndex, indices } = range;
    const source = mesh.geometry, g = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(source.attributes)) {
      const values = a.array.slice(start * a.itemSize, (start + count) * a.itemSize);
      g.setAttribute(name, new THREE.BufferAttribute(values, a.itemSize, a.normalized));
    }
    this.batch = source.index;
    this.offset = firstIndex;
    this.original = this.batch.array.slice(firstIndex, firstIndex + indices);
    g.setIndex(new THREE.BufferAttribute(this.original.map(i => i - start), 1));
    g.translate(-x, -y, -z);
    const model = new THREE.Mesh(g, mesh.material);
    model.customDepthMaterial = mesh.customDepthMaterial;
    model.castShadow = model.receiveShadow = true;
    this.add(model);
    if (floor) {
      const outlines = floor.map(p => new THREE.Shape(p.map(([u, v]) => new THREE.Vector2(u, v))));
      const slab = new THREE.ExtrudeGeometry(outlines, { depth: .55, bevelEnabled: false });
      slab.rotateX(Math.PI / 2).translate(-x, -body.plan.h / 2 - .16, -z);
      this.base = new THREE.Mesh(slab, new THREE.MeshStandardMaterial({ color: 0x926949 }));
      this.add(this.base);
    }
    this.batch.array.fill(0, firstIndex, firstIndex + indices);
    this.batch.addUpdateRange(firstIndex, indices);
    this.batch.needsUpdate = true;
    parent.add(this);
    this.update();
  }

  update() {
    this.position.copy(this.body.position);
    this.quaternion.copy(this.body.quaternion);
  }

  restore() {
    this.removeFromParent();
    this.batch.array.set(this.original, this.offset);
    this.batch.addUpdateRange(this.offset, this.original.length);
    this.batch.needsUpdate = true;
    for (const mesh of this.children) mesh.geometry.dispose();
    this.base?.material.dispose();
  }
}

/** Street figures keep their original clothes, size and facing. Move just the
 *  struck instance, or the photographer's whole rig, around its center. */
export class FlyingInstance {
  constructor(body) {
    this.body = body;
    const { piece: { mesh, index }, x, y, z } = body.plan;
    this.original = new THREE.Matrix4();
    if (mesh.isInstancedMesh) mesh.getMatrixAt(index, this.original);
    else this.original.compose(mesh.position, mesh.quaternion, mesh.scale);
    this.local = new THREE.Matrix4().makeTranslation(-x, -y, -z).multiply(this.original);
    this.pose = new THREE.Matrix4();
    this.rotation = new THREE.Quaternion();
  }

  set(matrix) {
    const { mesh, index } = this.body.plan.piece;
    if (mesh.isInstancedMesh) {
      mesh.setMatrixAt(index, matrix);
      mesh.instanceMatrix.needsUpdate = true;
    } else matrix.decompose(mesh.position, mesh.quaternion, mesh.scale);
  }

  update() {
    this.pose.makeRotationFromQuaternion(this.rotation.copy(this.body.quaternion));
    const { x, y, z } = this.body.position;
    this.set(this.pose.setPosition(x, y, z).multiply(this.local));
  }

  restore() { this.set(this.original); }
}

/** A car or tree of 2026 on its own. Its geometry and paint stay shared with the ones
 *  still standing. `parts` lists what to draw: geometry, material, places and color. */
export class FlyingCopy extends THREE.Group {
  constructor(parent, body, parts) {
    super();
    this.body = body;
    const { x, y, z } = body.plan, m = new THREE.Matrix4(), c = new THREE.Color();
    for (const { geometry, material, at, color } of parts) {
      const mesh = new THREE.InstancedMesh(geometry, material, at.length);
      at.forEach((place, i) => {
        mesh.setMatrixAt(i, m.makeTranslation(-x, -y, -z).multiply(place));
        mesh.setColorAt(i, c.set(color));
      });
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.add(mesh);
    }
    parent.add(this);
    this.update();
  }

  update() {
    this.position.copy(this.body.position);
    this.quaternion.copy(this.body.quaternion);
  }

  restore() {
    this.removeFromParent();
    for (const mesh of this.children) mesh.dispose();
  }
}
