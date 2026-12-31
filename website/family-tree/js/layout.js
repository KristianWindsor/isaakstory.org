// Y is up. Positions belong to the tree, never to a particular camera view.
export const clamp = (v,lo,hi) => Math.min(hi,Math.max(lo,v));
export const eyeHeight=500;
export const distance=4300;
// The camera faces x,y,z, the point at the center of the view. Zoom sets the
// scale there. Stretch and lean are departures from the usual lens and height
// of the eye at that zoom. Both fade as the camera moves on.
export const initial = {x:0, y:eyeHeight, z:0, yaw:0, zoom:1, stretch:1, lean:0};
export const turn = Math.PI*2;
export const levelHeight = generation => 205 + (generation-1)*129;

export function sequence(seed) {
    return () => {
        seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
        return seed / 4294967296;
    };
}

export function polar(angle,radius,y) {
    return {x:Math.cos(angle)*radius,y,z:Math.sin(angle)*radius};
}

export function blend(a,b,t) {
    return {x:a.x+(b.x-a.x)*t, y:a.y+(b.y-a.y)*t, z:a.z+(b.z-a.z)*t};
}

export function fade(value,lo,hi) {
    const t=clamp((value-lo)/(hi-lo),0,1);
    return t*t*(3-2*t);
}

export function angleDelta(to,from) {
    return Math.atan2(Math.sin(to-from),Math.cos(to-from));
}

// How far the eye stands from the point it faces. The whole tree is seen from
// afar. Zooming in walks the eye up to its subject and widens the lens on the
// way to nearly twice the opening angle, then holds the lens and keeps walking.
const wide=3.3;
export function reachAt(zoom) {
    return zoom<=1 ? distance : zoom<wide ? distance*zoom**-1.5 : distance/(Math.sqrt(wide)*zoom);
}

// 0 while the whole tree is in view, 1 among the branches.
export const nearness=(reach,base=distance)=>fade(Math.log(base/reach),0.34,1.3);

// Everyone in a generation stands at one height, so an eye at that height sees
// them all in a single row. Up close, look up into the crown and down on the
// roots to set nearer and farther relatives apart, and let the eye rest between
// two generations rather than level with one. The result is a slope.
export function tiltAt(zoom,y) {
    const reach=reachAt(zoom), near=nearness(reach);
    if (!near) return 0;
    const step=levelHeight(2)-levelHeight(1);
    const offset=step/2+(0.2*reach-step/2)*fade(reach,560,900);
    const eye=y+offset*(0.7-1.7*fade(y,300,700));
    const floor=(eye-levelHeight(1))/step, u=floor-Math.floor(floor)-0.5;
    const between=floor>-1 && floor<6 ? (4*u**3-u)*0.8*step : 0;
    return near*(eye+between-y)/reach;
}

// Leaves and the twigs that carry them stop growing on screen from this
// distance inward. The people behind them keep moving apart.
export const twigWidth=2, leafRange=800;

