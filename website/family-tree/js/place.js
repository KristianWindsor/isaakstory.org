import {clamp, distance, eyeHeight, sequence, turn} from './layout.js';

// The cemetery south of Eureka where the tree stands. Plain numbers, shared by both
// renderers and the tests. docs/family-tree.md separates what is documented here
// from what is imagined. About 45 units make a meter beside the tree. Farther
// out the land is drawn in, so the town and the lakes fit the view.
const radians=Math.PI/180;

// Compass bearing at the center of the opening view.
export const opening=23;
// Half past five on a mid-September afternoon at 45.8° north.
export const sun={bearing:250,height:22};

export function toward(bearing,r) {
    const a=(bearing-opening)*radians;
    return {x:Math.sin(a)*r,z:-Math.cos(a)*r};
}
function bearingOf(x,z) {
    return ((Math.atan2(x,-z)/radians+opening)%360+360)%360;
}
export function sunlight() {
    const {x,z}=toward(sun.bearing,Math.cos(sun.height*radians));
    return {x,y:Math.sin(sun.height*radians),z};
}

// Meters above or below the cemetery, every 10° from north, on ten rings.
// Averaged from the USGS 3D Elevation Program (public domain).
const rings=[
    [3600,100,'-2 -2 -1 0 1 1 2 2 2 2 1 1 1 2 2 2 2 2 1 1 1 1 0 0 -1 -1 -1 -1 -1 -1 -2 -2 -3 -3 -3 -2'],
    [6500,250,'2 2 1 1 1 1 1 0 1 1 2 1 -1 -2 -1 -2 -2 0 0 0 1 0 -1 -1 -3 -4 -4 -3 -2 -2 -3 -2 -2 -2 0 1'],
    [10000,500,'6 1 0 1 3 3 2 1 0 1 -1 0 -2 -2 -2 -4 -5 -4 -2 -1 -3 -5 -6 -6 -5 -5 -3 0 2 2 4 4 3 2 4 7'],
    [14000,800,'3 2 4 4 4 4 3 6 7 4 2 1 0 0 0 0 -3 -4 -4 -5 -3 -1 -4 -6 -4 -6 -5 -3 -3 0 1 0 -1 1 3 10'],
    [19000,1200,'6 8 7 5 7 8 11 10 8 8 11 9 8 4 3 2 -2 0 0 1 3 1 -3 -3 -9 -11 -11 -10 -9 -8 -9 -7 -2 0 -1 1'],
    [25000,1800,'5 8 8 11 13 12 11 16 17 18 15 15 11 8 5 6 3 0 1 1 -3 -9 -11 -11 -11 -10 -7 -4 0 -7 -11 -10 -5 -4 -1 -3'],
    [31000,2600,'9 5 11 20 25 25 23 21 21 18 21 15 10 8 8 8 12 10 6 -2 -7 -9 -11 -11 -10 -8 -3 -1 -4 -5 -11 -4 -2 -4 0 5'],
    [37000,3700,'-2 0 5 10 15 20 23 20 15 14 8 7 7 9 11 2 -6 -9 -9 -10 -8 -7 -5 -8 -11 -11 -11 -10 -6 1 -6 4 11 5 -4 -3'],
    [43000,4900,'-4 3 3 3 9 19 22 12 12 12 9 12 16 6 -5 -7 -6 -7 -8 -8 -11 -10 -9 -7 -14 -14 -12 -13 -12 -4 6 4 13 13 18 14'],
    [50000,6100,'-4 1 10 6 15 21 19 21 16 11 15 23 8 3 -4 -2 -5 -6 2 -6 -6 -6 -10 -11 -13 -11 -6 -6 -3 -9 2 5 12 10 12 0']
].map(([r,meters,row])=>({r,meters,rise:row.split(' ').map(Number)}));

// Where something this many meters away lands in the drawn-in landscape.
export function reach(meters) {
    let i=1;
    while (i<rings.length-1 && rings[i].meters<meters) i++;
    const a=rings[i-1], b=rings[i];
    return a.r+(b.r-a.r)*(meters-a.meters)/(b.meters-a.meters);
}

const smooth=t=>t*t*(3-2*t);
// The survey's swells, eased in beyond the edge of the cemetery.
function relief(x,z) {
    const r=Math.hypot(x,z);
    if (r<2600) return 0;
    const at=bearingOf(x,z)/10, k=Math.floor(at)%36, t=smooth(at-Math.floor(at));
    let i=1;
    while (i<rings.length-1 && rings[i].r<r) i++;
    const u=smooth(clamp((r-rings[i-1].r)/(rings[i].r-rings[i-1].r),0,1));
    const on=ring=>ring.rise[k]*(1-t)+ring.rise[(k+1)%36]*t;
    return 15*smooth(clamp((r-2600)/4200,0,1))*(on(rings[i-1])*(1-u)+on(rings[i])*u);
}

// The camera looks level from half way up the tree, which on true ground would
// lay the horizon across the middle of the crown. Let the hill keep falling
// gently on every side instead. The horizon then sits below the first fork from
// any direction, and the names have the sky to themselves.
const fall=0.062, crest=1500, curve=9e6;
const drop=r=>fall*(Math.hypot(r,crest)-crest)+r*r/(2*curve);
// The ground without that slope: a low mound where the roots go in, slight
// unevenness among the graves and the survey's swells beyond them.
export function swell(x,z,far=1) {
    const r=Math.hypot(x,z);
    const near=smooth(clamp((r-260)/700,0,1));
    const roll=near*(7*Math.sin(x*0.0041+z*0.0023+1)+5*Math.sin(z*0.0067-x*0.0032));
    return 16*Math.exp(-((r/190)**2))-14+roll+far*relief(x,z);
}
export const height=(x,z)=>swell(x,z)-drop(Math.hypot(x,z));
// Tangent of the angle from the eye down to a level horizon.
export const horizon=(()=>{
    let best=Infinity;
    for (let r=8000;r<60000;r+=500) {
        best=Math.min(best,(eyeHeight+14+drop(r))/(distance+r));
    }
    return best;
})();

