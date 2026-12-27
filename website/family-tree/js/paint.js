import {clamp, sequence, turn, twigWidth} from './layout.js';
import {height as ground, horizon, spruces, stones, toward, town} from './place.js';
import {sky} from './sky.js';

// Browsers without WebGL 2 still use the same three-dimensional tree and
// camera, on a simpler painting of the same hill. Approximate the bark with
// strips, sorting by depth per limb.
export function paintModel(canvas,model,tones) {
    const ctx=canvas.getContext('2d');
    const group=new Map();
    for (const leaf of model.leaves) {
        if (!group.has(leaf.owner)) group.set(leaf.owner,[]);
        group.get(leaf.owner).push(leaf);
    }
    const graves=stones(), windbreak=spruces(), far=town(), random=sequence(1871);
    const tufts=Array.from({length:700},()=>{
        const a=random()*turn, r=160+3600*Math.sqrt(random()), x=Math.cos(a)*r, z=Math.sin(a)*r;
        return {x,z,y:ground(x,z),size:r>2700 ? 34 : 15,shade:random()};
    });
    let ratio=1, stars;
    // The hill doesn't narrow with the crown on a tall screen.
    const place=(lens,{x,y,z})=>lens.project({x:x/lens.radial,y,z:z/lens.radial});

    function hill(lens,width,height,night) {
        const level=lens.oy+horizon*lens.reach*lens.scale;
        if (night) {
            if (!stars) stars=sky(width,height,ratio);
            ctx.drawImage(stars,0,0,width,height);
        } else {
            const air=ctx.createLinearGradient(0,level,0,level-Math.max(height,1700*lens.scale));
            for (const [at,color] of [[0,'#f6e5c5'],[0.2,'#e6e7dc'],[0.6,'#c3d6dd'],[1,'#a5c2d1']]) air.addColorStop(at,color);
            ctx.fillStyle=air;
            ctx.fillRect(0,0,width,height);
        }
        // Follow the swells of the horizon across the view.
        ctx.beginPath();
        ctx.moveTo(0,height);
        for (let i=0;i<=48;i++) {
            const x=width*i/48, side=Math.atan((x-lens.ox)/(lens.scale*lens.reach));
            let top=height;
            for (const reach of [12000,20000,30000,42000]) {
                const a=side-lens.yaw, spot={x:Math.sin(a)*reach,z:-Math.cos(a)*reach};
                top=Math.min(top,place(lens,{...spot,y:ground(spot.x,spot.z)}).y);
            }
            ctx.lineTo(x,top);
        }
        ctx.lineTo(width,height);
        const field=ctx.createLinearGradient(0,level-20*lens.scale,0,level+620*lens.scale);
        for (const [at,color] of night ? [[0,'#15262f'],[0.3,'#142029'],[1,'#0b141b']] :
            [[0,'#e8cf9b'],[0.12,'#d9b770'],[0.4,'#c79f58'],[1,'#a67f42']]) field.addColorStop(at,color);
        ctx.fillStyle=field;
        ctx.fill();
        const shown=things=>things.map(t=>({t,p:place(lens,t)})).filter(({p})=>p.range>60 && p.x>-90 && p.x<width+90);
        for (const {t,p} of shown(far).reverse()) {
            const k=lens.scale*p.perspective, w=t.w*k, h=t.h*k;
            ctx.fillStyle=night ? '#101c22' : t.kind==='tree' ? '#a5a274' : t.kind==='house' ? '#ece2cd' : '#cdc3b0';
            ctx.beginPath();
            if (t.kind==='tree') ctx.ellipse(p.x,p.y-h*0.45,w*0.55,h*0.5,0,0,turn);
            else if (t.kind==='tower') {
                ctx.ellipse(p.x,p.y-h*0.86,w*0.5,w*0.43,0,0,turn);
                ctx.rect(p.x-w*0.12,p.y-h*0.8,w*0.24,h*0.8);
            } else if (t.kind==='steeple') {
                ctx.moveTo(p.x,p.y-h);
                ctx.lineTo(p.x+w*0.24,p.y);
                ctx.lineTo(p.x-w*0.24,p.y);
            } else {
                const half=w*(t.kind==='elevator' ? 0.28 : 0.5), eave=h*(t.kind==='elevator' ? 0.8 : 0.6);
                ctx.moveTo(p.x-half,p.y);
                ctx.lineTo(p.x-half,p.y-eave);
                ctx.lineTo(p.x,p.y-h);
                ctx.lineTo(p.x+half,p.y-eave);
                ctx.lineTo(p.x+half,p.y);
            }
            ctx.fill();
        }
        // The tree's shadow, lying away from the afternoon sun.
        ctx.beginPath();
        for (let i=0;i<40;i++) {
            const a=i/40*turn, along=toward(70,1750+1050*Math.cos(a)), across=toward(160,690*Math.sin(a));
            const spot={x:along.x+across.x,z:along.z+across.z};
            const p=place(lens,{...spot,y:ground(spot.x,spot.z)});
            ctx.lineTo(p.x,p.y);
        }
        ctx.fillStyle=night ? '#0000' : '#4d361b38';
        ctx.fill();
        ctx.fillStyle=night ? '#0d1a1c' : '#5b6644';
        for (const {t,p} of shown(windbreak)) {
            const k=t.size*lens.scale*p.perspective;
            ctx.beginPath();
            ctx.moveTo(p.x,p.y-k);
            ctx.lineTo(p.x+k*0.23,p.y);
            ctx.lineTo(p.x-k*0.23,p.y);
            ctx.fill();
        }
    }
    // Grass and markers on one side of the trunk, from the back forward.
    function yard(lens,width,height,night,front) {
        const things=[...tufts,...graves].map(t=>({t,p:place(lens,t)}))
            .filter(({p})=>(p.depth>170)===front && p.range>60 && p.x>-60 && p.x<width+60 && p.y<height+90)
            .sort((a,b)=>a.p.depth-b.p.depth);
        for (const {t,p} of things) {
            const k=lens.scale*p.perspective;
            if (!t.kind) {
                ctx.strokeStyle=night ? '#22343b' : t.shade>0.5 ? '#e0bd78' : '#b18a48';
                ctx.lineWidth=Math.max(0.7,1.4*k);
                ctx.beginPath();
                for (const lean of [-0.5,-0.1,0.35]) {
                    ctx.moveTo(p.x+lean*9*k,p.y);
                    ctx.lineTo(p.x+lean*22*k,p.y-t.size*k);
                }
                ctx.stroke();
                continue;
            }
            const [w,h]={granite:[38,45],wide:[58,36],marble:[25,54],obelisk:[17,76],slant:[32,18],block:[27,17],flat:[31,4],cross:[5,66]}[t.kind];
            const pale=t.kind==='marble' || t.kind==='obelisk';
            const tone=pale ? 74+14*t.shade : t.kind==='cross' ? 40 : 42+26*t.shade;
            const ink=(more,shine)=>'hsl('+(night ? '205 22% ' : t.hue<0.36 && !pale ? '16 18% ' : t.kind==='cross' ? '20 55% ' : '40 8% ')+(night ? tone*0.2 : tone*shine+more)+'%)';
            const x=p.x-w*k/2*t.size, y=p.y-h*k*t.size;
            ctx.fillStyle=night ? '#0003' : '#4d361b45';
            const cast=place(lens,{x:t.x+toward(70,h*1.9).x,y:t.y,z:t.z+toward(70,h*1.9).z});
            ctx.beginPath();
            ctx.moveTo(p.x-w*k/2,p.y);
            ctx.lineTo(p.x+w*k/2,p.y);
            ctx.lineTo(cast.x+w*k/2,cast.y);
            ctx.lineTo(cast.x-w*k/2,cast.y);
            ctx.fill();
            ctx.fillStyle=ink(0,1);
            ctx.beginPath();
            if (t.kind==='cross') {
                ctx.rect(x,y,w*k,h*k);
                ctx.rect(p.x-15*k,y+h*k*0.28,30*k,4*k);
            } else if (t.kind==='obelisk') {
                ctx.moveTo(p.x,y);
                ctx.lineTo(x+w*k*0.85,y+h*k*0.13);
                ctx.lineTo(x+w*k,p.y);
                ctx.lineTo(x,p.y);
                ctx.lineTo(x+w*k*0.15,y+h*k*0.13);
            } else {
                // Rounded at the top. Browsers old enough to land here lack roundRect.
                const across=w*k*t.size, bend=Math.min(w,h)*k*t.size*(t.kind==='marble' ? 0.45 : 0.14);
                ctx.moveTo(x,p.y);
                ctx.lineTo(x,y+bend);
                ctx.quadraticCurveTo(x,y,x+bend,y);
                ctx.lineTo(x+across-bend,y);
                ctx.quadraticCurveTo(x+across,y,x+across,y+bend);
                ctx.lineTo(x+across,p.y);
            }
            ctx.fill();
            if (h>30 && t.kind!=='cross') {
                ctx.fillStyle=ink(0,0.78);
                ctx.fillRect(p.x-w*k*0.62,p.y-7*k,w*k*1.24,7*k);
            }
        }
    }
    const light=part=>tones[(part.owner?.slot || 0)*4+1]/127;
    // By day a dimmed limb turns pale like the sky behind it.
    const tint=(hue,saturation,shade,strength)=>{
        const near=0.28+0.72*clamp(strength,0,1);
        return 'hsl('+hue+' '+saturation*near+'% '+(85+(shade-85)*near)+'%)';
    };
    function limb(part,lens,neon) {
        // Roots go into the ground. Stop where they meet it. Leave out the end
        // of a limb that runs past the eye too, at the same distance where the
        // sight lines ignore it.
        const width=Math.max(...part.radii), rooted=!part.owner && !part.trunk;
        const thin=width<twigWidth, [lo,hi]=lens.clear.wood;
        const buried=rooted ? part.points.findIndex(({x,y,z})=>y<ground(x*lens.radial,z*lens.radial)) : -1;
        const points=part.points.map((p,i)=>{
            const s=lens.project(p), under=buried>=0 && i>buried || part.trunk && p.y<-12;
            return {...s,radius:under ? 0 : part.radii[i]*(thin ? lens.slim(s.range) : 1)};
        }).filter(p=>p.radius && p.range>Math.max((lo+hi)/2,1));
        if (points.length<2) return;
        const size=Math.max(...points.map(p=>p.radius))*lens.scale*points[0].perspective;
        ctx.beginPath();
        ctx.strokeStyle=neon ? 'hsl(204 74% '+40*light(part)+'%)' : tint(28,26,38,light(part));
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
            const shade=24+20*Math.sqrt(1-f*f)+6*Math.sin(n*2.4);
            ctx.fillStyle=neon ? 'hsl('+(201+n%5*3)+' 86% '+shade*light(part)+'%)' :
                tint(part.main ? 33 : 26,part.main ? 46 : 26,shade*1.12-4,light(part));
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
        resize(width,height,density) {
            ratio=density;
            stars=null;
            canvas.width=Math.ceil(width*ratio);
            canvas.height=Math.ceil(height*ratio);
            ctx.scale(ratio,ratio);
        },
        draw(lens,width,height,level,neon) {
            ctx.clearRect(0,0,width,height);
            hill(lens,width,height,neon);
            yard(lens,width,height,neon,false);
            // Draw leaf clusters with their own limb instead of laying
            // the entire canopy over the front of the trunk.
            const parts=model.wood.filter(p=>p.level<=level && tones[(p.owner?.slot || 0)*4+3]);
            for (const part of parts) part.depth=lens.project(part.points[0]).depth;
            parts.sort((a,b)=>a.depth-b.depth);
            for (const part of parts) {
                limb(part,lens,neon);
                if (!part.owner || part.points!==part.owner.points) continue;
                for (const leaf of group.get(part.owner) || []) {
                    const p=lens.project(leaf.center);
                    const length=leaf.length*lens.scale*p.perspective*lens.slim(p.range);
                    if (!length) continue;
                    const x=Math.cos(leaf.angle+lens.yaw)*length*lens.radial;
                    const y=-leaf.tilt*length;
                    ctx.fillStyle=neon ? 'hsl(202 80% '+(17+leaf.shade*37)*light(part)+'%)' :
                        tint(leaf.main ? 40 : 74,leaf.main ? 72 : 36,28+leaf.shade*26,light(part));
                    ctx.beginPath();
                    ctx.moveTo(p.x,p.y);
                    ctx.lineTo(p.x+x*0.5-y*0.24,p.y+y*0.5+x*0.24);
                    ctx.lineTo(p.x+x,p.y+y);
                    ctx.lineTo(p.x+x*0.5+y*0.24,p.y+y*0.5-x*0.24);
                    ctx.fill();
                }
            }
            yard(lens,width,height,neon,true);
        }
    };
}
