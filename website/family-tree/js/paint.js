// Browsers without WebGL 2 still use the same three-dimensional tree and
// camera. Approximate the bark with strips, sorting by depth per limb.
export function paintModel(canvas,model) {
    const ctx=canvas.getContext('2d');
    function limb(part,lens,neon) {
        const points=part.points.map(lens.project);
        const size=Math.max(...part.radii)*lens.scale;
        ctx.beginPath();
        ctx.strokeStyle=part.main ? '#d9a255' : neon ? '#287db6' : '#856550';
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
            const k=lens.scale*part.radii[i]/Math.max(0.01,Math.hypot(dx,dy));
            return {x:dy*k,y:-dx*k};
        });
        for (let n=0;n<strips;n++) {
            const f=n/strips*2-1;
            const light=24+20*Math.sqrt(1-f*f)+6*Math.sin(n*2.4);
            ctx.fillStyle=neon ? 'hsl('+(201+n%5*3)+' 86% '+light+'%)' :
                'hsl('+(part.main ? 35 : 24)+' 34% '+light+'%)';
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
        draw(center,lens,width,height,level,neon) {
            ctx.clearRect(0,0,width,height);
            const parts=model.wood.filter(p=>p.level<=level);
            for (const part of parts) part.depth=lens.project(part.points[0]).depth;
            parts.sort((a,b)=>a.depth-b.depth);
            for (const p of parts) limb(p,lens,neon);
            const colors=neon ? ['#0c2947','#184882','#226ba2','#2e8aca','#65d5ed','#d8a15b'] :
                ['#12353d','#225258','#326e6b','#45897e','#729e88','#d8a15b'];
            for (let i=0;i<colors.length;i++) {
                ctx.fillStyle=colors[i];
                ctx.beginPath();
                for (const leaf of model.leaves) {
                    if (leaf.level>level || (leaf.main ? 5 : Math.floor(leaf.shade*5))!==i) continue;
                    const p=lens.project(leaf.center);
                    const length=leaf.length*lens.scale;
                    const angle=leaf.angle-center.yaw;
                    const x=Math.cos(angle)*length, y=-leaf.tilt*length;
                    ctx.moveTo(p.x,p.y);
                    ctx.lineTo(p.x+x*0.5-y*0.24,p.y+y*0.5+x*0.24);
                    ctx.lineTo(p.x+x,p.y+y);
                    ctx.lineTo(p.x+x*0.5+y*0.24,p.y+y*0.5-x*0.24);
                    ctx.closePath();
                }
                ctx.fill();
            }
        }
    };
}
