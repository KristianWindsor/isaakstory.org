import {twigWidth} from './layout.js';

// Browsers without WebGL 2 still use the same three-dimensional tree and
// camera. Approximate the bark with strips, sorting by depth per limb.
export function paintModel(canvas,model,tones) {
    const ctx=canvas.getContext('2d');
    const group=new Map();
    for (const leaf of model.leaves) {
        if (!group.has(leaf.owner)) group.set(leaf.owner,[]);
        group.get(leaf.owner).push(leaf);
    }
    function light(part) {
        return tones[(part.owner?.slot || 0)*4+1]/127;
    }
    function limb(part,lens,neon) {
        // Leave out the end of a limb that runs past the eye, at the same
        // distance where the sight lines ignore it.
        const width=Math.max(...part.radii);
        const thin=width<twigWidth, [lo,hi]=lens.clear.wood;
        const points=part.points.map((p,i)=>{
            const s=lens.project(p);
            return {...s,radius:part.radii[i]*(thin ? lens.slim(s.range) : 1)};
        }).filter(p=>p.radius && p.range>Math.max((lo+hi)/2,1));
        if (points.length<2) return;
        const size=Math.max(...points.map(p=>p.radius))*lens.scale*points[0].perspective;
        ctx.beginPath();
        ctx.strokeStyle='hsl('+(neon ? '204 74% ' : '26 33% ')+40*light(part)+'%)';
        if (size<1.6) {
            ctx.lineWidth=Math.max(0.52,size);
            for (const p of points) ctx.lineTo(p.x,p.y);
            ctx.stroke();
            return;
        }
        const strips=size>7 ? 17 : 5;
        const normals=points.map((_,i)=>{
            const a=points[i-1] || points[i], b=points[i+1] || points[i];
            const dx=b.x-a.x, dy=b.y-a.y;
            const k=lens.scale*points[i].radius*points[i].perspective/Math.max(0.01,Math.hypot(dx,dy));
            return {x:dy*k,y:-dx*k};
        });
        for (let n=0;n<strips;n++) {
            const f=n/strips*2-1;
            const shade=(24+20*Math.sqrt(1-f*f)+6*Math.sin(n*2.4))*light(part);
            ctx.fillStyle=neon ? 'hsl('+(201+n%5*3)+' 86% '+shade+'%)' :
                'hsl('+(part.main ? 35 : 24)+' 34% '+shade+'%)';
            ctx.beginPath();
            for (let side=0;side<=1;side++) {
                for (let j=0;j<points.length;j++) {
                    const i=side ? points.length-1-j : j;
                    const offset=f+side*2.06/strips+0.055*Math.sin(i*0.63);
                    ctx.lineTo(points[i].x+offset*normals[i].x,points[i].y+offset*normals[i].y);
                }
            }
            ctx.fill();
        }
    }
    return {
        resize(width,height,ratio) {
            canvas.width=Math.ceil(width*ratio);
            canvas.height=Math.ceil(height*ratio);
            ctx.scale(ratio,ratio);
        },
        draw(lens,width,height,level,neon,calm=0) {
            ctx.clearRect(0,0,width,height);
            // Draw leaf clusters with their own limb instead of laying
            // the entire canopy over the front of the trunk.
            const parts=model.wood.filter(p=>p.level<=level && tones[(p.owner?.slot || 0)*4+3]);
            // Wood faded behind an immediate family goes first.
            const cover=part=>tones[(part.owner?.slot || 0)*4+3]/255;
            for (const part of parts) part.depth=lens.project(part.points[0]).depth-(cover(part)<0.99 ? 1e5 : 0);
            parts.sort((a,b)=>a.depth-b.depth);
            for (const part of parts) {
                const scenery=cover(part)*(1-0.86*calm);
                ctx.globalAlpha=Math.max(...part.radii)<twigWidth ? scenery : cover(part);
                limb(part,lens,neon);
                if (!part.owner || part.points!==part.owner.points) continue;
                ctx.globalAlpha=scenery;
                for (const leaf of group.get(part.owner) || []) {
                    const p=lens.project(leaf.center);
                    const length=leaf.length*lens.scale*p.perspective*lens.slim(p.range);
                    if (!length) continue;
                    const x=Math.cos(leaf.angle+lens.yaw)*length*lens.radial;
                    const y=-leaf.tilt*length;
                    const shade=(17+leaf.shade*37)*light(part);
                    ctx.fillStyle='hsl('+(neon ? '202 80% ' : '168 32% ')+shade+'%)';
                    ctx.beginPath();
                    ctx.moveTo(p.x,p.y);
                    ctx.lineTo(p.x+x*0.5-y*0.24,p.y+y*0.5+x*0.24);
                    ctx.lineTo(p.x+x,p.y+y);
                    ctx.lineTo(p.x+x*0.5+y*0.24,p.y+y*0.5-x*0.24);
                    ctx.fill();
                }
            }
        }
    };
}
