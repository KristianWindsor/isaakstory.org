import {distance, eyeHeight} from './layout.js';
import {relief} from './land.js';

// The hill south of Eureka where the tree stands, at its true size and shape and
// without anything people have added. Plain numbers, shared by both renderers
// and the tests. docs/family-tree.md tells where they come from. 45 units make
// a meter.
export const meter=45;
const radians=Math.PI/180;

// Compass bearing at the center of the opening view.
export const opening=23;
// Center of the disk in the western sky, in degrees above the distant horizon.
export const sun={bearing:285.5,height:0.83};

export function toward(bearing,r) {
    const a=(bearing-opening)*radians;
    return {x:Math.sin(a)*r,z:-Math.cos(a)*r};
}
export function bearingOf(x,z) {
    return ((Math.atan2(x,-z)/radians+opening)%360+360)%360;
}
export function sunlight() {
    const {x,z}=toward(sun.bearing,Math.cos(sun.height*radians));
    return {x,y:Math.sin(sun.height*radians),z};
}

const bytes=text=>Uint8Array.from(atob(text),c=>c.charCodeAt(0));

// Heights around the tree on rings of 360 points, 3 meters apart near the
// roots and wider farther out, to 15 kilometers. Each ring is stored as its
// difference from the one inside it.
export const around=360;
const inner=49, growth=Math.log(1.06);
export const radii=(()=>{
    const r=Array.from({length:inner+1},(_,i)=>3*i);
    while (r.at(-1)*1.06<15000) r.push(r.at(-1)*1.06);
    return r.concat(15000);
})();
const heights=(()=>{
    const steps=new Int8Array(bytes(relief).buffer), out=new Float32Array(steps.length);
    for (let i=0;i<steps.length;i++) {
        out[i]=(i<around ? 0 : out[i-around])+steps[i]*(radii[Math.floor(i/around)]<1000 ? 0.1 : 0.4);
    }
    return out;
})();
// Meters above or below the foot of the tree.
export function survey(bearing,r) {
    const last=radii.length-2;
    let i=r<147 ? Math.floor(r/3) : Math.min(last,inner+Math.floor(Math.log(r/147)/growth));
    if (i<last && radii[i+1]<=r) i++;
    const t=Math.min(1,(r-radii[i])/(radii[i+1]-radii[i]));
    const at=bearing/360*around, j=Math.floor(at)%around, k=(j+1)%around, u=at-Math.floor(at);
    const on=i=>heights[i*around+j]*(1-u)+heights[i*around+k]*u;
    return on(i)*(1-t)+on(i+1)*t;
}

// The camera looks level from half way up the tree, which on true ground would
// lay the horizon across the middle of the crown. Let the hill fall away a
// little more on every side instead. The horizon then sits below the first
// fork from any direction, and the names have the sky to themselves. What
// hides what stays the same, because the slope is even.
const fall=0.062, crest=1500, earth=6.37e6*meter;
const drop=r=>fall*(Math.hypot(r,crest)-crest)+r*r/(2*earth);
// The ground without that slope, with a low mound where the roots go in.
export function swell(x,z) {
    const r=Math.hypot(x,z);
    return 16*Math.exp(-((r/190)**2))-14+meter*survey(bearingOf(x,z),r/meter);
}
export const height=(x,z)=>swell(x,z)-drop(Math.hypot(x,z));
// Tangent of the angle from the eye down to a level horizon.
export const horizon=(()=>{
    let best=Infinity;
    for (let r=8000;r<15000*meter;r*=1.05) best=Math.min(best,(eyeHeight+14+drop(r))/(distance+r));
    return best;
})();

// The lakes go around the hill in a picture. Its rows run from the first of
// these distances to the second, in meters, evenly in their logarithm.
export const shores=[60,15000];
