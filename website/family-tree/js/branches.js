import {blend,clamp,fade,facing,angleDelta,projection,initial,turn} from './layout.js';
import {rootPath} from './family.js';

// Sector center, marker bearing and camera yaw all use +Z as zero.
export const bearing=p=>Math.atan2(p.pos.x,p.pos.z);

// Leave the back unmarked, show pins in the middle distance, and fade
// in the near family's names as its sector turns toward the viewer.
export function exposure(tree,p,lens) {
    if (p===tree.root) return closeUp(lens,p.pos,{pin:1,label:1});
    const yaw=lens.outlook;
    const sector=tree.sectors[p.branch];
    const front=Math.cos(bearing(p)-yaw);
    const offset=Math.abs(angleDelta(sector.yaw,yaw));
    const family=1-fade(offset,sector.span/2+0.12,sector.span/2+0.49);
    return closeUp(lens,p.pos,{pin:fade(front,0.02,0.32),label:family*fade(front,0.32,0.68)});
}

// Among the branches the trunk no longer divides near from far. Show whoever
// stands around the subject, from any side, and let the layers behind it and
// the people brushing past the eye drop out.
export function closeUp(lens,pos,zone) {
    if (!lens.near) return zone;
    const behind=(lens.range(pos)-lens.focus)/lens.radial, clear=nearby(lens,pos).pin;
    const mix=(far,close)=>far+(close-far)*lens.near;
    return {pin:clear*mix(zone.pin,1-fade(behind,300,560)),label:clear*mix(zone.label,1-fade(behind,170,390))};
}

// Someone in front of everything but a hair’s breadth from the eye.
export function nearby(lens,pos) {
    const [lo]=lens.clear.wood, [hi]=lens.clear.leaf;
    const clear=lens.near ? fade(lens.range(pos),lo,hi) : 1;
    return {pin:clear,label:clear};
}

// How close the camera comes before a name appears. The overview names the
// root, the heads of the five branches and of large families, Allegra’s line,
// everyone with an article, the top of the crown and the whole of a branch
// with only a few people. A family in focus is named at any distance. A
// placeholder for someone the chart doesn’t name never appears here, only in
// the close view of their family, on a connection or under the pointer.
export function namedFrom(tree,p,lastGeneration,scope=null) {
    if (p.unnamed) return Infinity;
    if (scope) return 0;
    if (p===tree.root || tree.sectors[p.branch].person.mass<=4 || p.article || (p.generation<=2 && !p.byMarriage) ||
        p.direct || p.mass>=9 || p.generation===tree.generations) return 0.44;
    if (p.generation===lastGeneration && lastGeneration<tree.generations) return 0.65;
    return p.partner ? 1.52 : p.mass>1 ? 1.26 : 2.15;
}

// A name’s claim on the room there is. The root, the five sons, Allegra’s
// line and everyone with an article count for most. A photograph, a written
// profile and a large family each add a little. The view adds how squarely a
// name faces the reader and how near the middle it is, so an ordinary
// relative in the middle can still win over someone with an article at the
// edge.
export function claim(tree,p) {
    return (p===tree.root ? 21 : p.generation===2 && !p.byMarriage ? 11 : p.direct ? 9 : 0)+
        (p.article ? 12 : 0)+(p.photo ? 4 : 0)+(p.bio ? 2 : 0)+Math.log(p.mass+1)*2;
}

// Whether a marked line belongs to the near side of the view.
export function nearSide(lens,pos) {
    return pos.z*Math.cos(lens.outlook)+pos.x*Math.sin(lens.outlook)>0 ||
        (lens.near>0.5 && lens.range(pos)-lens.focus<430*lens.radial);
}

// Once a branch has the stage to itself, judge depth within its own
// families. Turning it around should reveal the other side of that limb.
export function branchDepth(scope,lens) {
    const front=[];
    for (const p of scope.members) {
        const d=lens.project(p.pos).depth/lens.radial;
        front[p.generation]=Math.max(front[p.generation] ?? -Infinity,d);
    }
    return p=>{
        const behind=front[p.generation]-lens.project(p.pos).depth/lens.radial;
        return closeUp(lens,p.pos,{pin:1-fade(behind,285,390),label:1-fade(behind,155,270)});
    };
}

