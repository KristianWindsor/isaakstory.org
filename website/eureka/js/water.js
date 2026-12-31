// The lake: waves that the wind roughens in patches, the sky on them, the ground showing through where it's shallow,
// and the net of light that waves throw on it. The finishing pass adds the far shore and the town (darkroom.js).
import { SKYWARD } from './reflections.js';

export const WATER = /* glsl */`
${SKYWARD}
// p: a place on the water, slope_: how fast p.xz changes from pixel to pixel (see LOOK in materials.js), bed: the lit ground under it, shore: 1 at the edge and 0 where it's deep, sunny: the part of the bed's light that comes straight from the sun
vec3 water( vec3 p, vec4 slope_, vec3 bed, float shore, vec3 sunny, float far, float shine ) {
  vec2 t = vec2( uTime ), gust = look( uNoise, p.xz / 420.0 + t * vec2( 0.0021, 0.0009 ), slope_ / 420.0 ).rg;
  float rough = mix( 0.35, 1.0, smoothstep( 0.35, 0.65, gust.r ) ) * ( 1.0 - 0.6 * shore ), fine = 1.0 - smoothstep( 60.0, 420.0, far );
  vec2 slope = ( look( uNoise, p.xz / 31.0 + t * vec2( 0.021, 0.008 ), slope_ / 31.0 ).rg - 0.5 ) * 0.15 + ( look( uNoise, p.xz / 9.7 - t * vec2( 0.034, -0.026 ), slope_ / 9.7 ).ba - 0.5 ) * 0.16;
  if ( fine > 0.0 ) slope += ( look( uNoise, p.xz / 2.9 + t * vec2( 0.071, 0.052 ), slope_ / 2.9 ).gb - 0.5 ) * 0.15 * fine;
  vec3 v = ( p - cameraPosition ) / far, n = normalize( vec3( slope.x * rough, 1.0, slope.y * rough ) ); float up = max( - dot( v, n ), 0.0 );
  vec3 r = reflect( v, n ); r.y = abs( r.y ) + 0.012 + 0.05 * rough * ( 1.0 - fine ); r = normalize( r );
  float deep = ( 1.0 - shore ) * 7.0, long_ = deep / max( 0.35, sqrt( 1.0 - ( 1.0 - v.y * v.y ) * 0.565 ) );
  if ( far < 300.0 && shore > 0.02 ) { // light gathered by the waves
    float a = look( uNoise, p.xz / 7.3 + t * vec2( 0.031, 0.012 ), slope_ / 7.3 ).r, b = look( uNoise, p.xz / 5.1 - t * vec2( 0.022, 0.027 ), slope_ / 5.1 ).g, c = look( uNoise, p.xz / 3.3 + t * vec2( -0.018, 0.035 ), slope_ / 3.3 ).b;
    float net = pow( clamp( 1.0 - abs( a - b ) * 6.5, 0.0, 1.0 ), 3.0 ) + 0.7 * pow( clamp( 1.0 - abs( b - c ) * 7.5, 0.0, 1.0 ), 3.0 );
    bed += sunny * ( net * 1.9 - 0.42 ) * smoothstep( 0.02, 0.4, shore ) * ( 1.0 - smoothstep( 120.0, 300.0, far ) );
  }
  vec3 body = bed * exp( - long_ * vec3( 0.62, 0.36, 0.42 ) ) + vec3( 0.026, 0.034, 0.024 ) * ( uSunlight * uSun.y * shine * 0.32 + skyward( vec3( 0.0, 1.0, 0.0 ), 3.0 ) ) * ( 1.0 - exp( - long_ * 0.5 ) );
  float mirror = 0.02 + 0.98 * pow( 1.0 - up, 5.0 );
  vec3 glint = uSunlight * shine * ( 46.0 * pow( max( dot( r, uSun ), 0.0 ), 900.0 ) + 0.5 * pow( max( dot( r, uSun ), 0.0 ), 60.0 ) * rough );
  return mix( body, skyward( r, 0.6 + ( 1.0 - fine ) * 1.4 ), mirror ) + glint * mirror;
}`;
