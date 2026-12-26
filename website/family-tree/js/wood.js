import {CatmullRomCurve3,Vector3} from '../../eureka/vendor/three-0.188.0.min.js';
import {blend, polar, sequence, turn} from './layout.js';

function path(controls,steps) {
    return new CatmullRomCurve3(controls.map(p=>new Vector3(p.x,p.y,p.z))).getPoints(steps);
}

// Real branches split at a collar. The cross-sectional area of the wood
// supporting a family grows roughly in proportion to its descendant count.
function limb(branch) {
    const base = 3.7*Math.sqrt(branch.weight);
    const end = branch.stem ? 0.89 : branch.weight===1 ? 0.36 : 0.85;
    const radii = branch.points.map((_,i,points)=>{
        const t = i/(points.length-1);
        return base*(1-(1-end)*t + 0.04*Math.exp(-14*t) + 0.06*t**8);
    });
    return {points:branch.points,radii,level:branch.level,main:branch.main,owner:branch};
}

function taper(controls,width,level,steps=9,owner=null) {
    const points = path(controls,steps);
    const radii = points.map((_,i)=>width*(1-0.96*i/steps)**1.15);
    return {points,radii,level,owner};
}

function trunk(top) {
    const points = path([
        {x:-8,y:-54,z:3},{x:0,y:-7,z:0},{x:9,y:31,z:-6},
        {x:-11,y:87,z:1},{x:-6,y:139,z:12},top
    ],46);
    const radii = points.map(({y})=>{
        const flare = 44*Math.exp(-Math.max(0,y)/43);
        return (59+flare+5*Math.sin(y/30+1))*Math.min(1,(y+55)/51);
    });
    return {points,radii,level:1,trunk:true};
}

function roots(wood,random) {
    for (let i=0;i<12;i++) {
        const a = (i+random()*0.42)*turn/12;
        const length = 186+random()*150;
        const spread = random()*0.45-0.23;
        const base = polar(a,18,80+random()*31);
        const knee = polar(a+spread,118+random()*32,3+random()*23);
        const elbow = polar(a,length*0.74,-24+random()*16);
        const tip = polar(a+spread,length,-45-random()*69);
        wood.push(taper([base,polar(a,63,46),knee,elbow,
            polar(a+spread*0.35,length*0.87,-30),tip],27+random()*21,1,22));
        for (const direction of [-1,1]) {
            const angle = a+direction*(0.12+random()*0.36);
            const end = polar(angle,length*(0.86+random()*0.43),-55-random()*62);
            const midway = polar(angle,length*0.8,-36);
            wood.push(taper([knee,polar(angle,176,-14),midway,end],10+random()*11,1,13));
            const toe = polar(angle+0.12,length*1.05,-68);
            wood.push(taper([midway,toe,polar(angle+0.23,length*1.25,-70-random()*50)],5,1));
        }
    }
}

// Fine twigs and leaves are scenery. They are never part of the relationship
// graph, the label list or hit testing. Their attachment follows the terminal
// limb, so they rotate and appear with the correct generation.
function foliage(p,branch,wood,leaves,random) {
    const point = p.pos;
    const prior = branch.points.at(-5);
    const heading = Math.atan2(point.z-prior.z,point.x-prior.x);
    const level = p.generation;
    const height = level>=7 ? 0.74 : 1.13+0.58*Math.sin(heading+point.z*0.015);
    for (let i=0;i<5;i++) {
        const a = heading + (i-2)*1.22 + random()*0.52;
        const reach = 20+random()*48;
        const offset = polar(a,reach,height*(24+random()*54));
        const top = {x:point.x+offset.x,y:point.y+offset.y,z:point.z+offset.z};
        const joint = blend(point,top,0.53);
        joint.y -= random()*13;
        joint.x += (random()-0.5)*13;
        wood.push(taper([point,joint,top],1.6,level,5,branch));
        for (let j=0;j<3;j++) {
            const side = polar(a+(j-1)*1.5,14+random()*25,height*random()*21);
            const end = {x:top.x+side.x,y:top.y+side.y,z:top.z+side.z};
            const from = j===1 ? top : joint;
            wood.push(taper([from,blend(from,end,0.5),end],0.73,level,3,branch));
            for (let k=0;k<8;k++) {
                const center = blend(from,end,0.18+0.82*random());
                const angle = a+k*2.4;
                leaves.push({center,angle,level,owner:branch,length:8+random()*12,
                    tilt:random()*1.9-0.8,shade:random(),tip:k>4,main:p.direct});
            }
        }
    }
}

export function specimens(tree) {
    const random = sequence(7331);
    const wood = [trunk(tree.root.pos)];
    const leaves = [];
    roots(wood,random);
    for (const b of tree.branches) {
        if (b.partner) continue;
        wood.push(limb(b));
        if (b.child && !b.child.limbs.length) foliage(b.child,b,wood,leaves,random);
    }
    return {wood,leaves};
}