export function familyBranch(tree,person) {
    let root=person.partner ? tree.byId.get(person.partner) : person;
    // A terminal person belongs to the nearest family with a visible fork.
    if (!root.limbs.length) root=root.parents[0] || root.grandparents[0] || root;
    if (root===tree.root) return null;
    const members=new Set();
    function visit(p) {
        members.add(p);
        for (const spouse of p.partners) members.add(spouse);
        for (const child of p.limbs) {
            const family=child.partner ? tree.byId.get(child.partner) : child;
            if (!members.has(family)) visit(family);
        }
    }
    // The full sector includes households attached by marriage. For a
    // smaller branch show the descendants and their partners only.
    if (tree.sectors[root.branch].person===root) {
        for (const p of tree.people) if (p.branch===root.branch) members.add(p);
    } else visit(root);
    const path=new Set(rootPath(tree,root).map(s=>s.edge));
    const branches=new Set(tree.branches.filter(b=>members.has(b.parent) ||
        (b.partner ? path.has(b.edges[0]) : b.edges.some(e=>path.has(e)))));
    const center={x:0,y:0,z:0};
    for (const p of members) {
        center.x+=p.pos.x/members.size;
        center.y+=p.pos.y/members.size;
        center.z+=p.pos.z/members.size;
    }
    return {root,members,branches,center};
}

export function allowedView(tree,generation,scope) {
    return {root:tree.root,generation,allowed:b=>!b || !scope || scope.branches.has(b)};
}

// One wooden limb can carry several children and both parents. Give the
// second parent a line of their own. A shared couple has a single fork
// just above the marriage bar, so their children's lines don't cross.
export function connectionRoute(tree,group,line) {
    const numbers=new Map(group.people.map((p,i)=>[p,i+1]));
    const limbs=new Map(), edges=new Set(group.edges), extra=[];
    const detail=line && new Set([line.person,...line.steps.map(s=>s.person)]);
    const flags=links=>({
        shared:links.some(e=>group.members.get(e)?.length>1),
        muted:line && !links.some(e=>detail.has(e.a) && detail.has(e.b))
    });
    function connect(parent,links,to) {
        const branch={parent,edges:links,points:[parent.pos,to],gap:links[0].kind==='gap',
            uncertain:links.some(e=>e.status==='possible')};
        extra.push(branch);
        limbs.set(branch,flags(links));
    }
    const {couple}=group;
    const fork=couple && blend(couple.a.pos,couple.b.pos,0.5);
    if (fork) {
        fork.y+=16;
        for (const p of [couple.a,couple.b]) connect(p,group.edges.filter(e=>e!==couple && e.a===p),fork);
    }
    for (const b of tree.branches) {
        const links=b.edges.filter(e=>edges.has(e) && (b.partner ? e.kind==='partner' : e.a===b.parent));
        if (links.length) {
            const part=flags(links);
            if (fork && !b.partner && b.parent===couple.a && b.points[0]===b.parent.pos) {
                part.points=[fork,...b.points.slice(3)];
            }
            limbs.set(b,part);
        }
        if (b.partner || b.stem) continue;
        for (const e of b.edges) if (edges.has(e) && e.a!==b.parent && !(links.length && e.a===couple?.b)) {
            connect(e.a,[e],e.b.pos);
        }
    }
    for (const e of edges) if (e.kind!=='partner' && e.b.apart) connect(e.a,[e],e.b.pos);
    return {numbers,limbs,edges,detail,extra};
}

// Store RGB light levels separately from visibility. A dim limb still
// writes depth and blocks every object behind it, unless it fades to give
// an immediate family the stage. The veil says how far that has gone.
export function illuminate(tree,lens,view,scope,route,relatives,neon,tones,kin,veil=0) {
    const accents=[[0.90,1.19,1.05],[1,1,1],[1.32,0.85,1.06],[0.83,1.34,0.92],[1.43,0.85,1.09]];
    const plain=[1,1,1];
    const base=route ? 0.58 : scope ? 0.43 : 1-0.42*veil;
    tones.set([127*base,127*base,127*base,255]);
    for (const b of tree.branches) {
        const side=tree.sectors[b.sector];
        const toward=Math.cos(side.yaw-lens.outlook);
        const hot=route?.limbs ? route.limbs.has(b) : route && b.edges.some(e=>route.edges.has(e));
        const family=relatives.has(b.child) || relatives.has(b.parent);
        const depth=0.21+0.79*fade(toward,-0.9,0.85);
        const usual=hot ? 1.18*depth : family ? depth : route ? 0.48*depth :
            scope ? scope.members.has(b.parent) ? 1 : 0.37 : depth;
        const role=kin?.limbs.get(b);
        const strength=route?.limbs && hot ? 1.08 :
            kin ? usual+((!role ? 0.45 : role==='self' ? 1.15 : role==='base' ? 0.62 : 0.72)-usual)*veil : usual;
        const color=neon ? accents[b.sector] : plain;
        const i=b.slot*4;
        tones[i]=127*strength*color[0];
        tones[i+1]=127*strength*color[1];
        tones[i+2]=127*strength*color[2];
        tones[i+3]=!view.allowed(b) ? 0 : route?.limbs && !hot ? 255*(1-0.84*veil) :
            kin && !kin.limbs.has(b) ? 255*(1-0.72*veil) : 255;
    }
}

