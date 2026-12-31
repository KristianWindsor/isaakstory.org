// What shines in town. Polished things show the sky that hangs over them. A window also shows the houses across the
// street: its ray runs over the relief of the town that bounce.js has drawn from above, until it meets a wall or a roof.

/** Where a direction lies on the pictures of the sky: all round from left to right, and up from the horizon. */
export const ROUND = /* glsl */`
vec2 onSky( vec3 d ) { return vec2( atan( d.z, d.x ) * 0.15915494, pow( max( asin( clamp( d.y, 0.0, 1.0 ) ) * 0.63661977, 0.0 ), 0.6666667 ) ); }
vec3 inSky( vec2 uv ) { float a = uv.x * 6.2831853, h = pow( max( uv.y, 0.0 ), 1.5 ) * 1.5707963; return vec3( cos( a ) * cos( h ), sin( h ), sin( a ) * cos( h ) ); }`;

/** What the sky looks like in a direction, more or less blurred. */
export const SKYWARD = /* glsl */`
uniform sampler2D uSkyAll; uniform vec3 uSunlight; uniform vec2 uDrift; ${ROUND}
vec3 skyward( vec3 d, float blur ) { d.xz += uDrift * d.y; return textureLod( uSkyAll, onSky( normalize( d ) ), blur ).rgb; }`;

export const MIRROR = /* glsl */`
uniform sampler2D uRoofs; ${SKYWARD}
// Tin and paint are too rough for a picture. They take the color of the sky over there.
vec3 sheen( vec3 p, vec3 n, vec3 lamp, float open, float rough ) {
  vec3 r = reflect( normalize( p - cameraPosition ), n ); return mix( lamp, skyward( r, 1.0 + 4.0 * rough ), smoothstep( -0.05, 0.25, r.y ) * smoothstep( 0.2, 0.7, open ) );
}
// above: the height over the ground. sash: 1 in the upper half of a window and 0 in the lower.
vec3 windowpane( vec3 p, vec3 n, float above, float sash ) {
  vec3 v = p - cameraPosition; float far = length( v ); v /= far;
  // old glass was drawn by hand and is never quite flat, and no two sashes hang alike
  vec2 hung = textureLod( uNoise, vec2( p.x + p.z, sash * 3.7 ) * 0.017, 0.0 ).rg - 0.5, wavy = textureLod( uNoise, vec2( p.x + p.z * 1.3, p.y * 0.6 ) * 0.09, log2( max( far * 0.03, 1.0 ) ) ).ba - 0.5;
  vec3 side = vec3( - n.z, 0.0, n.x ), m = normalize( n + side * ( hung.x * 0.05 + wavy.x * 0.010 ) + vec3( 0.0, hung.y * 0.04 + wavy.y * 0.008, 0.0 ) ), r = reflect( v, m );
  vec3 c = skyward( vec3( r.x, abs( r.y ) + 0.01, r.z ), 0.6 ), wall = normalize( vec3( - r.x, 0.0001, - r.z ) ); float open;
  if ( far < 420.0 ) {
    float s = 7.0, was = 0.0, found = 0.0; vec4 roof = vec4( 0.0 );
    int steps = far > 0.0 ? 15 : 0; // no fixed number, see wash.js
    for ( int i = 0; i < steps; i ++ ) {
      vec3 q = p + r * s; if ( q.y - p.y + above < 0.0 ) break; // the ray has come down to the street
      roof = textureLod( uRoofs, ( q.xz - uPlot.xy ) * uPlot.zw, log2( max( 1.0, s * 0.01 ) ) );
      if ( roof.a > q.y + 0.6 ) { found = 1.0; break; }
      was = s; s *= 1.29;
    }
    if ( found > 0.0 ) { for ( int i = 0; i < 4; i ++ ) { float mid = ( was + s ) * 0.5; vec3 q = p + r * mid; vec4 t = textureLod( uRoofs, ( q.xz - uPlot.xy ) * uPlot.zw, 0.0 ); if ( t.a > q.y + 0.6 ) { s = mid; roof = t; } else was = mid; } }
    else if ( r.y < 0.0 ) s = min( s, above / - r.y );
    if ( found > 0.0 || r.y < 0.0 ) {
      vec3 q = p + r * s; if ( q.y - p.y + above < 1.6 ) found = 0.0; vec3 to = found > 0.0 ? wall : vec3( 0.0, 1.0, 0.0 ); if ( found < 1.0 ) roof = textureLod( uRoofs, ( q.xz - uPlot.xy ) * uPlot.zw, 1.0 );
      // only the roof's color is known from above, so take the wall for something between that and weathered paint
      vec3 paint = found > 0.0 ? mix( roof.rgb, vec3( 0.42, 0.40, 0.36 ), 0.6 ) : roof.rgb, light = glow( plot( q + wall * 6.0, max( q.y - p.y + above, 1.0 ) ), to, open ) + uSunlight * 0.31831 * max( dot( to, uSun ), 0.0 ) * ( found > 0.0 ? 0.9 : smoothstep( 0.2, 0.8, open ) );
      c = mix( paint * light, c, smoothstep( 300.0, 420.0, far ) );
    }
  } else if ( r.y < 0.0 ) c = mix( c, glow( plot( p + n * 12.0, 1.0 ), vec3( 0.0, 1.0, 0.0 ), open ) * 0.4, 0.7 );
  return c * 1.9; // a pane has two faces, and each of them reflects
}`;