// The lens shared by the wood, pins, names, trails, sight lines and picking.
// The image plane stays vertical, so an upright limb looks upright from any
// height. look eases the haze and clearing when the subject changes.
export function projection(camera,{cx,cy,unit,radial=1,look}) {
    const {x,y,z,yaw,zoom,stretch=1,lean=0}=camera;
    const c=Math.cos(yaw), s=Math.sin(yaw);
    const scale=unit*zoom, reach=reachAt(zoom)*stretch;
    const rise=(tiltAt(zoom,y)+lean)*reach;
    const eye={x:x+reach*s/radial,y:y+rise,z:z+reach*c/radial};
    // The horizon is at oy, level with the eye.
    const ox=cx, oy=cy-scale*rise;
    const {reach:focus,near}=look || {reach,near:nearness(reach)};
    // Turning far out is about the trunk. Up close, the family at the center
    // of the view stays the current one even when seen from behind.
    const swing=focus*(1-near)+120;
    const range=pos=>((eye.x-pos.x)*s+(eye.z-pos.z)*c)*radial;
    const band=(lo,hi)=>[lo*focus*near,hi*focus*near];
    const clear={leaf:band(0.38,0.62),wood:band(0.16,0.3)};
    return {
        ox,oy,scale,radial,yaw,eye,reach,focus,near,range,
        // Magnification of the trunk from afar and of the subject up close, for
        // deciding how much to show. Facing another depth changes the zoom of
        // the camera but not the picture, so the zoom is no guide to that.
        power:zoom*reach/Math.max(1,range({x:0,z:0})*(1-nearness(reach))+focus*nearness(reach)),
        outlook:Math.atan2(x+swing*s,z+swing*c),
        // Leaves and limbs about to brush past the eye make way. They are
        // gone at the first distance and whole from the second.
        clear,
        // The size of a leaf or twig, as a share of its size from afar.
        slim:away=>Math.min(1,Math.max(0,away)/leafRange)*(near ? fade(away,...clear.leaf) : 1),
        project(pos) {
            const away=range(pos);
            const perspective=reach/Math.max(1,away);
            return {x:ox+((pos.x-x)*c-(pos.z-z)*s)*radial*scale*perspective,
                y:oy-(pos.y-eye.y)*scale*perspective,depth:reach-away,range:away,perspective};
        },
        // The point seen at a pixel, at a given distance from the eye.
        at(px,py,away=reach) {
            const k=away/(reach*scale), side=(px-ox)*k/radial, ahead=(reach-away)/radial;
            return {x:x+side*c+ahead*s,y:eye.y-(py-oy)*k,z:z-side*s+ahead*c};
        }
    };
}

function measure(p) {
    p.limbs = [...p.children,...p.grandchildren].filter(c=>(c.parents[0] || c.grandparents[0])===p && !c.apart);
    p.mass = 1;
    for (const child of p.limbs) p.mass += measure(child);
    return p.mass;
}

// Reserve a readable minimum angle for each of the five sons. Larger
// families share the remaining circumference according to their size.
// One color for each son's branch: bright after dark, earthier by day.
const colors=['#67def6','#69adff','#919dff','#8de5d9','#b09cff'];
const earth=['#86c3cf','#9db9dd','#b9b3dd','#abc99a','#d3adc6'];
export function sectors(root) {
    const total=root.limbs.reduce((n,p)=>n+Math.sqrt(p.mass),0);
    const widths=root.limbs.map(p=>turn*(0.62/root.limbs.length+0.38*Math.sqrt(p.mass)/total));
    const first=root.limbs.findIndex(p=>p.direct);
    let start=-widths.slice(0,first).reduce((a,b)=>a+b,0)-widths[first]/2;
    return root.limbs.map((person,i)=>{
        const span=widths[i];
        const sector={person,span,yaw:start+span/2,color:colors[i%colors.length],earth:earth[i%earth.length]};
        start+=span;
        return sector;
    });
}

export function facing(tree,yaw) {
    return tree.sectors.findIndex(s=>Math.abs(angleDelta(yaw,s.yaw))<=s.span/2+1e-8);
}