// Markers stand on 16½-foot plots, the size laid out in 1894. The kinds follow
// photographs of the cemetery. Who lies where is not shown: every position,
// shape and color is invented and no stone carries a name.
const plot=16.5*0.3048*45;
export function stones() {
    const random=sequence(1894), markers=[];
    const kinds=['granite','granite','granite','wide','wide','wide','marble','obelisk','slant','slant','block','block'];
    const angle=toward(245,1), n=Math.ceil(3300/plot);
    const add=(kind,x,z,size)=>{
        const r=Math.hypot(x,z);
        if (r<430 || r>3250) return;
        const old=kind==='marble' || kind==='obelisk' || kind==='cross';
        markers.push({kind,x,z,y:height(x,z),size:size*(0.9+0.24*random()),
            turn:Math.atan2(angle.x,angle.z)+(random()-0.5)*(old ? 0.14 : 0.05),
            lean:old ? (random()-0.5)*0.09 : (random()-0.5)*0.02,shade:random(),hue:random()});
    };
    for (let i=-n;i<=n;i++) {
        for (let j=-n;j<=n;j++) {
            // Paths between every fourth row, and thinner ground to the south.
            const a=(i+Math.floor(i/4)*0.45)*plot, b=j*plot;
            const across=(random()-0.5)*50, along=(random()-0.5)*14;
            const x=angle.x*(a+along)-angle.z*(b+across), z=angle.z*(a+along)+angle.x*(b+across);
            const taken=random()<0.60+0.16*Math.sin(x*0.0011+1.2)*Math.cos(z*0.0013);
            const pick=kinds[Math.floor(random()*kinds.length)], smaller=random();
            if (!taken) continue;
            add(random()<0.012 ? 'cross' : pick,x,z,1);
            // Children and parents often have a smaller stone beside the family's.
            if (smaller<0.36) {
                const step=62+random()*22, side=smaller<0.18 ? 1 : -1;
                add(smaller<0.24 ? 'flat' : 'block',x-angle.z*step*side,z+angle.x*step*side,0.8);
            }
        }
    }
    return markers;
}

// The windbreak along the west side, as in the aerial photographs.
export function spruces() {
    const random=sequence(47), trees=[];
    const west=toward(270,1), north=toward(0,1);
    for (let i=-13;i<=13;i++) {
        if ([-6,1,2,8].includes(i)) continue;
        const out=5900+random()*170, along=i*395+random()*90;
        const x=west.x*out+north.x*along, z=west.z*out+north.z*along;
        trees.push({x,z,y:height(x,z)-8,size:235+random()*120,turn:random()*turn,shade:random()});
    }
    return trees;
}

// Tenth Street runs from the town past the gate. A lane loops through the graves.
export const road=[[176,14000],[160,8200],[128,5700],[96,5050],[62,5900],[42,8800],[30,12800],[22,17000],[18,21500]]
    .map(([bearing,r])=>toward(bearing,r));
export const lane=[[95,5050],[97,3400],[112,2200],[150,1500],[205,1500],[238,2300],[258,3900],[266,5300]]
    .map(([bearing,r])=>toward(bearing,r));
export const gate={...toward(95.5,4830),facing:toward(275,1)};

// Lakes to the west and northwest, from the aerial photographs: bearing,
// meters away, half-width and half-depth in units.
export const lakes=[[283,1400,2500,1500],[247,1250,2100,1300],[324,2100,3300,2600],[346,1500,1100,1200]]
    .map(([bearing,meters,a,b])=>({...toward(bearing,reach(meters)),a,b}));

// Eureka is drawn narrower than it would look from here, so that it reads as a
// small town in the distance. The water tower and the elevator keep their true
// order from west to east. Houses, trees and the steeple are filled in.
export const eureka={bearing:18,squeeze:0.22};
export function town() {
    const random=sequence(1887), things=[];
    const place=(offset,r,thing)=>{
        const p=toward(eureka.bearing+offset,r);
        things.push({...thing,...p,y:height(p.x,p.z),turn:(eureka.bearing+offset-opening)*radians});
    };
    const real=bearing=>(bearing-eureka.bearing)*eureka.squeeze;
    place(real(6.9),reach(1490),{kind:'tower',w:120,h:470});
    place(real(23.7),reach(1370),{kind:'elevator',w:230,h:430});
    place(real(23.7)+0.75,reach(1440),{kind:'elevator',w:180,h:330});
    place(2.7,reach(1520),{kind:'steeple',w:120,h:290});
    for (let i=0;i<64;i++) {
        const offset=(random()+random()-1)*7;
        place(offset,20300+random()*4200,{kind:'house',w:120+random()*110,h:66+random()*46,shade:random()});
    }
    for (let i=0;i<190;i++) {
        const offset=(random()+random()-1)*8.4;
        place(offset,20100+random()*5200,{kind:'tree',w:105+random()*105,h:105+random()*115,shade:random()});
    }
    // A few shelterbelts out on the prairie, for scale.
    for (let i=0;i<34;i++) {
        const bearing=random()*360, r=15000+random()*20000, n=2+Math.floor(random()*5);
        if (Math.abs(bearing-eureka.bearing)<14) continue;
        for (let j=0;j<n;j++) {
            place(bearing-eureka.bearing+j*0.33,r+random()*300,{kind:'tree',w:120+random()*100,h:100+random()*90,shade:random()});
        }
    }
    return things;
}
