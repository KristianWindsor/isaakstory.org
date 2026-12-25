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
      float puff( vec2 p ) { return texture2D( uNoise, p ).r * 0.56 + texture2D( uNoise, p * 2.7 + 0.31 ).g * 0.28 + texture2D( uNoise, p * 7.3 + 0.17 ).b * 0.16; }
      void main() {
        vec3 d = normalize( vDir ); float h = max( d.y, 0.0 ), s = max( dot( d, uSun ), 0.0 );
        vec3 rim = mix( uHaze, uHazeSun, pow( s, 7.0 ) );
        vec3 c = mix( rim, uMid, smoothstep( 0.0, 0.2, h ) ); c = mix( c, uTop, smoothstep( 0.1, 0.75, h ) );
        c += uGlow * ( pow( s, 24.0 ) * 0.35 + pow( s, 260.0 ) * 0.9 );
        vec2 p = d.xz / ( h + 0.11 ); vec2 wind = vec2( uTime * 0.0006, uTime * 0.00022 );
        float wisp = texture2D( uNoise, p * vec2( 0.05, 0.16 ) + wind * 0.6 ).g * 0.6 + texture2D( uNoise, p * vec2( 0.13, 0.5 ) + wind ).a * 0.4;
        c = mix( c, mix( uLit, vec3( 1.0 ), 0.2 ), smoothstep( 0.52, 0.95, wisp ) * uWisps * smoothstep( 0.03, 0.3, h ) );
        vec2 q = p * 0.085 + wind; float a = puff( q ), edge = 1.0 - uCover, m = smoothstep( edge, edge + 0.16, a );
        float toward = puff( q + uSun.xz * 0.012 ), lift = clamp( 0.62 + ( a - toward ) * 4.2 - ( a - edge ) * 0.9, 0.0, 1.0 );
        vec3 cloud = mix( uShade, uLit, lift ) + uGlow * pow( s, 10.0 ) * 0.25 * ( 1.0 - m );
        c = mix( c, mix( rim, cloud, smoothstep( 0.02, 0.24, h ) ), m * smoothstep( 0.015, 0.13, h ) );
        c += uGlow * 14.0 * smoothstep( 0.99988, 0.99995, s ) * uDisc * ( 1.0 - m * 0.95 );
        if ( d.y < 0.0 ) c = mix( rim, uHaze * 0.55, smoothstep( 0.0, - 0.4, d.y ) );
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
    scene.add(dome, floor); this.uniforms.uDisc.value = 0;
    const gen = new THREE.PMREMGenerator(renderer), map = gen.fromScene(scene, 0.02, 0.1, 200); gen.dispose(); floor.geometry.dispose(); floor.material.dispose(); this.uniforms.uDisc.value = disc; return map;
  }
}
