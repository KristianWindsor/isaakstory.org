// Blades of grass round whoever walks through the town. There are only some thousands of tufts: they stay where they
// are in the world, but whichever fall behind come up again ahead. The ground's own masks say where grass grows, so
// streets, yards and tracks stay bare, and its colors are the ground's. From the air there is nothing to draw.
import * as THREE from 'three';
import { AROUND, bounced } from './bounce.js';
import { shadows, SUNLIT } from './light.js';
import { air, CLOUDED } from './materials.js';
import { RAIL_FRAME } from './railway.js';
import { readStrip } from './cemetery-plan.js';
import { seeded } from './kit.js';

const STEP = 25, CELLS = 9; // the ground's own mesh in town, and how many of its corners to know round the visitor
// Two rings of tufts: how many, how many blades to each, how wide the patch is that they repeat in, and between which distances they come and go.
const RINGS = [{ count: 5600, small: 1500, per: 6, span: 60, bends: true, size: '1.0 - smoothstep( 13.0, 30.0, d )' }, { count: 11000, small: 2200, per: 5, span: 170, bends: false, size: '( 1.0 - smoothstep( 42.0, 85.0, d ) ) * smoothstep( 11.0, 26.0, d )' }];

export class Grass extends THREE.Group {
  constructor(ground, terrain, { small = false } = {}) {
    super(); this.terrain = terrain; this.at = null; this.visible = false;
    const u = ground.u, level = this.level = new THREE.DataTexture(new Float32Array(CELLS * CELLS), CELLS, CELLS, THREE.RedFormat, THREE.FloatType);
    this.uniforms = { ...air, ...bounced, ...shadows, uMain: u.uMain, uAux: u.uAux, uGrassA: u.uGrassA, uGrassB: u.uGrassB, uStraw: u.uStraw, uGreen: u.uGreen, uFrame: u.uFrame, uLakeBox: u.uLakeBox, uLake: u.uLake, uLakeFull: u.uLakeFull, uZion: u.uZion, uRail: u.uRail, uRailBox: u.uRailBox, uFar: u.uFar, uLevel: { value: level }, uFrom: { value: new THREE.Vector2() } };
    for (const ring of RINGS) this.add(this.ring(ring, small));
  }

