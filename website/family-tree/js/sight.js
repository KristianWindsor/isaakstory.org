import {Box3, Ray, Vector3} from '../../eureka/vendor/three-0.188.0.min.js';

// A static hierarchy over the actual bark and leaf triangles. Ray tests
// work in unscaled model coordinates, with no read-back from the GPU.
function partition(parts) {
    const box=new Box3();
    for (const part of parts) box.union(part.box);
    if (parts.length<=6) return {box,parts};
    const size=box.getSize(new Vector3());
    const axis=size.x>size.y && size.x>size.z ? 'x' : size.y>size.z ? 'y' : 'z';
    parts.sort((a,b)=>a.box.min[axis]+a.box.max[axis]-b.box.min[axis]-b.box.max[axis]);
    const middle=parts.length>>1;
    return {box,left:partition(parts.slice(0,middle)),right:partition(parts.slice(middle))};
}

export function sightlines(surfaces) {
    const parts=[];
    const a=new Vector3(), b=new Vector3(), c=new Vector3();
    for (const {geometry,groups,level} of surfaces) {
        const vertices=geometry.getAttribute('position'), indices=geometry.index.array;
        for (const group of groups) {
            const box=new Box3();
            for (let j=group.start;j<group.end;j++) {
                box.expandByPoint(a.fromBufferAttribute(vertices,indices[j]));
            }
            parts.push({...group,box,level,vertices,indices});
        }
    }
    const root=partition(parts);
    const ray=new Ray(), hit=new Vector3();
    let nearest, limit, generation, allowed;
    function visit(node) {
        if (!ray.intersectBox(node.box,hit) || ray.origin.distanceToSquared(hit)>limit) return;
        if (!node.parts) {
            visit(node.left);
            visit(node.right);
            return;
        }
        for (const part of node.parts) {
            if (part.level>generation || !allowed(part.owner) || !ray.intersectBox(part.box,hit) ||
                ray.origin.distanceToSquared(hit)>limit) continue;
            const {vertices,indices}=part;
            for (let i=part.start;i<part.end;i+=3) {
                a.fromBufferAttribute(vertices,indices[i]);
                b.fromBufferAttribute(vertices,indices[i+1]);
                c.fromBufferAttribute(vertices,indices[i+2]);
                if (!ray.intersectTriangle(a,b,c,!part.leaf,hit)) continue;
                const distance=ray.origin.distanceToSquared(hit);
                if (distance<limit) {
                    limit=distance;
                    nearest=part;
                }
            }
        }
    }
    function first(eye,point,view,through=false) {
        generation=view.generation;
        allowed=view.allowed;
        ray.origin.copy(eye);
        ray.direction.copy(point).sub(ray.origin);
        limit=through ? Infinity : ray.direction.lengthSq();
        ray.direction.normalize();
        nearest=null;
        visit(root);
        return nearest;
    }
    function visible(eye,point,view,person,branch) {
        const part=first(eye,point,view);
        if (!part) return true;
        const owner=part.owner;
        // A pin is anchored on the axis of its own fork. Allow that
        // fork's bark at the pin, never an intervening leaf or limb.
        if (part.leaf) return false;
        if ((branch && owner===branch) || (person && (owner?.child===person || owner?.parent===person ||
            (part.trunk && person===view.root)))) {
            return ray.origin.distanceTo(point)-Math.sqrt(limit)<part.radius*3.4+3;
        }
        return false;
    }
    // How many of four lines just beside a pin are open, 5 px from its center.
    function around(lens,person,view) {
        const {pos,screen}=person, s=Math.sin(lens.yaw), c=Math.cos(lens.yaw);
        const up=5/(lens.scale*screen.perspective), across=up/lens.radial;
        return [[across,0],[-across,0],[0,up],[0,-up]].filter(([a,b])=>
            visible(lens.eye,{x:pos.x+a*c,y:pos.y+b,z:pos.z-a*s},view,person)).length;
    }
    return {first,visible,around};
}
