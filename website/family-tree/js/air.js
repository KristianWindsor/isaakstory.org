import {horizon} from './place.js';

// Light and air shared by the prairie and the tree, so that the wood fades into
// the same sky it stands against. Colors are display values. `night` is 0 for a
// September afternoon and 1 for the same hill after dark.
export const air=`
    uniform vec3 sun;
    uniform float night;
    float above(vec3 way){ return way.y/max(.05,length(way.xz))+${horizon.toFixed(5)}; }
    vec3 heaven(vec3 way){
        float e=above(way);
        float west=max(0.,dot(normalize(way.xz),normalize(sun.xz)));
        vec3 day=mix(vec3(.965,.899,.772),vec3(.895,.905,.862),smoothstep(-.01,.10,e));
        day=mix(day,vec3(.735,.835,.875),smoothstep(.05,.40,e));
        day=mix(day,vec3(.52,.68,.79),smoothstep(.35,1.6,e));
        day+=pow(west,5.)*vec3(.10,.035,-.075)*(1.-smoothstep(.0,.7,e));
        vec3 dark=mix(vec3(.085,.165,.225),vec3(.030,.066,.112),smoothstep(-.01,.24,e));
        dark=mix(dark,vec3(.016,.034,.062),smoothstep(.2,.9,e));
        dark+=pow(west,3.)*vec3(.22,.115,.05)*exp(-max(e,0.)*13.);
        return mix(day,dark,night);
    }
    // Distance washes everything toward the color of the sky just above the horizon.
    vec3 misted(vec3 color,vec3 from,vec3 to){
        vec3 way=to-from;
        float d=length(way);
        float thick=1.-exp(-pow(max(0.,d-5200.)/27000.,1.15));
        return mix(color,heaven(normalize(vec3(way.x,-${(horizon*0.85).toFixed(5)}*length(way.xz),way.z))),thick*mix(.80,.88,night));
    }`;

// The sun's view of the hill is drawn once and kept, since neither the tree nor
// the stones move. Five taps soften the edge.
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
