// The camera looks toward -z. Growth is up (-y), from the base of the sheet.
// Sibling groups keep their order as each generation spreads into the crown.
export const clamp = (v,low,high) => Math.min(high,Math.max(low,v));
export const height = 660;
export const radius = 790;
export const initial = {x:0, y:-height/2, z:0, yaw:0, pitch:0, zoom:1};

function mix(a,b,t) {
    return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t};
}

// Walk the primary lines in the order of the sheet. At each generation
// cousins remain contiguous in that order, including through a privacy gap.
// Large families get room to open out without moving the central lineage.
function generations(root) {
    const levels = [];
    function visit(p, branch, angle) {
        p.limbs = [...p.children,...p.grandchildren].filter(c=>(c.parents[0] || c.grandparents[0])===p);
        p.branch = branch;
        p.angle = angle;
        // A grandchild also reserves a route through the skipped row.
        if (p.grandparents.length) (levels[p.generation-1] ??= []).push(p);
        (levels[p.generation] ??= []).push(p);
        p.mass = 1;
        for (const [i,child] of p.limbs.entries()) {
            visit(child,p===root ? i : branch,angle+(i+1)*2.4);
            p.mass += child.mass;
        }
    }
    visit(root,0,0);
    return levels;
}

function spreadRow(group,lo,hi) {
    // Reserve a small band of clear sky between groups of siblings.
    const widths = group.map((p,i)=>{
        const previous = group[i-1];
        const same = !previous || previous.parents[0]===p.parents[0];
        const padding = same ? 0 : 1;
        const size = Math.pow(p.mass,0.46) + p.partners.length*0.38;
        return {padding,size};
    });
    const total = widths.reduce((n,w)=>n+w.padding+w.size,0);
    let offset = 0;
    for (const [i,p] of group.entries()) {
        const {padding,size} = widths[i];
        offset += padding;
        const x = lo+(hi-lo)*(offset+size/2)/total;
        offset += size;
        const parent = p.parents[0] || p.grandparents[0];
        const spread = p.generation>=6 ? 0.36 : 1;
        position(p,parent.pos.x*(1-spread)+x*spread);
    }
}

// Bend each tier into the crown. Equal progress along adjacent limbs
// preserves their left-to-right order even where a branch grows sideways.
function point(x,level,z) {
    const ripple = (Math.sin(x/59)*8 + Math.sin(x/28)*2)*Math.min(1,level/4);
    return {x,y:-level*(132-33*(x/radius)**2)+ripple,z,level};
}

function position(p,x) {
    const parent = p.parents[0] || p.grandparents[0];
    const z = p.direct ? 0 : parent.pos.z*0.82 + Math.cos(p.angle)*(p.mass>4 ? 204 : 84);
    p.pos = point(x,p.generation-1,z);
    // A small extension beyond the tier gives terminal stars distinct tips.
    if (!p.limbs.length && !p.direct && !p.partners.length && p.generation<7) {
        p.pos.y -= (1+Math.sin(p.angle))*13;
    }
}

function crown(root) {
    const rows = generations(root);
    // Three long limbs and the two smaller branches on the lower right.
    rows[2].forEach((p,i)=>position(p,[-330,0,250,436,596][i]));
    for (let g=3;g<rows.length;g++) {
        const row = rows[g]?.filter(p=>!p.grandparents.length || p.generation!==g) || [];
        const center = row.findIndex(p=>p.direct);
        const reach = radius*(g===3 ? 0.88 : g===4 ? 0.96 : 1);
        const margin = g===3 ? 139 : g===4 ? 75 : 43;
        if (center===-1) {
            spreadRow(row,0,reach);
        } else {
            spreadRow(row.slice(0,center),-reach,-margin);
            position(row[center],0);
            spreadRow(row.slice(center+1),margin,reach);
        }
    }
    // Pull forks below their children. The intervening spaces belong to
    // siblings without descendants. Preserve their order within the row.
    for (let g=4;g>=3;g--) {
        const row = rows[g];
        let lo = -radius, start = 0;
        for (let i=0;i<=row.length;i++) {
            const p = row[i];
            if (p && !p.limbs.length) continue;
            let hi = radius;
            if (p) {
                const mid = (p.limbs[0].pos.x+p.limbs.at(-1).pos.x)/2;
                hi = p.direct ? 0 : 0.36*p.pos.x+0.64*mid;
                hi = Math.max(lo+(i-start+1)*11,hi);
                position(p,hi);
            }
            spreadRow(row.slice(start,i),lo+12,hi-12);
            start = i+1;
            lo = hi;
        }
    }
    // Keep each spouse beside their partner in the same tier. A spouse
    // without a documented child never becomes a parent by proximity.
    for (const row of rows) {
        if (!row) continue;
        for (const [i,p] of row.entries()) {
            const left = p.pos.x-(row[i-1]?.pos.x ?? -radius-20);
            const right = (row[i+1]?.pos.x ?? radius+20)-p.pos.x;
            for (const [j,partner] of p.partners.entries()) {
                const sign = (p.direct ? (p.generation%2 ? 1 : -1) : 1)*(j ? -1 : 1);
                const dx = sign * Math.min(p.direct ? 62 : 25, (sign<0 ? left : right)/3);
                partner.pos = point(p.pos.x+dx,p.pos.level,p.pos.z+sign*24);
                partner.branch = p.branch;
                partner.mass = 1;
            }
        }
    }
}

