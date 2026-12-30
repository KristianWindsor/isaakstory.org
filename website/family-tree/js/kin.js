import {angleDelta,clamp,facing,initial,projection,tiltAt,turn} from './layout.js';
import {bearing,nearby} from './branches.js';
import {household} from './family.js';

// How each relative of the selected person is called and colored. The words
// carry the meaning. The colors reach the stylesheet as --parent and so on.
export const relation={
    grandparent:['Grandparent','#f3ead6'], parent:['Parent','#f3ead6'], self:['','#9fffe0'], sibling:['Sibling','#7fd0ff'],
    partner:['Spouse','#e1bdfa'], child:['Child','#b9ef90'], grandchild:['Grandchild','#b9ef90']
};

// What the scene needs to draw that family. A limb belongs to the closest
// relative it carries, so a stem shared by several siblings leads to the
// selected person first. The limb below the parents holds up the picture.
export function closeFamily(tree,p) {
    const all=Object.values(household(p)).flat(), members=new Map(all.map(k=>[k.person,k]));
    // The panel lists a relative who stands apart in another branch. The
    // picture leaves them out, because no limb leads there.
    const apart=({person,role})=>(role==='parent' || role==='sibling') && p.apart ||
        (role==='child' || role==='sibling') && person.apart;
    const near=new Map(all.filter(k=>!apart(k)).map(k=>[k.person,k]));
    const people=[p,...near.keys()];
    const holds=new Set([p,...people.filter(q=>near.get(q)?.role==='parent' || near.get(q)?.role==='partner')]);
    const limbs=new Map();
    for (const b of tree.branches) {
        const ends=b.edges.map(e=>e.b);
        if (b.partner) {
            const {a,b:spouse}=b.edges[0];
            if (holds.has(a) && holds.has(spouse)) limbs.set(b,a===p || spouse===p ? 'partner' : 'parent');
        } else if (ends.includes(p)) limbs.set(b,'self');
        else {
            const relative=ends.map(q=>near.get(q)).find(k=>k && k.role!=='parent' && k.role!=='partner');
            if (relative) limbs.set(b,relative.role);
            else if (ends.some(q=>holds.has(q))) limbs.set(b,'base');
        }
    }
    const center={x:0,y:0,z:0};
    for (const q of people) for (const key in center) center[key]+=q.pos[key]/people.length;
    return {person:p,members,people,limbs,center,role:q=>q===p ? 'self' : members.get(q)?.role,
        possible:q=>!!members.get(q)?.possible};
}

