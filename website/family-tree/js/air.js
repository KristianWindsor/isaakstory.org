import {horizon} from './place.js';

// Rows of the sky picture run evenly in the tangent of the height above the
// horizon, and its columns from north through east.
export const top=1.24, bottom=-0.035;

// Light and air shared by the prairie and the tree, so that the wood fades into
// the same sky it stands against. Colors are display values. `night` is 0 for
// the evening and 1 for the same hill after dark.
//
// The tree is seen through a long lens, which would leave room for one or two
// clouds. The sky gets a wider one of its own, set in `wide`: how much wider it
// is, the bearing at its center in turns, and how far to blur the picture. Both
// share a horizon, so nothing gives the difference away.
export const air=`
    uniform vec3 sun, wide;
    uniform float night, cloudy;
    uniform sampler2D clouds;
    // Where a direction meets the picture: turns from north, tangent above the horizon.
    vec2 aloft(vec3 way){
        vec3 c=mat3(viewMatrix)*way;
        vec2 s=(c.xy/max(-c.z,.02)+vec2(0.,${horizon.toFixed(5)}))*wide.x;
        return vec2(wide.y+atan(s.x)*.1591549,s.y/sqrt(1.+s.x*s.x));
    }
    vec3 cloud(vec2 at,float blur){
        // Above the picture, fold back into it.
        at.y=min(at.y,${(2*top).toFixed(2)}-at.y);
        return textureLod(clouds,vec2(at.x,(${top}-clamp(at.y,${bottom},${top-0.004}))/${top-bottom}),blur).rgb;
    }
    // Without the picture: gold at the horizon, slate above it.
    vec3 plain(float e){
        vec3 day=mix(vec3(.90,.82,.62),vec3(.70,.70,.67),smoothstep(.0,.30,e));
        return mix(day,vec3(.47,.55,.66),smoothstep(.25,.9,e));
    }
    vec3 dusk(float e){
        vec3 dark=mix(vec3(.085,.165,.225),vec3(.030,.066,.112),smoothstep(-.01,.24,e));
        return mix(dark,vec3(.016,.034,.062),smoothstep(.2,.9,e));
    }
    vec3 skyward(vec2 at,float blur){
        if (night>.5) return dusk(at.y);
        return cloudy>.5 ? cloud(at,blur) : plain(at.y);
    }
    vec3 heaven(vec3 way){ return skyward(aloft(way),wide.z+1.5); }
    // Distance washes everything toward the sky just above the horizon there.
    vec3 misted(vec3 color,vec3 from,vec3 to){
        float thick=1.-exp(-max(0.,distance(from,to)-9000.)/300000.);
        vec2 at=aloft(to-from);
        return mix(color,skyward(vec2(at.x,.035),5.)*mix(vec3(.93,.95,.97),vec3(1.),night),thick);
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
