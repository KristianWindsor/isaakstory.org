// Sky dome with drifting clouds. The same sky lights the town through a small environment map.
import * as THREE from 'three';
import { air } from './materials.js';

export class Sky extends THREE.Mesh {
  constructor() {
    const uniforms = { ...air, uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uCover: { value: 0.4 }, uWisps: { value: 0.4 }, uLit: { value: new THREE.Color() }, uShade: { value: new THREE.Color() }, uDisc: { value: 1 } };
    super(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({
      uniforms, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false,
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * mat4( mat3( viewMatrix ) ) * vec4( position * 100.0, 1.0 ); gl_Position = p.xyww; }',
      fragmentShader: /* glsl */`
      varying vec3 vDir; uniform vec3 uTop, uMid, uHaze, uHazeSun, uSun, uGlow, uLit, uShade; uniform float uCover, uWisps, uTime, uDisc; uniform sampler2D uNoise;
      // A bank of cloud seen from below. Sample a little way towards the sun
      // to tell which folds face the light, with finer gaps along the edge.
      float bank( vec2 p ) {
        return texture2D( uNoise, p ).r * 0.55 + texture2D( uNoise, p * 2.7 + 0.31 ).g * 0.29
             + texture2D( uNoise, p * 7.3 + 0.17 ).b * 0.16;
      }
      void main() {
        vec3 d = normalize( vDir );
        float h = max( d.y, 0.0 ), s = clamp( dot( d, uSun ), 0.0, 1.0 ), sunward = pow( s, 7.0 );
        vec3 rim = mix( uHaze, uHazeSun, sunward );
        vec3 c = mix( rim, uMid, smoothstep( 0.0, 0.16, h ) );
        c = mix( c, uTop, smoothstep( 0.06, 0.63, h ) );
        vec2 p = d.xz / ( h + 0.065 ), wind = vec2( 0.0006, 0.00022 ) * uTime;
        float veil = texture2D( uNoise, p * vec2( 0.043, 0.22 ) + wind * 0.6 ).g;
        c = mix( c, uLit, smoothstep( 0.48, 0.95, veil ) * uWisps * smoothstep( 0.02, 0.28, h ) );
        // Meet the terrain haze at the horizon, including from high above town.
        c += uGlow * smoothstep( 0.0, 0.08, h ) * ( 0.46 * sunward + 1.3 * pow( s, 100.0 ) + 3.0 * pow( s, 1400.0 ) );

        vec2 q = p * 0.105 + wind + vec2( 0.016, 0.032 );
        float body = bank( q ), light = bank( q + uSun.xz * 0.024 );
        float fringe = texture2D( uNoise, q * 19.0 ).a - 0.5;
        float depth = body + 0.085 * fringe - ( 0.70 - 0.45 * uCover );
        float cloud = smoothstep( -0.035, 0.075, depth ) * ( 1.0 - 0.78 * pow( s, 140.0 ) );
        float face = clamp( 0.58 + 4.2 * ( body - light ) - 1.8 * depth, 0.0, 1.0 );
        vec3 vapor = mix( uShade, uLit * 1.35, face );
        // Light through thin edges, strongest when looking into the sun.
        vapor += uGlow * ( 0.18 + 1.6 * sunward ) * ( 1.0 - smoothstep( 0.0, 0.13, depth ) );
        c = mix( c, mix( rim, vapor, 0.48 + 0.52 * smoothstep( 0.0, 0.2, h ) ), cloud * smoothstep( 0.0, 0.06, h ) );
        c += uGlow * 14.0 * smoothstep( 0.99994, 0.99998, s ) * uDisc * ( 1.0 - cloud * 0.96 );
        if ( d.y < 0.0 ) c = mix( rim, uHaze * 0.55, smoothstep( 0.0, 0.4, -d.y ) );
        gl_FragColor = vec4( c, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }));
    this.frustumCulled = false; this.renderOrder = 5; this.uniforms = uniforms;
  }
  /** Environment light for the present sky, with the ground colour bounced from below. */
  environment(renderer, ground) {
    const scene = new THREE.Scene(), dome = new THREE.Mesh(this.geometry, this.material), disc = this.uniforms.uDisc.value;
    const floor = new THREE.Mesh(new THREE.CircleGeometry(90, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: ground })); floor.position.y = -6;
    floor.renderOrder = -1; // Its depth hides almost half the sky before the clouds are drawn.
    scene.add(dome, floor); this.uniforms.uDisc.value = 0;
    // The sun disk is absent and the sky is already soft. Use the roughness
    // levels directly, without two extra passes to blur all six faces.
    const gen = new THREE.PMREMGenerator(renderer);
    try {
      return gen.fromScene(scene, 0, 0.1, 200);
    } finally {
      gen.dispose(); floor.geometry.dispose(); floor.material.dispose(); this.uniforms.uDisc.value = disc;
    }
  }
}
