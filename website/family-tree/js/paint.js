import {clamp, sequence, turn, twigWidth} from './layout.js';
import {buildings, height as ground, horizon, landmarks, opening, toward, trees} from './place.js';
import {bottom, overhead, shrink, top} from './air.js';
import {sky} from './sky.js';

// Browsers without WebGL 2 still use the same three-dimensional tree and
// camera, on a simpler painting of the same hill. Approximate the bark with
// strips, sorting by depth per limb.
export function paintModel(canvas,model,tones,changed) {
    const ctx=canvas.getContext('2d');
    const group=new Map();
    for (const leaf of model.leaves) {
        if (!group.has(leaf.owner)) group.set(leaf.owner,[]);
        group.get(leaf.owner).push(leaf);
    }
    const random=sequence(1871), far=[...trees,...buildings,...landmarks].sort((a,b)=>Math.hypot(b.x,b.z)-Math.hypot(a.x,a.z));
    const tufts=Array.from({length:900},()=>{
        const a=random()*turn, r=160+4400*Math.sqrt(random()), x=Math.cos(a)*r, z=Math.sin(a)*r;
        return {x,z,y:ground(x,z),size:24+14*random(),shade:random()};
    });
    const clouds=new Image();
    clouds.onload=changed;
    clouds.src=new URL('../img/sky-small.webp',import.meta.url);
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
            for (const [at,color] of [[0,'#e6d19e'],[0.3,'#b2b2ab'],[1,'#788ca8']]) air.addColorStop(at,color);
            ctx.fillStyle=air;
            ctx.fillRect(0,0,width,height);
            // The same sky as in the other renderer, a strip at a time.
            const k=lens.reach*lens.scale, {naturalWidth:w,naturalHeight:h}=clouds, step=Math.ceil(width/90);
            for (let x=0;x<width && clouds.complete && w;x+=step) {
                const s=(x+step/2-lens.ox)/k, tall=Math.hypot(1,s)*k/shrink;
                const wide=Math.max(1,step/(k*(1+s*s))/turn*shrink*w), above=level-top*tall;
                for (const {at,share,sunset} of overhead(opening+(Math.atan(s)-lens.yaw)/turn*360)) {
                    const from=Math.min(w-wide,at*w);
                    ctx.globalAlpha=share;
                    const row=e=>h*(top-e)/(top-bottom);
                    // From one height to another, showing the picture from there on.
                    const band=(high,low,shown)=>ctx.drawImage(clouds,from,row(high),wide,row(shown)-row(high),
                        x,level-high*tall,step+0.5,(high-low)*tall+0.5);
                    if (sunset) band(top,bottom,bottom);
                    else {
                        // Only the west has the burning strip at the horizon.
                        band(top,0.18,0.18);
                        band(0.18,bottom,0.06);
                    }
                    // Close to the crown the view can reach above the picture.
                    if (above>0) ctx.drawImage(clouds,from,0,wide,2,x,0,step+0.5,above+1);
                }
            }
            ctx.globalAlpha=1;
        }
        // Follow the swells of the horizon across the view.
        ctx.beginPath();
        ctx.moveTo(0,height);
        for (let i=0;i<=90;i++) {
            const x=width*i/90, side=Math.atan((x-lens.ox)/(lens.scale*lens.reach));
            let top=height;
            for (const reach of [6000,15000,40000,70000,110000,220000,450000]) {
                const a=side-lens.yaw, spot={x:Math.sin(a)*reach,z:-Math.cos(a)*reach};
                top=Math.min(top,place(lens,{...spot,y:ground(spot.x,spot.z)}).y);
            }
            ctx.lineTo(x,top);
        }
        ctx.lineTo(width,height);
        const field=ctx.createLinearGradient(0,level-20*lens.scale,0,level+620*lens.scale);
        for (const [at,color] of night ? [[0,'#15262f'],[0.3,'#142029'],[1,'#0b141b']] :
            [[0,'#a9a35f'],[0.05,'#8d9345'],[0.2,'#a18f42'],[1,'#8a7532']]) field.addColorStop(at,color);
        ctx.fillStyle=field;
        ctx.fill();
        const shown=things=>things.map(t=>({t,p:place(lens,t)})).filter(({p})=>p.range>60 && p.x>-90 && p.x<width+90);
        for (const {t,p} of shown(far)) {
            const k=lens.scale*p.perspective, w=t.w*k, h=t.h*k;
            ctx.fillStyle=night ? '#101c22' : t.kind==='tree' ? '#58673a' : '#d9d2c0';
            ctx.beginPath();
            if (t.kind==='tree') ctx.ellipse(p.x,p.y-h*0.5,w*0.55,h*0.5,0,0,turn);
            else if (t.kind==='tower') {
                ctx.ellipse(p.x,p.y-h*0.9,w*0.5,h*0.1,0,0,turn);
                ctx.rect(p.x-w*0.12,p.y-h*0.85,w*0.24,h*0.85);
            } else {
                const eave=t.eave ? t.eave*k : h*0.8, half=w/2*(t.eave ? 1 : 0.8);
                ctx.moveTo(p.x-half,p.y);
                ctx.lineTo(p.x-half,p.y-eave);
                ctx.lineTo(p.x,p.y-h);
                ctx.lineTo(p.x+half,p.y-eave);
                ctx.lineTo(p.x+half,p.y);
            }
            ctx.fill();
        }
        // The tree's shadow, lying away from the evening light.
        ctx.beginPath();
        for (let i=0;i<40;i++) {
            const a=i/40*turn, along=toward(101,2400+1700*Math.cos(a)), across=toward(191,690*Math.sin(a));
            const spot={x:along.x+across.x,z:along.z+across.z};
            const p=place(lens,{...spot,y:ground(spot.x,spot.z)});
            ctx.lineTo(p.x,p.y);
        }
        ctx.fillStyle=night ? '#0000' : '#2f331a30';
        ctx.fill();
    }
    // Grass on one side of the trunk, from the back forward.
    function yard(lens,width,height,night,front) {
        const things=tufts.map(t=>({t,p:place(lens,t)}))
            .filter(({p})=>(p.depth>170)===front && p.range>60 && p.x>-60 && p.x<width+60 && p.y<height+90)
            .sort((a,b)=>a.p.depth-b.p.depth);
        for (const {t,p} of things) {
            const k=lens.scale*p.perspective;
            ctx.strokeStyle=night ? '#22343b' : t.shade>0.6 ? '#d9b35c' : t.shade>0.3 ? '#b08f41' : '#758038';
            ctx.lineWidth=Math.max(0.7,1.5*k);
            ctx.beginPath();
            for (const lean of [-0.5,-0.1,0.35]) {
                ctx.moveTo(p.x+lean*9*k,p.y);
                ctx.lineTo(p.x+lean*22*k,p.y-t.size*k);
            }
            ctx.stroke();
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
