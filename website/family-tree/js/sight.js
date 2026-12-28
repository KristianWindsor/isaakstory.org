import {Box3, Vector3} from '../../eureka/vendor/three-0.188.0.min.js';
import {twigWidth,leafRange} from './layout.js';

// A static hierarchy over the actual bark and leaf triangles. Ray tests
// work in unscaled model coordinates, with no read-back from the GPU.
function partition(parts) {
    const box=new Box3();
    for (const part of parts) box.union(part.box);
    const node={bounds:[...box.min,...box.max]};
    if (parts.length<=6) return {...node,parts};
    const size=box.getSize(new Vector3());
    const axis=size.x>size.y && size.x>size.z ? 'x' : size.y>size.z ? 'y' : 'z';
    parts.sort((a,b)=>a.box.min[axis]+a.box.max[axis]-b.box.min[axis]-b.box.max[axis]);
    const middle=parts.length>>1;
    return {...node,left:partition(parts.slice(0,middle)),right:partition(parts.slice(middle))};
}

export function sightlines(surfaces) {
    const parts=[], girth=new Map();
    const a=new Vector3();
    for (const {geometry,groups,level} of surfaces) {
        const position=geometry.getAttribute('position'), indices=geometry.index.array;
        const cores=geometry.getAttribute('core').array;
        for (const group of groups) {
            const box=new Box3();
            for (let j=group.start;j<group.end;j++) {
                box.expandByPoint(a.fromBufferAttribute(position,indices[j]));
            }
            parts.push({...group,box,bounds:[...box.min,...box.max],level,vertices:position.array,indices,
                cores:group.leaf || group.radius<twigWidth ? cores : null});
            if (!group.leaf) girth.set(group.owner,Math.max(girth.get(group.owner) || 0,group.radius));
        }
    }
    const root=partition(parts);

    // The ray, in plain numbers. Every pin and name asks several times a frame.
    let ox,oy,oz, dx,dy,dz, ix,iy,iz;
    let nearest, limit, enough, generation, allowed, lens, close, bark, bare;
    // Distance to a box along the ray. An eye inside it is already there.
    function enter(b) {
        const ax=(b[0]-ox)*ix, bx=(b[3]-ox)*ix, ay=(b[1]-oy)*iy, by=(b[4]-oy)*iy, az=(b[2]-oz)*iz, bz=(b[5]-oz)*iz;
        let from=ax<bx ? ax : bx, to=ax<bx ? bx : ax;
        const y0=ay<by ? ay : by, y1=ay<by ? by : ay, z0=az<bz ? az : bz, z1=az<bz ? bz : az;
        if (y0>from) from=y0;
        if (z0>from) from=z0;
        if (y1<to) to=y1;
        if (z1<to) to=z1;
        if (from<0) from=0;
        return from<=to ? from : Infinity;
    }
    // Shrink leaves and twigs exactly as the renderer does.
    const place={x:0,z:0}, thin=new Float64Array(9);
    function shrink(v,cores,a,b,c) {
        for (let n=0;n<9;n+=3) {
            const j=n===0 ? a : n===3 ? b : c;
            place.x=cores[j];
            place.z=cores[j+2];
            const size=lens.slim(lens.range(place));
            for (let k=0;k<3;k++) thin[n+k]=cores[j+k]+(v[j+k]-cores[j+k])*size;
        }
    }
    function search(part) {
        const {vertices:v,indices,cores,leaf,end}=part;
        const small=close && cores;
        for (let i=part.start;i<end;i+=3) {
            let t=v, a=indices[i]*3, b=indices[i+1]*3, c=indices[i+2]*3;
            if (small) {
                shrink(v,cores,a,b,c);
                t=thin; a=0; b=3; c=6;
            }
            const x=t[a], y=t[a+1], z=t[a+2];
            const ex=t[b]-x, ey=t[b+1]-y, ez=t[b+2]-z, fx=t[c]-x, fy=t[c+1]-y, fz=t[c+2]-z;
            const nx=ey*fz-ez*fy, ny=ez*fx-ex*fz, nz=ex*fy-ey*fx;
            let facing=dx*nx+dy*ny+dz*nz, sign=1;
            // Bark is solid from outside. A leaf has two sides.
            if (!facing || (facing>0 && !leaf)) continue;
            if (facing<0) { sign=-1; facing=-facing; }
            const qx=ox-x, qy=oy-y, qz=oz-z;
            const u=sign*(dx*(qy*fz-qz*fy)+dy*(qz*fx-qx*fz)+dz*(qx*fy-qy*fx));
            if (u<0) continue;
            const w=sign*(dx*(ey*qz-ez*qy)+dy*(ez*qx-ex*qz)+dz*(ex*qy-ey*qx));
            if (w<0 || u+w>facing) continue;
            const away=-sign*(qx*nx+qy*ny+qz*nz)/facing;
            if (away<0 || away>=limit) continue;
            // A limb that has dissolved near the eye blocks nothing.
            if (bark && !cores) {
                place.x=ox+dx*away;
                place.z=oz+dz*away;
                if (lens.range(place)<bark) continue;
            }
            limit=away;
            nearest=part;
        }
    }
    function visit(node) {
        if (!node.parts) {
            const l=enter(node.left.bounds), r=enter(node.right.bounds);
            const near=l<=r ? node.left : node.right, far=l<=r ? node.right : node.left;
            if (Math.min(l,r)<limit) visit(near);
            if (Math.max(l,r)<limit && limit>=enough) visit(far);
            return;
        }
        for (const part of node.parts) {
            if (part.level>generation || (bare && part.cores) || !allowed(part.owner) || enter(part.bounds)>=limit) continue;
            search(part);
            if (limit<enough) return;
        }
    }
    // The nearest surface between the eye and a point, or beyond it as well.
    // With stop, any hit at least that far short of the point will do.
    function first(from,to,view,through=false,stop=0) {
        lens=from;
        close=lens.reach<leafRange+1200;
        bark=(lens.clear.wood[0]+lens.clear.wood[1])/2;
        generation=view.generation;
        // Wood and leaves faded behind an immediate family hide nobody.
        bare=!!view.solid;
        allowed=!through && view.solid || view.allowed;
        ({x:ox,y:oy,z:oz}=lens.eye);
        dx=to.x-ox; dy=to.y-oy; dz=to.z-oz;
        const length=Math.hypot(dx,dy,dz);
        dx/=length; dy/=length; dz/=length;
        // A tiny slope avoids dividing zero by zero on the wall of a box.
        ix=1/(dx || 1e-12); iy=1/(dy || 1e-12); iz=1/(dz || 1e-12);
        limit=through ? Infinity : length;
        enough=stop ? length-stop : 0;
        nearest=null;
        if (enter(root.bounds)<limit) visit(root);
        return nearest;
    }
    // The solid surface under a pixel, with the point where the line meets it.
    function touch(from,x,y,view) {
        const part=first(from,from.at(x,y),view,true);
        return part && {part,point:{x:ox+dx*limit,y:oy+dy*limit,z:oz+dz*limit}};
    }
    // A pin is anchored on the axis of its own fork. Allow that fork's bark
    // at the pin, never an intervening leaf or limb.
    const slack=radius=>radius*3.4+3;
    const thickest=new Map();
    function own(person) {
        if (!thickest.has(person)) thickest.set(person,Math.max(0,...[...girth].filter(([owner])=>
            owner?.child===person || owner?.parent===person).map(([,radius])=>radius)));
        return thickest.get(person);
    }
    function visible(from,to,view,person,branch) {
        const trunk=!!person && person===view.root;
        const widest=Math.max(person ? own(person) : 0,branch && girth.get(branch) || 0,trunk ? girth.get(undefined) : 0);
        const part=first(from,to,view,false,slack(widest));
        if (!part) return true;
        const owner=part.owner;
        if (part.leaf) return false;
        if ((branch && owner===branch) || (person && (owner?.child===person || owner?.parent===person ||
            (part.trunk && trunk)))) {
            return Math.hypot(to.x-ox,to.y-oy,to.z-oz)-limit<slack(part.radius);
        }
        return false;
    }
    // How many of four lines just beside a pin are open, 5 px from its center.
    function around(lens,person,view) {
        const {pos,screen}=person, s=Math.sin(lens.yaw), c=Math.cos(lens.yaw);
        const up=5/(lens.scale*screen.perspective), across=up/lens.radial;
        return [[across,0],[-across,0],[0,up],[0,-up]].filter(([a,b])=>
            visible(lens,{x:pos.x+a*c,y:pos.y+b,z:pos.z-a*s},view,person)).length;
    }
    // Follow a named or held pin to its edge, even on the first frame
    // after a branch has completely covered it.
    function pin(lens,person,view,tracked) {
        return visible(lens,person.pos,view,person) || (tracked && around(lens,person,view)>0);
    }
    return {first,touch,visible,around,pin};
}