function grow(parent,angle,span,placed,random) {
    const weight=p=>Math.pow(p.mass,0.62);
    const total=parent.limbs.reduce((n,p)=>n+weight(p),0);
    const reach=Math.hypot(parent.pos.x,parent.pos.z);
    let left=angle-span/2;
    for (const [i,p] of parent.limbs.entries()) {
        const arc=span*weight(p)/total;
        const center=left+arc/2;
        left+=arc;
        // A married child already has a place beside their partner.
        if (p.partner) continue;
        p.branch=parent.branch;
        const g=p.generation;
        const y=levelHeight(g);
        const upright=Math.sin(angle+2.4*i)<-0.68;
        const extension=upright ? -reach*0.22 : g===3 ? 148 : g===4 ? 145 : 100;
        let best=-Infinity;
        for (let k=0;k<36;k++) {
            const theta=center+(random()-0.5)*arc*0.64;
            const drift=(random()-0.5)*(p.mass>4 ? 180 : 360);
            const r=clamp(reach+drift+extension,95,760);
            const pos=polar(Math.PI/2-theta,r,y);
            let space=p.mass>4 ? 105**2 : 72**2;
            for (const q of placed) {
                if (q.y!==y) continue;
                const dx=pos.x-q.x, dz=pos.z-q.z;
                space=Math.min(space,dx*dx+dz*dz);
            }
            const score=Math.sqrt(space)-0.016*Math.abs(drift);
            if (score>best) {
                p.pos=pos;
                best=score;
            }
        }
        placed.push(p.pos);
        // The last fork on the highlighted line faces the opening camera.
        // Give siblings room across the screen even in a narrow family sector.
        const lastFork=p.direct && p.limbs.length>1 && p.limbs.every(child=>!child.limbs.length);
        grow(p,center,lastFork ? Math.max(arc,0.42) : arc,placed,random);
    }
}

// A branch curves out of the parent, leans with the weight of its
// descendants, then turns up toward the light. Slight bends break symmetry.
function branchCurve(a,b,random) {
    const samples = [];
    const lean = random()*turn, size = Math.hypot(b.x-a.x,b.z-a.z);
    const bow = Math.min(size*0.11,26);
    const phase = random()*turn;
    for (let i=0;i<=16;i++) {
        const t = i/16, ease = Math.sin(t*Math.PI);
        const p = blend(a,b,t+0.49*(t*t*(3-2*t)-t));
        const sway = bow*ease*(1+0.32*Math.sin(phase+3*Math.PI*t));
        p.x += Math.cos(lean)*sway;
        p.z += Math.sin(lean)*sway;
        p.y = a.y+(b.y-a.y)*t + bow*ease*(0.45*Math.sin(t*turn+phase)-0.33);
        samples.push(p);
    }
    samples[0] = a;
    samples[16] = b;
    return samples;
}

function cluster(start,items,random,branches,parent) {
    // Split large families along their widest axis. The shared pieces of
    // wood have no person markers and never introduce extra generations.
    if (items.length>3) {
        const range = key=>{
            const values = items.map(i=>i.child.pos[key]);
            return Math.max(...values)-Math.min(...values);
        };
        const axis = ['x','y','z'].sort((a,b)=>range(b)-range(a))[0];
        const sorted = items.slice().sort((a,b)=>a.child.pos[axis]-b.child.pos[axis]);
        const cut = Math.ceil(sorted.length/2);
        for (const group of [sorted.slice(0,cut),sorted.slice(cut)]) {
            const center = group.reduce((a,item,i)=>blend(a,item.child.pos,1/(i+1)),start);
            const joint = blend(start,center,0.45);
            joint.y = Math.min(joint.y,Math.min(...group.map(i=>i.child.pos.y))-12);
            branches.push({parent,points:branchCurve(start,joint,random),
                weight:group.reduce((n,i)=>n+i.child.mass,0),
                edges:group.flatMap(i=>i.edges),level:Math.min(...group.map(i=>i.child.generation)),
                main:group.some(i=>i.child.direct),stem:true});
            cluster(joint,group,random,branches,parent);
        }
    } else {
        for (const {child,edges} of items) {
            branches.push({parent,child,edges,points:branchCurve(start,child.pos,random),
                level:child.generation,weight:child.mass,main:child.direct,
                uncertain:child.link==='possible',gap:!!child.grandparents.length});
        }
    }
}