// Fit a route or subtree using the same perspective as the renderer.
// Prefer angles that expose the destination and its nearest relatives.
export function frame(tree,view,sight,people,targets,points,currentYaw,household=[],compare=false) {
    const {top,bottom,right,cx,cy}=view;
    const lead=targets[0];
    const center=lead && lead!==tree.root ? bearing(lead) : currentYaw;
    const gutter=view.mobile ? 24 : 76;
    const spanX=Math.max(60,right-100-gutter);
    const spanY=Math.max(30,bottom-top-(compare && view.mobile ? 47 : 72));
    const middle={x:0,y:0,z:0};
    for (const p of people) for (const key in middle) middle[key]+=p.pos[key]/people.length;
    // Moving in changes the perspective, and with it the size of the group on
    // screen. A few rounds settle the distance and the center together.
    function fit(yaw) {
        const from=projection({...initial,yaw},view);
        // Frame immediate relatives as well as the path of descent.
        const group=[...people.map(p=>p.pos),...points,...household.filter(p=>p.generation<=view.generation &&
            exposure(tree,p,from).label>0.35).map(p=>p.pos)];
        const target={...initial,...middle,yaw};
        const c=Math.cos(yaw), s=Math.sin(yaw);
        for (let i=0;i<7;i++) {
            const lens=projection(target,view);
            let l=Infinity, r=-Infinity, t=Infinity, b=-Infinity;
            for (const pos of group) {
                const {x,y}=lens.project(pos);
                l=Math.min(l,x); r=Math.max(r,x); t=Math.min(t,y); b=Math.max(b,y);
            }
            const side=((l+r)/2-cx-gutter/2)/(lens.scale*lens.radial);
            target.x+=side*c;
            target.z-=side*s;
            target.y-=((t+b)/2-cy+6)/lens.scale;
            target.zoom=clamp(target.zoom*Math.min(spanX/(r-l+1),spanY/(b-t+1)),0.1,3.25);
        }
        return target;
    }
    let best, bestScore=-Infinity;
    let angles=[];
    // Stay in the destination's own sector if it has a clear sight line.
    // Otherwise the branch controls could point to the neighboring family.
    if (lead && lead!==tree.root && !compare) {
        const sector=tree.sectors[lead.branch];
        for (let i=-24;i<=24;i++) angles.push(fit(sector.yaw+sector.span*i/49));
        angles=angles.filter(target=>{
            const lens=projection(target,view);
            return exposure(tree,lead,lens).label>0.55 && facing(tree,lens.outlook)===lead.branch &&
                sight.visible(lens,lead.pos,view,lead);
        });
    }
    if (!angles.length) for (let i=-36;i<36;i++) angles.push(fit(center+i*turn/72));
    for (const target of angles) {
        const {yaw,zoom}=target;
        const lens=projection(target,view);
        let score=zoom-1.5*Math.abs(angleDelta(yaw,currentYaw));
        if (compare) {
            // The connection shows through the crown. Separate its pins on
            // screen, giving every selected endpoint equal room on any side.
            const sample=people.slice(0,32).map(p=>lens.project(p.pos));
            for (const [i,a] of sample.entries()) {
                for (let j=0;j<i;j++) {
                    const b=sample[j];
                    score-=Math.max(0,1-Math.hypot((a.x-b.x)/88,(a.y-b.y)/42))*8;
                    score-=Math.max(0,15-Math.hypot(a.x-b.x,a.y-b.y));
                }
            }
            for (const p of targets) {
                const {x,y}=lens.project(p.pos);
                if (x<12 || x>right-12 || y<top || y>bottom) score-=100;
                else if (sight.visible(lens,p.pos,view,p)) score+=1;
            }
            if (score>bestScore) {
                bestScore=score;
                best=target;
            }
            continue;
        }
        for (const [j,p] of targets.entries()) {
            const zone=exposure(tree,p,lens);
            if (zone.label>0 && sight.visible(lens,p.pos,view,p)) {
                score+=(j===0 ? 320 : 20)*zone.label;
            }
        }
        const sample=people.slice(0,12).map(p=>lens.project(p.pos));
        for (const a of sample) for (const b of sample) {
            if (a!==b && Math.hypot(a.x-b.x,a.y-b.y)<34) score-=0.55;
        }
        if (score>bestScore) {
            bestScore=score;
            best=target;
        }
    }
    return best;
}
