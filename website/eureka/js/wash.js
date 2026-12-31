// One shader over a whole picture, for what the graphics card works out by itself: the sky, the light that comes round
// corners, and each step of the darkroom.
//
// Two habits keep shaders quick to compile on Windows, where the compiler would rather write a loop out in full. A lookup in
// a loop or a branch names the size of the picture that it wants (textureLod), or how fast its coordinates change
// (textureGrad). And a long loop runs up to a number that the compiler can't know beforehand. Shadow maps are different: they
// come in one size, and only texture() finds its way into a vertex shader there.
import * as THREE from 'three';

const sheet = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

export class Wash {
  /** `out` is for a shader that fills several pictures at once. */
  constructor(fragment, uniforms, { defines = {}, out = 'out vec4 ink;' } = {}) {
    this.uniforms = uniforms;
    this.mesh = new THREE.Mesh(sheet, new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms, defines, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: 'in vec3 position; out vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4( position, 1.0 ); }',
      fragmentShader: `precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D; precision highp sampler2DShadow; in vec2 vUv; ${out}\n${fragment}`,
    }));
    this.mesh.frustumCulled = false;
  }
  /** Compile it already. The driver does that by itself while the page has other work. */
  prepare(renderer) { renderer.compile(this.mesh, flat); }
  run(renderer, target, layer = 0) { renderer.setRenderTarget(target, layer); renderer.render(this.mesh, flat); }
  dispose() { this.mesh.material.dispose(); }
}
