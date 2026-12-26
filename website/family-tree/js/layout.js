// Y is up. Positions belong to the tree, never to a particular camera view.
export const clamp = (v,lo,hi) => Math.min(hi,Math.max(lo,v));
export const initial = {x:0, y:500, z:0, yaw:0.35, pitch:0, zoom:1};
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

// Compute the two axes of an orthographic camera. Wood, labels, picking,
// panning and pointer-anchored zoom all use this same frame.
export function projection(camera,{cx,cy,unit,radial=1}) {
    const {yaw,pitch,zoom,x,y,z} = camera;
    const c = Math.cos(yaw), s = Math.sin(yaw), a = Math.cos(pitch), b = Math.sin(pitch);
    const scale = unit*zoom;
    return {
        cx,cy,scale,radial,
        eye:{x:s*a,y:b,z:c*a},
        project(pos) {
            const dx = (pos.x-x)*radial, dy = pos.y-y, dz = (pos.z-z)*radial;
            const horizontal = dz*c+dx*s;
            const depth = dy*b+horizontal*a;
            return {x:cx+(dx*c-dz*s)*scale, y:cy-(dy*a-horizontal*b)*scale,
                depth,perspective:clamp(1+depth/1350,0.5,1.55)};
        },
        move(dx,dy) {
            camera.x += (dx*c+dy*b*s)/(scale*radial);
            camera.y -= dy*a/scale;
            camera.z += (-dx*s+dy*b*c)/(scale*radial);
        }
    };
}

function measure(p) {
    p.limbs = [...p.children,...p.grandchildren].filter(c=>(c.parents[0] || c.grandparents[0])===p);
    p.mass = 1;
    for (const child of p.limbs) p.mass += measure(child);
    return p.mass;
}

// The five chart branches depart around the bole. Long limbs have room
// to expand into the upper crown above the two shorter, lower limbs.
// Each row gives the takeoff angle, radius and span in degrees.
const primary = [
    [172,200,105],
    [251,121,143],
    [29,177,157],
    [111,182,63],
    [321,207,68]
];

function grow(parent,angle,span,placed,random) {
    const weight = p=>Math.pow(p.mass,0.61);
    const total = parent.limbs.reduce((n,c)=>n+weight(c),0);
    let left = angle-span/2;
    for (const [i,p] of parent.limbs.entries()) {
        const arc = span*weight(p)/total;
        const azimuth = left+arc/2;
        left += arc;
        const g = p.generation;
        p.branch = g===2 ? i : parent.branch;
        const y=levelHeight(g);
        if (g===2) {
            const [degrees,radius] = primary[i];
            p.pos = polar(degrees*turn/360,radius,y);
        } else {
            // Vary radial reach and angle within the family sector. Prefer space in
            // the volume, using the first view only as a secondary tie breaker.
            const reach = Math.hypot(parent.pos.x,parent.pos.z);
            let best = -Infinity;
            for (let k=0;k<36;k++) {
                const theta = azimuth+(random()-0.5)*0.42;
                const drift = (random()-0.5)*(p.mass>4 ? 145 : 270);
                const upright = Math.sin(angle+2.4*i)<-0.68;
                const extension = upright ? -reach*0.19 : g===3 ? 136 : g===4 ? 125 : 73;
                const r = clamp(reach+drift+extension,52,700);
                const pos = polar(theta,r,y);
                let space = p.mass>4 ? 105*105 : 61*61;
                for (const q of placed) {
                    const dx=pos.x-q.x, dy=pos.y-q.y, dz=pos.z-q.z;
                    const screenX=dx*Math.cos(initial.yaw)-dz*Math.sin(initial.yaw);
                    space = Math.min(space,dx*dx+dy*dy+dz*dz,
                        3*(screenX*screenX+dy*dy));
                }
                const score = Math.sqrt(space)-0.02*Math.abs(drift)-4*Math.abs(theta-azimuth);
                if (score>best) {
                    p.pos = pos;
                    best = score;
                }
            }
        }
        placed.push(p.pos);
        const direction = g===2 ? primary[i][0]*turn/360 : azimuth;
        const sector = g===2 ? primary[i][2]*turn/360 : clamp(arc*1.12,0.28,1.98);
        grow(p,direction,sector,placed,random);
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
    root.pos = {x:22,y:levelHeight(1),z:12};
    measure(root);
    const random = sequence(815);
    const placed = [root.pos];
    grow(root,0,turn,placed,random);
    // Broaden the crown in both horizontal directions, including away
    // from the opening camera. Never stretch it just in screen space.
    for (const point of placed) {
        point.x*=1.14;
        point.z*=1.14;
    }
    for (const p of tree.people) {
        if (p.partner) continue;
        const theta = Math.atan2(p.pos.z,p.pos.x);
        for (const [i,partner] of p.partners.entries()) {
            const delta = polar(theta+(i ? -1 : 1)*Math.PI/2,50,0);
            partner.pos = {x:p.pos.x+delta.x,y:p.pos.y+delta.y,z:p.pos.z+delta.z};
            partner.mass = 1;
            partner.branch = p.branch;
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
    tree.branches = branches;
}
