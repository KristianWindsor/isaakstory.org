// Y is up. Positions belong to the tree, never to a particular camera view.
export const clamp = (v,lo,hi) => Math.min(hi,Math.max(lo,v));
export const initial = {pan:0, lift:0, yaw:0, zoom:1};
export const eyeHeight=500;
export const distance=4300;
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

export function angleDelta(to,from) {
    return Math.atan2(Math.sin(to-from),Math.cos(to-from));
}

// The eye travels on a horizontal circle around the trunk. Off-axis framing
// keeps the verticals upright and the point under the pointer fixed at zoom.
export function projection(camera,{cx,cy,unit,radial=1}) {
    const {pan,lift,yaw,zoom}=camera;
    const c=Math.cos(yaw), s=Math.sin(yaw);
    const scale=unit*zoom;
    const ox=cx-pan*scale, oy=cy+lift*scale;
    return {
        ox,oy,scale,radial,yaw,
        eye:{x:distance*s/radial,y:eyeHeight,z:distance*c/radial},
        project(pos) {
            const depth=(pos.z*c+pos.x*s)*radial;
            const perspective=distance/(distance-depth);
            return {x:ox+(pos.x*c-pos.z*s)*radial*scale*perspective,
                y:oy-(pos.y-eyeHeight)*scale*perspective,depth,perspective};
        },
        move(dx,dy) {
            camera.pan+=dx/scale;
            camera.lift-=dy/scale;
        }
    };
}

function measure(p) {
    p.limbs = [...p.children,...p.grandchildren].filter(c=>(c.parents[0] || c.grandparents[0])===p);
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
        grow(p,center,lastFork ? Math.max(arc,0.36) : arc,placed,random);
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
            const gap=24;
            let best=-1;
            for (const side of [sign,-sign]) {
                const angle=clamp(theta+side*delta,-sector.span*0.49,sector.span*0.49);
                for (const spread of [0,gap,-gap,2*gap,-2*gap]) {
                    const pos=polar(Math.PI/2-sector.yaw-angle,r+spread,p.pos.y);
                    let space=gap;
                    for (const q of placed) {
                        if (pos.y===q.y) space=Math.min(space,Math.hypot(pos.x-q.x,pos.z-q.z));
                    }
                    if (space>best) {
                        best=space;
                        partner.pos=pos;
                        if (best===gap) break;
                    }
                }
                if (best===gap) break;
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
