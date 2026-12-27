import {turn} from './layout.js';
import {horizon, opening, sun} from './place.js';

// One panorama. Columns run from north through east, rows from blue overhead
// down to the horizon, evenly in the tangent of the elevation.
export const top=0.4, bottom=0;
const n=v=>v.toFixed(5);

// The same for a column of the view, `x` pixels across: where it meets the sky
// in turns from north, the pixel row of the horizon there and how many pixels
// one unit of tangent takes up.
export function overhead(lens,x) {
    const k=lens.reach*lens.scale, s=(x-lens.ox)/k, tall=Math.hypot(1,s)*k;
    return {at:((opening/360+(Math.atan(s)-lens.yaw)/turn)%1+1)%1, level:lens.oy+horizon*tall, tall, wide:1/(k*(1+s*s))/turn};
}

// Light and air shared by the prairie and the tree, so that the wood fades into
// the same sky it stands against. Colors are display values. `night` is 0 for
// the evening and 1 for the same hill after dark.
export const air=`
    uniform vec3 sun;
    uniform float night, cloudy, blur, drift;
    uniform sampler2D clouds;
    // Where a direction meets the sky: turns from north, and the tangent above
    // the horizon. It depends on the land alone, so both turn as one.
    vec2 aloft(vec3 way){
        return vec2(fract(atan(way.x,-way.z)*.1591549+${n(opening/360)}),way.y/max(length(way.xz),.001)+${n(horizon)});
    }
    vec3 cloud(vec2 at,float soft){
        // High clouds drift east. Keep the sun and the horizon still.
        float u=at.x-drift*smoothstep(.025,.22,at.y)*cos(at.x*6.2831853);
        return textureLod(clouds,vec2(u,(${n(top)}-at.y)/${n(top-bottom)}),soft).rgb;
    }
    // Without the picture: gold at the horizon, blue above it.
    vec3 plain(float e){
        vec3 day=mix(vec3(1.,.68,.40),vec3(.84,.74,.72),smoothstep(.0,.08,e));
        return mix(day,vec3(.31,.45,.68),smoothstep(.05,.24,e));
    }
    vec3 dusk(float e){
        vec3 dark=mix(vec3(.085,.165,.225),vec3(.030,.066,.112),smoothstep(-.004,.09,e));
        return mix(dark,vec3(.016,.034,.062),smoothstep(.075,.33,e));
    }
    // Scatter sunlight through the humid air above the western horizon.
    vec3 radiance(vec2 at){
        vec2 offset=vec2((at.x-${n(sun.bearing/360)})*6.2831853,at.y-${n(Math.tan(sun.height*turn/360))});
        float d=dot(offset,offset);
        return vec3(.20,.16,.05)*exp(-190.*d)+vec3(.13,.20,.09)*exp(-2500.*d);
    }
    vec3 skyward(vec2 at,float soft){
        if (night>.5) return dusk(at.y);
        return cloudy>.5 ? cloud(at,soft) : plain(at.y);
    }
    vec3 heaven(vec3 way){ return skyward(aloft(way),blur+1.5); }
    // Distance washes everything toward the sky just above the horizon there.
    vec3 misted(vec3 color,vec3 from,vec3 to){
        float thick=1.-exp(-max(0.,distance(from,to)-3500.)/mix(52000.,240000.,night));
        vec2 at=aloft(to-from);
        vec3 sky=skyward(vec2(at.x,.023),4.);
        vec3 haze=mix(vec3(.405,.49,.60),sky,.34)+radiance(at);
        return mix(color,mix(haze,sky,night),thick);
    }`;

// The sun's view of the hill is drawn once and kept, since the tree doesn't
// move. Five taps soften the edge.
export const shade=`
    precision highp sampler2DShadow;
    uniform sampler2DShadow shadows;
    uniform mat4 fromSun;
    uniform float soft;
    float sunlit(vec3 world,float bias){
        vec4 p=fromSun*vec4(world,1.);
        if (p.x<.002 || p.x>.998 || p.y<.002 || p.y>.998) return 1.;
        float z=p.z-bias;
        vec2 s=soft*vec2(1.,1.9);
        return .28*texture(shadows,vec3(p.xy,z))
            +.18*(texture(shadows,vec3(p.xy+s*vec2(.9,.4),z))+texture(shadows,vec3(p.xy+s*vec2(-.4,.9),z))
            +texture(shadows,vec3(p.xy+s*vec2(-.9,-.4),z))+texture(shadows,vec3(p.xy+s*vec2(.4,-.9),z)));
    }`;
