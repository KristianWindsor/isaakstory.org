import {clamp, fade, sequence, turn, twigWidth} from './layout.js';
import {height as ground, horizon, opening, sun, sunlight, toward} from './place.js';
import {bottom, overhead, top} from './air.js';
import {sky} from './sky.js';

// Paint a handful of clumps once. During a turn each patch of grass then
// costs one draw, including the fine stems and their sunlit tips.
function clump(random,night) {
    const image=document.createElement('canvas');
    image.width=168;
    image.height=84;
    const ctx=image.getContext('2d');
    for (let i=0;i<96;i++) {
        const x=6+random()*116, y=84-random()*8;
        const h=26+random()*41, bend=25*random()+5;
        const shade=random();
        ctx.lineWidth=1+1.7*random();
        ctx.strokeStyle=night ? '#243641' : shade>.72 ? '#a48a40' : shade>.34 ? '#63672b' : '#38491c';
        ctx.beginPath();
        ctx.moveTo(x,y);
        ctx.quadraticCurveTo(x+1,y-h*.65,x+bend,y-h);
        ctx.stroke();
        if (h<60 || night) continue;
        ctx.strokeStyle=shade>.5 ? '#ffd580' : '#d6a856';
        ctx.beginPath();
        ctx.moveTo(x+bend,y-h);
        ctx.lineTo(x+bend+6,y-h-9);
        ctx.stroke();
    }
    ctx.globalCompositeOperation='destination-in';
    const roots=ctx.createLinearGradient(0,48,0,image.height);
    roots.addColorStop(0,'#000');
    roots.addColorStop(1,'#0000');
    ctx.fillStyle=roots;
    ctx.fillRect(0,0,image.width,image.height);
    return image;
}

