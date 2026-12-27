import {horizon, opening} from './place.js';

// Rows of the sky picture run evenly in the tangent of the height above the
// horizon, and its columns from north through east.
export const top=1.24, bottom=-0.035;

// The sky is fixed to the land, so both turn as one. The tree is seen through a
// long lens, which would leave room for one or two clouds. They are therefore
// drawn smaller than filmed, and it takes the picture more than one round to
// reach all the way about. Two stretches of it meet at two bearings, where one
// fades into the other. The second keeps the sunset in the west.
export const shrink=2.7;
const north={bearing:23,picture:23}, west={bearing:291,picture:291}, seams=[236,354], fade=7;
const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a))); return t*t*(3-2*t);};
// Which part of the picture stands over a bearing, for the simple renderer. The
// shader below does the same.
export function overhead(bearing) {
    const x=((bearing-180)%360+360)%360+180;
    const share=smooth(seams[0]-fade,seams[0]+fade,x)*(1-smooth(seams[1]-fade,seams[1]+fade,x));
    const column=({bearing,picture},x)=>(((picture+shrink*(x-bearing))/360)%1+1)%1;
    const parts=[];
    if (share<1) parts.push({at:column(north,x>295 ? x-360 : x),share:1,sunset:false});
    if (share>0) parts.push({at:column(west,x),share,sunset:true});
    return parts;
}
const n=v=>v.toFixed(5);

// Light and air shared by the prairie and the tree, so that the wood fades into
// the same sky it stands against. Colors are display values. `night` is 0 for
// the evening and 1 for the same hill after dark.
export const air=`
    uniform vec3 sun;
    uniform float night, cloudy, blur;
    uniform sampler2D clouds;
    // Where a direction meets the sky: turns from north, and the tangent above
    // the horizon at the scale of the clouds.
    vec2 aloft(vec3 way){
        return vec2(fract(atan(way.x,-way.z)*.1591549+${n(opening/360)}),(way.y/max(length(way.xz),.001)+${n(horizon)})*${n(shrink)});
    }
    vec3 column(float turns,float e,float soft){
        return textureLod(clouds,vec2(turns,(${top}-clamp(e,${bottom},${top-0.004}))/${top-bottom}),soft).rgb;
    }
    vec3 cloud(vec2 at,float soft){
        // Above the picture, fold back into it.
        float e=min(at.y,${(2*top).toFixed(2)}-at.y), x=at.x<.5 ? at.x+1. : at.x;
        float share=smoothstep(${n((seams[0]-fade)/360)},${n((seams[0]+fade)/360)},x)*(1.-smoothstep(${n((seams[1]-fade)/360)},${n((seams[1]+fade)/360)},x));
        vec3 color=vec3(0.);
        // Only the west has the burning strip under the clouds.
        if (share<1.) color=column(${n(north.picture/360)}+${n(shrink)}*(x-(x>${n(295/360)} ? 1. : 0.)-${n(north.bearing/360)}),max(e,0.)+.06*exp(-max(e,0.)/.06),soft);
        if (share>0.) color=mix(color,column(${n(west.picture/360)}+${n(shrink)}*(x-${n(west.bearing/360)}),e,soft),share);
        return color;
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
    vec3 skyward(vec2 at,float soft){
        if (night>.5) return dusk(at.y);
        return cloudy>.5 ? cloud(at,soft) : plain(at.y);
    }
    vec3 heaven(vec3 way){ return skyward(aloft(way),blur+1.5); }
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