// Relatives of one generation share a height, so from level with them they
// stand in a single row. Raise the eye to open that row into a ring, then
// look for the side with room to name most of them. Stay close to the present
// side, so that moving to a sibling hardly turns the tree. `size` measures
// a name. `placed` arranges the names and returns the people who got one.
const slopes=[0.16,0.3,0.44,0.58];
const worth={self:40,parent:8,sibling:4,partner:6,child:2,grandparent:2,grandchild:1};
export function gather(tree,view,sight,kin,currentYaw,{size,placed}) {
    const {top,bottom,right,cx,cy,mobile}=view;
    const group=kin.people.filter(p=>p.generation<=view.generation)
        .sort((a,b)=>worth[kin.role(b)]-worth[kin.role(a)]);
    const points=group.map(p=>p.pos);
    const spanX=Math.max(60,right-(mobile ? 104 : 266)), spanY=Math.max(30,bottom-top-(mobile ? 62 : 96));
    function fit(yaw,slope) {
        const target={...initial,...kin.center,yaw,zoom:2.4}, c=Math.cos(yaw), s=Math.sin(yaw);
        const level=()=>target.lean=slope-tiltAt(target.zoom,target.y);
        // Moving in changes the perspective, and with it the spread on screen.
        // Settle by only stepping back in the later rounds.
        for (let i=0;i<14;i++) {
            level();
            const lens=projection(target,view);
            let l=Infinity, r=-Infinity, t=Infinity, b=-Infinity;
            for (const pos of points) {
                const {x,y}=lens.project(pos);
                l=Math.min(l,x); r=Math.max(r,x); t=Math.min(t,y); b=Math.max(b,y);
            }
            const side=((l+r)/2-cx-(mobile ? 5 : 19))/(lens.scale*lens.radial);
            target.x+=side*c;
            target.z-=side*s;
            target.y-=((t+b)/2-cy-(mobile ? 7 : 0))/lens.scale;
            target.zoom=clamp(target.zoom*Math.min(spanX/(r-l+1),spanY/(b-t+1),i<6 ? Infinity : 1),0.5,6);
        }
        level();
        return target;
    }
    // To find the promising views, give each name the first free place around
    // its pin.
    const sizes=group.map(size), blocks=view.blocks.filter(b=>b.width);
    // Nobody counts who is off screen or so close to the eye that they fade.
    function shown(lens,p) {
        const {x,y}=lens.project(p.pos);
        return x>8 && x<right-8 && y>top-20 && y<bottom && nearby(lens,p.pos).label>0.9;
    }
    function unnamed(lens) {
        const spots=points.map(lens.project);
        const boxes=blocks.map(b=>({l:b.left,t:b.top,r:b.right,b:b.bottom}));
        let lost=0;
        for (const [j,{x,y}] of spots.entries()) {
            const {w,h}=sizes[j];
            const box=shown(lens,group[j]) && [[11,-h/2],[-w-11,-h/2],[-w/2,-h-11],[-w/2,11],[11,-h],[-w-11,-h],[11,0],[-w-11,0],
                [11,-1.5*h-8],[-w-11,-1.5*h-8],[11,h/2+8],[-w-11,h/2+8]]
                .map(([dx,dy])=>({l:x+dx,t:y+dy,r:x+dx+w,b:y+dy+h}))
                .find(a=>a.l>5 && a.r<right-5 && a.t>9 && a.b<view.floor &&
                    !boxes.some(b=>a.l<b.r+5 && b.l<a.r+5 && a.t<b.b+4 && b.t<a.b+4) &&
                    !spots.some((s,k)=>k!==j && s.x>a.l-6 && s.x<a.r+6 && s.y>a.t-6 && s.y<a.b+6));
            if (box) boxes.push(box);
            else lost+=worth[kin.role(group[j])];
        }
        return lost;
    }
    const out=bearing(kin.person===tree.root ? tree.line[1] : kin.person);
    function consider(yaw,slope) {
        const target=fit(yaw,slope), lens=projection(target,view);
        // Keep the branch controls on this person’s own branch.
        if (kin.person!==tree.root && facing(tree,lens.outlook)!==kin.person.branch) return null;
        const effort=2*Math.abs(angleDelta(yaw,currentYaw))+3*(1-Math.cos(yaw-out))-target.zoom;
        return {yaw,slope,target,lens,effort,guess:effort+unnamed(lens)};
    }
    // Then arrange the names in earnest, and once more around the best view.
    function judge(options) {
        for (const o of options) {
            const up=placed(o.lens,group.filter(p=>shown(o.lens,p)));
            o.cost=o.effort+group.reduce((n,p)=>n+(up.has(p) ? 0 : worth[kin.role(p)])+
                (sight.visible(o.lens,p.pos,view,p) ? 0 : p===kin.person ? 8 : 1),0);
        }
        return options.sort((a,b)=>a.cost-b.cost)[0];
    }
    const options=[];
    for (let i=0;i<48;i++) for (const slope of slopes) options.push(consider(currentYaw+turn*i/48,slope));
    const best=judge(options.filter(Boolean).sort((a,b)=>a.guess-b.guess).slice(0,20));
    const around=[[-0.045,0],[0.045,0],[0,-0.07],[0,0.07]].map(([yaw,slope])=>consider(best.yaw+yaw,best.slope+slope));
    return judge([best,...around.filter(Boolean)]).target;
}