export function layout(tree) {
    const {root} = tree;
    root.pos={x:0,y:levelHeight(1),z:0};
    measure(root);
    tree.sectors=sectors(root);
    const random=sequence(815);
    const placed=[];
    tree.sectors.forEach(({person,yaw,span},i)=>{
        person.branch=i;
        const r=190+Math.sqrt(person.mass)*3;
        person.pos=polar(Math.PI/2-yaw,r,levelHeight(2));
        placed.push(person.pos);
        grow(person,yaw,span*0.97,placed,random);
    });
    // Place each adjoining family in the sector it married into. Keep
    // the original five sectors and grow outwards from the parents.
    const pending=new Set(tree.joins);
    while (pending.size) {
        const p=[...pending].find(q=>tree.byId.get(q.via.partner).pos);
        if (!p) throw new Error('A family has no route to the trunk');
        pending.delete(p);
        measure(p);
        const host=tree.byId.get(p.via.partner);
        p.branch=host.branch;
        const sector=tree.sectors[p.branch];
        // Fan out separate households in the same generation. A household
        // alone at the sons' level stays off the middle of the sector,
        // where its limbs would stand in front of the son.
        const peers=tree.joins.filter(q=>q.generation===p.generation);
        let offset=(peers.indexOf(p)+0.5)/peers.length-0.5;
        if (peers.length===1 && p.generation===2) offset=-0.25;
        const angle=sector.yaw+sector.span*0.8*offset;
        p.pos=polar(Math.PI/2-angle,434,levelHeight(p.generation));
        placed.push(p.pos);
        grow(p,sector.yaw,sector.span*0.95,placed,sequence(197));
    }
    for (const p of tree.people) {
        if (!p.partners.length || p.partner) continue;
        const sector=tree.sectors[p.branch];
        const theta=angleDelta(Math.atan2(p.pos.x,p.pos.z),sector.yaw);
        const r=Math.hypot(p.pos.x,p.pos.z);
        for (const [i,partner] of p.partners.entries()) {
            // Allow for the collar at a thick fork. Avoid letting a rounding
            // difference at the centerline flip spouses across the branch.
            const sign=(theta>1e-6 ? -1 : 1)*(i ? -1 : 1);
            const clearance=Math.max(54,10*Math.sqrt(p.mass));
            const delta=Math.min(clearance/r,sector.span*0.38);
            // A spouse can otherwise land inside a neighboring fork when
            // a family gains or loses a member. Try both sides at this level.
            // Keep a pin clear of nearby leaf clusters as well as the bark.
            const gap=24, room=42;
            let best=-1;
            for (const side of [sign,-sign]) {
                const angle=clamp(theta+side*delta,-sector.span*0.49,sector.span*0.49);
                for (const spread of [0,gap,-gap,2*gap,-2*gap,3*gap,-3*gap]) {
                    const pos=polar(Math.PI/2-sector.yaw-angle,r+spread,p.pos.y);
                    let space=room;
                    for (const q of placed) {
                        if (pos.y===q.y) space=Math.min(space,Math.hypot(pos.x-q.x,pos.z-q.z));
                    }
                    if (space>best) {
                        best=space;
                        partner.pos=pos;
                        if (best===room) break;
                    }
                }
                if (best===room) break;
            }
            placed.push(partner.pos);
            partner.mass=1;
            partner.branch=p.branch;
        }
    }

    const branches = [];
    for (const p of tree.people) {
        if (!p.limbs?.length) continue;
        const outgoing = p.limbs.map(child=>({
            child,edges:child.edges.filter(s=>s.role==='Parent' || s.role==='Grandparent')
                .map(s=>s.edge)
        }));
        if (p===root) {
            for (const item of outgoing) cluster(p.pos,[item],random,branches,p);
        } else cluster(p.pos,outgoing,random,branches,p);
    }
    for (const edge of tree.edges) {
        if (edge.kind!=='partner') continue;
        const {a,b} = edge;
        const edges = [edge];
        for (const step of b.edges) {
            if (step.role==='Child' || step.role==='Grandchild') edges.push(step.edge);
        }
        branches.push({parent:a,child:b,edges,weight:1,level:b.generation,
            points:[a.pos,b.pos],partner:true});
    }
    branches.forEach((b,i)=>{
        b.slot=i+1;
        b.sector=b.parent===root ? b.child.branch : b.parent.branch;
    });
    tree.branches=branches;
}