// Browsers without WebGL 2 still use the same three-dimensional tree and
// camera, on a simpler painting of the same hill. Approximate the bark with
// strips, sorting by depth per limb.
export function paintModel(canvas,model,tones,small,changed) {
    const ctx=canvas.getContext('2d');
    const group=new Map();
    for (const leaf of model.leaves) {
        if (!group.has(leaf.owner)) group.set(leaf.owner,[]);
        group.get(leaf.owner).push(leaf);
    }
    const random=sequence(1871);
    const grass=Array.from({length:6},()=>clump(random,false)), dark=clump(random,true);
    const tufts=Array.from({length:1800},()=>{
        const a=random()*turn, r=160+2410*random()**.56, x=Math.cos(a)*r, z=Math.sin(a)*r;
        const size=(.63+.49*random())*(.28+.72*fade(r,140,440))*(1-.70*fade(r,2250,2960));
        return {x,z,y:ground(x,z),size,image:grass[Math.floor(random()*grass.length)]};
    });
    const lightFrom=sunlight();
    const clouds=new Image();
    clouds.onload=changed;
    clouds.src=new URL(small ? '../img/clouds-small.webp' : '../img/clouds.webp',import.meta.url);
    let ratio=1, stars;
    // The hill doesn't narrow with the crown on a tall screen.
    const place=(lens,{x,y,z})=>lens.project({x:x/lens.radial,y,z:z/lens.radial});

    function hill(lens,width,height,night) {
        const level=lens.oy+horizon*lens.reach*lens.scale;
        if (night) {
            if (!stars) stars=sky(width,height,ratio);
            // The stars turn with the land. Every other copy is reversed, so
            // that the edges meet.
            const slide=((lens.yaw*lens.reach*lens.scale)%(2*width)+2*width)%(2*width);
            for (const [x,way] of [[slide-2*width,1],[slide-width,-1],[slide,1]]) {
                ctx.save();
                ctx.translate(way<0 ? x+width : x,0);
                ctx.scale(way,1);
                ctx.drawImage(stars,0,0,width+(way<0 ? 0 : 0.5),height);
                ctx.restore();
            }
        } else {
            const air=ctx.createLinearGradient(0,level,0,level-height);
            for (const [at,color] of [[0,'#ffad66'],[0.2,'#d6bdb8'],[0.6,'#4f73ad'],[1,'#37517f']]) air.addColorStop(at,color);
            ctx.fillStyle=air;
            ctx.fillRect(0,0,width,height);
            // The same sky as in the other renderer, a strip at a time.
            const {naturalWidth:w,naturalHeight:h}=clouds, step=Math.ceil(width/90);
            for (let x=0;x<width && clouds.complete && w;x+=step) {
                const sky=overhead(lens,x+step/2), {tall}=sky, above=sky.level-top*tall;
                const wide=Math.max(1,step*sky.wide*w), from=clamp(sky.at*w-wide/2,0,w-wide);
                ctx.drawImage(clouds,from,0,wide,h,x,above,step+0.5,(top-bottom)*tall);
                // Close to the crown the view can reach above the picture.
                if (above>0) ctx.drawImage(clouds,from,0,wide,2,x,0,step+0.5,above+1);
                // Some ridges dip below the last row. Extend its color down
                // behind them, just as the WebGL texture does at the edge.
                const below=sky.level-bottom*tall;
                if (below<height) ctx.drawImage(clouds,from,h-1,wide,1,x,below-.5,step+.5,height-below+1);
            }
        }
        // Paint the distant ridges through the haze, then the near hill.
        const field=ctx.createLinearGradient(0,level-20*lens.scale,0,level+620*lens.scale);
        for (const [at,color] of night ? [[0,'#15262f'],[0.3,'#142029'],[1,'#0b141b']] :
            [[0,'#ab985c'],[0.17,'#7d7e44'],[0.32,'#565e2d'],[1,'#333b1a']]) field.addColorStop(at,color);
        for (const [reach,color] of [[450000,'#9492a0'],[220000,'#88868c'],[110000,'#7a7a71'],[70000,'#848369'],
            [40000,'#777751'],[15000,'#8b864e'],[6000,field]]) {
            ctx.beginPath();
            ctx.moveTo(0,height);
            for (let i=0;i<=90;i++) {
                const x=width*i/90, a=Math.atan((x-lens.ox)/(lens.scale*lens.reach))-lens.yaw;
                const spot={x:Math.sin(a)*reach,z:-Math.cos(a)*reach};
                ctx.lineTo(x,place(lens,{...spot,y:ground(spot.x,spot.z)}).y);
            }
            ctx.lineTo(width,height);
            ctx.fillStyle=night ? field : color;
            ctx.fill();
        }
        // The tree's shadow, lying away from the evening light.
        ctx.beginPath();
        for (let i=0;i<40;i++) {
            const a=i/40*turn, along=toward(sun.bearing+180,2200+2200*Math.cos(a)), across=toward(sun.bearing+270,690*Math.sin(a));
            const spot={x:along.x+across.x,z:along.z+across.z};
            const p=place(lens,{...spot,y:ground(spot.x,spot.z)});
            ctx.lineTo(p.x,p.y);
        }
        ctx.fillStyle=night ? '#0000' : '#2f331a30';
        ctx.fill();
    }
    // Grass on one side of the trunk, from the back forward.
    function yard(lens,width,height,night,front,calm) {
        const things=tufts.map(t=>({t,p:place(lens,t)}))
            .filter(({p})=>(p.depth>170)===front && p.range>60 && p.y>0 && p.x>-160 && p.x<width+160 && p.y<height+180)
            .sort((a,b)=>a.p.depth-b.p.depth);
        ctx.save();
        // Project the eastward lean of the stems as the view turns.
        const slant=.31*(1-Math.cos(lens.yaw-opening*turn/360));
        ctx.transform(1,0,slant,1,0,0);
        ctx.globalAlpha=.82-.76*Math.max(calm,lens.near);
        for (const {t,p} of things) {
            const k=Math.min(1.8,lens.scale*p.perspective);
            ctx.drawImage(night ? dark : t.image,p.x-slant*p.y-84*k,p.y-84*k*t.size,168*k,84*k*t.size);
        }
        ctx.restore();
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
        const c=Math.cos(lens.yaw), s=Math.sin(lens.yaw);
        const across=(lightFrom.x*c-lightFrom.z*s)*Math.sign(normals[0].x);
        const face=lightFrom.x*s+lightFrom.z*c;
        for (let n=0;n<strips;n++) {
            const f=n/strips*2-1;
            const front=Math.sqrt(1-f*f), lit=Math.max(0,across*f+face*front);
            const shade=24+20*front+6*Math.sin(n*2.4);
            ctx.fillStyle=neon ? 'hsl('+(201+n%5*3)+' 86% '+shade*light(part)+'%)' :
                tint(part.main ? 33 : 26,(part.main ? 46 : 24)+28*lit,shade*.74+29*lit,light(part));
            ctx.beginPath();
            for (let side=0;side<=1;side++) {
                for (let j=0;j<points.length;j++) {
                    const i=side ? points.length-1-j : j;
                    const offset=f+side*2.06/strips+0.055*Math.sin(i*.63)+.035*Math.sin(i*.32+(n+side)*1.4);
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
        draw(lens,width,height,level,neon,calm=0) {
            ctx.clearRect(0,0,width,height);
            hill(lens,width,height,neon);
            yard(lens,width,height,neon,false,calm);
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
            ctx.globalAlpha=1;
            yard(lens,width,height,neon,true,calm);
        }
    };
}
