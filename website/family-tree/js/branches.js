import {clamp,angleDelta,projection,initial,turn} from './layout.js';
import {rootPath} from './family.js';

// Sector center, marker bearing and camera yaw all use +Z as zero.
export const bearing=p=>Math.atan2(p.pos.x,p.pos.z);

function fade(value,lo,hi) {
    const t=clamp((value-lo)/(hi-lo),0,1);
    return t*t*(3-2*t);
}

// Leave the back unmarked, show pins in the middle distance, and fade
// in the near family's names as its sector turns toward the viewer.
export function exposure(tree,p,yaw) {
    if (p===tree.root) return {pin:1,label:1};
    const sector=tree.sectors[p.branch];
    const front=Math.cos(bearing(p)-yaw);
    const offset=Math.abs(angleDelta(sector.yaw,yaw));
    const family=1-fade(offset,sector.span/2+0.12,sector.span/2+0.49);
    return {pin:fade(front,0.02,0.32),label:family*fade(front,0.32,0.68)};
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
        return {pin:1-fade(behind,285,390),label:1-fade(behind,155,270)};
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
        p.limbs.forEach(visit);
    }
    visit(root);
    const path=new Set(rootPath(tree,root).map(s=>s.edge));
    const branches=new Set(tree.branches.filter(b=>members.has(b.parent) ||
        (!b.partner && b.edges.some(e=>path.has(e)))));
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

// Store RGB light levels separately from visibility. A dim limb still
// writes depth and blocks every object behind it.
export function illuminate(tree,lens,view,scope,route,relatives,neon,tones) {
    const accents=[[0.90,1.19,1.05],[1,1,1],[1.32,0.85,1.06],[0.83,1.34,0.92],[1.43,0.85,1.09]];
    const plain=[1,1,1];
    const base=route ? 0.58 : scope ? 0.43 : 1;
    tones.set([127*base,127*base,127*base,255]);
    for (const b of tree.branches) {
        const side=tree.sectors[b.sector];
        const facing=Math.cos(side.yaw-lens.yaw);
        const hot=route && b.edges.some(e=>route.edges.has(e));
        const family=relatives.has(b.child) || relatives.has(b.parent);
        const depth=0.21+0.79*fade(facing,-0.9,0.85);
        const strength=hot ? 1.18*depth : family ? depth : route ? 0.48*depth :
            scope ? scope.members.has(b.parent) ? 1 : 0.37 : depth;
        const color=neon ? accents[b.sector] : plain;
        const i=b.slot*4;
        tones[i]=127*strength*color[0];
        tones[i+1]=127*strength*color[1];
        tones[i+2]=127*strength*color[2];
        tones[i+3]=view.allowed(b) ? 255 : 0;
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
    const spanY=Math.max(30,bottom-top-72);
    let best, bestScore=-Infinity;
    const angles=[];
    // Stay in the destination's own sector if it has a clear sight line.
    // Otherwise the branch controls could point to the neighboring family.
    if (lead && lead!==tree.root && !compare) {
        const sector=tree.sectors[lead.branch];
        for (let i=-24;i<=24;i++) {
            const yaw=sector.yaw+sector.span*i/49;
            if (exposure(tree,lead,yaw).label>0.55 &&
                sight.visible(projection({...initial,yaw},view).eye,lead.pos,view,lead)) angles.push(yaw);
        }
    }
    if (!angles.length) for (let i=-36;i<36;i++) angles.push(center+i*turn/72);
    for (const yaw of angles) {
        const target={...initial,yaw};
        const lens=projection(target,view);
        const dots=people.map(p=>lens.project(p.pos));
        const bounds=dots.concat(points.map(lens.project));
        // Frame immediate relatives as well as the path of descent.
        for (const p of household) {
            if (p.generation<=view.generation && exposure(tree,p,yaw).label>0.35) {
                bounds.push(lens.project(p.pos));
            }
        }
        const xs=bounds.map(p=>p.x), ys=bounds.map(p=>p.y);
        const l=Math.min(...xs), r=Math.max(...xs), t=Math.min(...ys), b=Math.max(...ys);
        const zoom=clamp(Math.min(spanX/(r-l+1),spanY/(b-t+1)),0.1,3.25);
        let score=zoom-1.5*Math.abs(angleDelta(yaw,currentYaw));
        for (const [j,p] of targets.entries()) {
            const zone=exposure(tree,p,yaw);
            if (zone.label>0 && sight.visible(lens.eye,p.pos,view,p)) {
                // A comparison seeks a shared angle when both endpoints
                // are in front. Otherwise the first endpoint takes priority.
                if (compare && j<2 && zone.label>0.28) score+=j===0 ? 460 : 280;
                score+=(j===0 ? 320 : 20)*zone.label;
            }
        }
        const sample=dots.slice(0,12);
        for (const a of sample) for (const b of sample) {
            if (a!==b && Math.hypot(a.x-b.x,a.y-b.y)*zoom<34) score-=0.55;
        }
        if (score>bestScore) {
            // The margins are screen pixels after zoom, not world distances.
            lens.move((l+r)/2-cx-gutter/(2*zoom),(t+b)/2-cy+6/zoom);
            bestScore=score;
            best={...target,zoom};
        }
    }
    return best;
}