// Build actual 3D centerlines, sampling at equal steps in generation height.
// The parallel view preserves the chart's alignment head-on. Rotation reveals
// the different depth planes without recalculating any of the branches.
function curve(a,b) {
    const points = [];
    for (let i=0;i<=16;i++) {
        const u = i/16;
        const t = u*u*(3-2*u);
        const {x,z} = mix(a,b,t);
        points.push(point(x,a.level+(b.level-a.level)*u,z));
    }
    points[0] = a;
    points[points.length-1] = b;
    return points;
}

export function layout(tree) {
    const [root,other] = tree.candidates;
    root.pos = point(64,0,0);
    other.pos = point(-64,0,42);
    other.mass = 1;
    crown(root);

    // A couple shares one bough. Keep both links for tracing a route
    // without drawing two nearly identical fans through every household.
    const branches = [];
    for (const p of tree.people) {
        if (!p.limbs?.length) continue;
        const start = p.pos;
        const fork = p===root ? start : point(start.x,start.level+0.18,start.z);
        const outgoing = p.limbs.map(child=>{
            const edges = child.edges.filter(s=>s.role==='Parent' || s.role==='Grandparent')
                .filter(s=>s.edge.kind!=='alternative').map(s=>s.edge);
            return {child,edges};
        });
        if (p!==root) branches.push({
            parent:p, level:Math.min(...p.limbs.map(q=>q.generation)), edges:outgoing.flatMap(o=>o.edges), points:[start,fork],
            weight:p.mass, main:p.direct, stem:true, branch:p.branch
        });
        for (const {child,edges} of outgoing) {
            let points = curve(fork,child.pos);
            if (p===root && child===p.limbs[0]) {
                // The chart's first son runs along the baseline. Pass below
                // Andreas so both candidates sit in the same generation.
                const a = {x:-47,y:47,z:-21}, b = {x:-304,y:25,z:-55};
                points = points.map((_,i)=>{
                    const t = i/(points.length-1);
                    const mid = mix(a,b,t);
                    return mix(mix(mix(start,a,t),mid,t),mix(mid,mix(b,child.pos,t),t),t);
                });
            }
            if (child.grandparents.length) {
                // Pass through the intervening tier without drawing a person.
                const step = point(child.pos.x,start.level+1,child.pos.z);
                points = curve(fork,step).concat(curve(step,child.pos).slice(1));
            }
            branches.push({
                parent:p, child, edges, points,
                weight:child.mass, main:child.direct, branch:child.branch,
                uncertain:child.link==='possible', gap:!!child.grandparents.length
            });
        }
    }
    for (const edge of tree.edges) {
        if (edge.kind==='partner' || edge.kind==='alternative') {
            const {a,b} = edge;
            // When the route is via the second parent, light the short
            // connector to the shared bough as well.
            const edges = [edge];
            if (edge.kind==='partner') {
                for (const step of b.edges) {
                    if (step.role==='Child' || step.role==='Grandchild') edges.push(step.edge);
                }
            }
            branches.push({parent:a,child:b,edges,weight:1,
                points:edge.kind==='partner' ? [a.pos,b.pos] : curve(a.pos,b.pos),
                main:edge.direct,partner:edge.kind==='partner',uncertain:edge.status==='possible',
                alternative:edge.kind==='alternative',branch:b.branch});
        }
    }
    tree.branches = branches;
}


export function projection(camera,viewport) {
    const {yaw,pitch,zoom,x,y,z} = camera;
    const {cx,cy,unit,spread} = viewport;
    const c = Math.cos(yaw), s = Math.sin(yaw), a = Math.cos(pitch), b = Math.sin(pitch);
    const scale = unit*zoom;
    return {
        project(pos) {
            const dx = (pos.x-x)*spread, dy = pos.y-y, dz = (pos.z-z)*spread;
            const depth = dz*c - dx*s;
            const distance = dy*b + depth*a;
            const perspective = clamp(1+distance/1500,0.5,1.65);
            return {x: cx+(dx*c+dz*s)*scale,
                y: cy+(dy*a-depth*b)*scale, depth:distance, perspective};
        },
        move(dx,dy) {
            camera.x += (dx*c+dy*b*s)/(scale*spread);
            camera.y += dy*a/scale;
            camera.z += (dx*s-dy*b*c)/(scale*spread);
        }
    };
}