  ring({ count, small: few, per, span, bends, size }, small) {
    const g = new THREE.InstancedBufferGeometry(), shape = [], index = [], rnd = seeded('grass' + span), tufts = new Float32Array((small ? few : count) * 4);
    // a blade is a narrow triangle, and one close by has a joint in it so that it can bend
    for (let i = 0; i < per; i++) {
      const n = shape.length / 3; shape.push(-1, 0, i, 1, 0, i); if (bends) shape.push(-1, 0.5, i, 1, 0.5, i); shape.push(0, 1, i);
      index.push(...(bends ? [n, n + 1, n + 2, n + 2, n + 1, n + 3, n + 2, n + 3, n + 4] : [n, n + 1, n + 2]));
    }
    for (let i = 0; i < tufts.length; i++) tufts[i] = rnd();
    g.setAttribute('position', new THREE.Float32BufferAttribute(shape, 3)); g.setIndex(index); g.setAttribute('tuft', new THREE.InstancedBufferAttribute(tufts, 4)); g.instanceCount = tufts.length / 4;
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: this.uniforms, defines: { PER: per + '.0', SPAN: span + '.0' },
      vertexShader: /* glsl */`
      attribute vec4 tuft; uniform sampler2D uMain, uAux, uNoise, uLevel, uLake, uZion, uRail; uniform vec4 uFrame, uLakeBox, uRailBox; uniform vec3 uGrassA, uGrassB, uStraw, uSun, uSunlight; uniform float uGreen, uTime, uCloud, uSnow, uLakeFull; uniform vec2 uFrom, uFar;
      varying vec3 vLight; varying float vAround; ${AROUND} ${CLOUDED} ${SUNLIT} ${RAIL_FRAME}
      float corner( ivec2 i ) { return texelFetch( uLevel, i, 0 ).r; }
      void main() {
        float pick = tuft.w; vec2 at = tuft.xy * SPAN, w = at + SPAN * floor( ( cameraPosition.xz - at ) / SPAN + 0.5 );
        float d = distance( w, cameraPosition.xz ), size = smoothstep( 0.0, 0.2, ${size} - pick * 0.8 );
        gl_Position = vec4( 0.0, 0.0, 2.0, 1.0 ); vLight = vec3( 0.0 ); vAround = 0.0;
        vec2 cell = ( w - uFrom ) / ${STEP}.0; if ( size <= 0.0 || min( cell.x, cell.y ) < 0.0 || max( cell.x, cell.y ) >= ${CELLS - 1}.0 ) return;
        // where grass grows, by the ground's own reckoning: in town as far as its open country, and on the lawn of the cemetery
        vec2 mk = ( w - uFrame.xy ) / uFrame.zw; bool inMask = min( min( mk.x, mk.y ), min( 1.0 - mk.x, 1.0 - mk.y ) ) > 0.0; vec4 mask = inMask ? textureLod( uMain, mk, 0.0 ) : vec4( 0.0 ), aux = inMask ? textureLod( uAux, mk, 0.0 ) : vec4( 0.0 );
        ${readStrip}
        float near = max( 1.0 - smoothstep( 80.0, 120.0, max( max( -1750.0 - w.x, w.x - 1790.0 ), max( -1560.0 - w.y, w.y - 1640.0 ) ) ), smoothstep( 0.3, 0.7, zion.b ) ); if ( near <= 0.0 ) return;
        mask.rg = max( mask.rg, zion.rg ); aux.b = max( aux.b, zion.b ); vec2 rf = ( railFrame( w ) - uRailBox.xy ) / uRailBox.zw;
        if ( uFar.x + uFar.y > 0.0 && min( min( rf.x, rf.y ), min( 1.0 - rf.x, 1.0 - rf.y ) ) > 0.0 ) { vec4 r4 = textureLod( uRail, rf, 0.0 ); vec2 off = abs( r4.rb * 255.0 - 128.0 ) * 0.5, on = smoothstep( 0.85, 1.0, r4.ga ) * uFar * ( 1.0 - smoothstep( 7.0, 10.0, off ) ); mask.b = max( mask.b, max( on.x, on.y ) ); }
        vec4 n1 = textureLod( uNoise, w / 2300.0, 0.0 ), n2 = textureLod( uNoise, w / 310.0, 0.0 ), n3 = textureLod( uNoise, w / 37.0, 0.0 ), n4 = textureLod( uNoise, w / 9.0, 0.0 );
        float bare = max( smoothstep( 0.16, 0.42, mask.r + ( n3.r - 0.5 ) * 0.36 + ( n2.r - 0.5 ) * 0.16 ), smoothstep( 0.2, 0.5, mask.b + ( n3.b - 0.5 ) * 0.34 ) ), yard = smoothstep( 0.12, 0.5, mask.g + ( n3.g - 0.5 ) * 0.3 );
        float grows = near * ( 1.0 - bare ) * mix( 1.0, smoothstep( 0.42, 0.62, n4.r ), yard * 0.85 ) * step( aux.r, 0.5 );
        vec2 lk = ( w - uLakeBox.xy ) / uLakeBox.zw; if ( uLakeFull > 0.0 && min( min( lk.x, lk.y ), min( 1.0 - lk.x, 1.0 - lk.y ) ) > 0.0 ) grows *= 1.0 - smoothstep( 0.1, 0.35, textureLod( uLake, lk, 0.0 ).r );
        grows *= 1.0 - uSnow * smoothstep( 0.3, 0.45, pick ); size *= grows; if ( size < 0.06 ) return;
        ivec2 c = ivec2( cell ); vec2 f = fract( cell ); float y = f.x + f.y < 1.0 ? mix( corner( c ), corner( c + ivec2( 1, 0 ) ), f.x ) + f.y * ( corner( c + ivec2( 0, 1 ) ) - corner( c ) ) : corner( c + 1 ) + ( 1.0 - f.x ) * ( corner( c + ivec2( 0, 1 ) ) - corner( c + 1 ) ) + ( 1.0 - f.y ) * ( corner( c + ivec2( 1, 0 ) ) - corner( c + 1 ) );
        // one blade
        float i = position.z, t = position.y, a = fract( tuft.z * 7.31 + i * 0.618 ) * 6.2831853, r = fract( tuft.z * 91.7 + i * 0.377 ), wild = smoothstep( 0.4, 0.75, n3.a ) * ( 1.0 - yard );
        float tall = ( 0.26 + 0.36 * r + 0.62 * wild * r ) * size * mix( 1.0, 0.5, aux.b ), wide = max( 0.0115 * ( 1.0 + r ), d * 0.00058 ) * ( 1.0 - t * 0.55 );
        vec2 way = vec2( cos( a ), sin( a ) ); float gust = textureLod( uNoise, w / 95.0 - vec2( uTime * 0.045, uTime * 0.018 ), 0.0 ).b, blow = ( gust - 0.32 ) * 0.75 + 0.10 * sin( uTime * 3.1 + r * 40.0 + w.x );
        vec2 lean = way * ( 0.18 + 0.5 * r ) + vec2( 0.92, -0.38 ) * blow; vec3 p = vec3( w.x, y - 0.03, w.y ); p.xz += way.yx * vec2( 1.0, -1.0 ) * 0.055 * ( i - 0.5 * PER ) + lean * tall * t * t + vec2( - way.y, way.x ) * wide * position.x; p.y += tall * t * ( 1.0 - 0.28 * t * dot( lean, lean ) );
        // straw and green, darker toward the root
        float dry = clamp( 0.5 + ( n1.r - 0.5 ) * 0.9 + ( n2.g - 0.5 ) * 0.8 + ( n3.a - 0.5 ) * 0.35, 0.0, 1.0 ); vec3 tone = mix( uGrassA, uGrassB, dry ) * ( 0.72 + 0.66 * r ); tone = mix( tone, uStraw * ( 0.8 + 0.4 * r ), step( 0.86 - 0.36 * ( 1.0 - uGreen ), fract( r * 13.7 ) ) * 0.65 );
        // farther off, the light and dark between the blades run together
        vec3 root = vec3( w.x, y + 0.4, w.y ); float calm = smoothstep( 12.0, 60.0, d ), open, sun = sunlit( root + vec3( 0.0, 0.3, 0.0 ) ) * clouded( w ); vec3 around = glow( plot( root, 1.0 ), vec3( 0.0, 1.0, 0.0 ), open ) * mix( mix( 0.42, 0.85, calm ), 1.0, t ), direct = uSunlight * 0.31831 * mix( mix( uSun.y * 0.42, 0.30 + 0.5 * uSun.y, t ), uSun.y, calm ) * sun;
        // light from behind makes a blade glow
        direct *= 1.0 + 0.9 * t * pow( max( dot( normalize( p - cameraPosition ), uSun ), 0.0 ), 3.0 );
        vLight = tone * ( around + direct ); vAround = dot( around, vec3( 0.34 ) ) / dot( around + direct, vec3( 0.34 ) );
        gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
      }`,
      fragmentShader: /* glsl */`varying vec3 vLight; varying float vAround; void main() { gl_FragColor = vec4( vLight, 1.0 );\n#include <tonemapping_fragment>\ngl_FragColor.a = 1.0 - 0.6 * vAround; }`,
    }));
    mesh.frustumCulled = false; mesh.renderOrder = 2; return mesh;
  }

  /** Follow whoever is near the ground. */
  update(eye, high) {
    this.visible = high < 34; if (!this.visible) return;
    const x = Math.floor((eye.x + 1900) / STEP) - (CELLS >> 1), z = Math.floor((eye.z + 1700) / STEP) - (CELLS >> 1), key = x + '/' + z; if (key === this.at) return;
    this.at = key; const x0 = -1900 + x * STEP, z0 = -1700 + z * STEP, d = this.level.image.data;
    for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) d[j * CELLS + i] = this.terrain.height(x0 + i * STEP, z0 + j * STEP);
    this.level.needsUpdate = true; this.uniforms.uFrom.value.set(x0, z0);
  }
}
