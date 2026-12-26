// Coordinates are world units. The central column spans five intervals.
// Give large families room to grow in different directions and depth planes.
// These are framing hints only. Parentage always comes from family.json.
const centers = {
    c58: [-218, 58, -85], c60: [-381, 84, -110],
    c62: [-532, 17, 80], c74: [-587, 133, -130], c90: [-465, 195, -310], c99: [-368, 176, 55],
    c119: [-218, 184, -90], c120: [-322, 286, -185], c136: [-167, 281, -160],
    c138: [-455, 391, -260], c169: [-288, 374, 15], c176: [-425, 394, 70],
    c220: [-208, 461, -102], c246: [-350, 531, 48], c276: [-444, 607, -215],
    c297: [217, 84, -80], c319: [348, 178, -95], c336: [473, 50, -25],
    c371: [620, 164, -95], c423: [690, 242, 12], c439: [523, 208, 130],
    c453: [671, 345, -125], c475: [409, 324, -137], c910: [262, 262, 20],
    c493: [594, 448, -175], c631: [741, 575, -225], c683: [329, 491, 88],
    c741: [205, 419, -195], c778: [470, 588, -95], c831: [349, 668, -93],
    c848: [268, 612, -224], c869: [202, 554, -85], c890: [529, 371, 104]
};

export function randomSequence(seed) {
    return () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
    };
}

export function layout(tree) {
    const placed = [];
    function put(p, [x, y, z]) {
        p.pos = {x,y,z};
        placed.push(p);
    }
    tree.line.forEach((p,i) => put(p, [0, (i+1)*120, 0]));
    tree.candidates.forEach((p,i) => put(p, [i ? -58 : 58, 0, 0]));
    for (const [id, coords] of Object.entries(centers)) {
        const p = tree.byId.get(id);
        if (p && !p.pos) put(p, coords);
    }

    // Sample around the parent. Maximize separation in the opening projection
    // as well as 3D, so close pairs can be disentangled by rotating.
    const order = tree.people.filter(p => !p.pos)
        .sort((a,b) => a.generation-b.generation || !!a.partner-!!b.partner || b.children.length-a.children.length);
    for (const p of order) {
        const parent = p.partner ? tree.byId.get(p.partner) : p.parents[0];
        const {x,y,z} = parent.pos;
        const rand = randomSequence([...p.id].reduce((v,c) => v*31+c.charCodeAt(0), 13));
        const size = p.partner ? 62 : parent.direct ? 163 : p.children.length ? 111 : 78;
        let best, score = -Infinity;
        for (let k=0; k<24; k++) {
            const angle = rand()*Math.PI*2;
            const r = size*(0.54 + rand()*0.79);
            const u = x + r*Math.cos(angle);
            const v = y + r*Math.sin(angle)*(p.partner ? 0.32 : 0.93) + (p.partner ? 0 : 13);
            const w = Math.max(-630, Math.min(300, z + (rand()-0.54)*size*2));
            let space = 85;
            for (const {pos:q} of placed) {
                const dx = u-q.x, dy = v-q.y, dz = w-q.z;
                space = Math.min(space, Math.sqrt(dx*dx + dy*dy + dz*dz*0.026));
            }
            const value = space - Math.max(0, (p.partner ? 45 : 142)-Math.abs(u))
                - Math.max(0, Math.abs(v-300)-353)*0.4 - Math.max(0,Math.abs(u)-850)*0.4;
            if (value > score) {
                score = value;
                best = [u,v,w];
            }
        }
        put(p,best);
    }
}

export const clamp = (v,low,high) => Math.min(high,Math.max(low,v));

// Perspective camera looking toward -z. The focal point is the orbit pivot.
// Moving that pivot in camera coordinates also anchors a pinch or wheel zoom.
export function projection(camera, viewport) {
    const {yaw,pitch,zoom,x,y,z} = camera;
    const {cx,cy,unit,spread} = viewport;
    const c = Math.cos(yaw), s = Math.sin(yaw), a = Math.cos(pitch), b = Math.sin(pitch);
    const scale = unit*zoom;
    return {
        project(pos) {
            const dx = (pos.x-x)*spread, dy = pos.y-y, dz = pos.z-z;
            const depth = dz*c - dx*s;
            const distance = dy*b + depth*a;
            const perspective = 1800 / Math.max(300,1800-distance);
            return {x: cx+(dx*c+dz*s)*scale*perspective,
                y: cy+(dy*a-depth*b)*scale*perspective, depth:distance, perspective};
        },
        move(dx,dy) {
            camera.x += (dx*c+dy*b*s)/(scale*spread);
            camera.y += dy*a/scale;
            camera.z += (dx*s-dy*b*c)/scale;
        }
    };
}
