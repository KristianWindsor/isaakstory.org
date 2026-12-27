import {DataTexture, RepeatWrapping, LinearMipmapLinearFilter, LinearFilter} from '../../eureka/vendor/three-0.188.0.min.js';
import {clamp, sequence} from './layout.js';

// Tileable bark relief. Warp the grain before carving long cracks between
// neighboring plates. Bake height and its two derivatives once, off the
// animation path, so the finer relief filters down naturally at a distance.
export function barkTexture() {
    const width=256, height=512;
    const field = new Float32Array(width*height);
    const random=sequence(714);
    const table=Float32Array.from({length:256*256},()=>random());
    const read=(x,y)=>table[(y&255)*256+(x&255)];
    const smooth=t=>t*t*(3-2*t);
    function noise(u,v,w,h) {
        const x=u*w,y=v*h;
        const i=Math.floor(x),j=Math.floor(y),s=smooth(x-i),t=smooth(y-j);
        const a=i&(w-1),b=(i+1)&(w-1),c=j&(h-1),d=(j+1)&(h-1);
        return (read(a,c)*(1-s)+read(b,c)*s)*(1-t)+(read(a,d)*(1-s)+read(b,d)*s)*t;
    }
    function plate(u,v,w,h) {
        const x=u*w,y=v*h;
        let nearest=10,second=10;
        for (let i=Math.floor(x)-1;i<=Math.floor(x)+1;i++) {
            for (let j=Math.floor(y)-1;j<=Math.floor(y)+1;j++) {
                const a=i&(w-1),b=j&(h-1);
                const dx=i+read(a,b)-x,dy=j+read(a+71,b+117)-y;
                const d=dx*dx+dy*dy;
                if (d<nearest) { second=nearest; nearest=d; }
                else if (d<second) second=d;
            }
        }
        return Math.sqrt(second)-Math.sqrt(nearest);
    }
    for (let y=0;y<height;y++) {
        for (let x=0;x<width;x++) {
            const u=x/width, v=y/height;
            // Long winding furrows with finer fibers running along each
            // ridge. Break up the rims so a crack can close and reopen.
            const drift=noise(u,v,4,4)*0.112+noise(u,v,16,8)*0.028+noise(u,v,64,32)*0.009;
            const s=u+drift, t=v+noise(u,v,16,8)*0.032;
            const groove=plate(s,t,16,4), split=plate(s,t,32,8);
            const rim=noise(s,t,32,16), fiber=noise(s,t,128,16);
            const ridge=smooth(Math.min(1,groove*(2.4+4*rim)));
            field[y*width+x]=0.20*noise(s,t,16,4)+0.14*rim+0.13*fiber
                +0.34*ridge+0.13*Math.min(1,split*6)
                +0.08*noise(s,t,128,64)+0.045*random();
        }
    }
    const sample=(x,y)=>field[(y&(height-1))*width+(x&(width-1))];
    const texels=new Uint8Array(width*height*4);
    for (let y=0;y<height;y++) {
        for (let x=0;x<width;x++) {
            const i=(y*width+x)*4;
            texels[i]=255*clamp(sample(x,y),0,1);
            texels[i+1]=255*clamp(0.5+1.4*(sample(x-1,y)-sample(x+1,y)),0,1);
            texels[i+2]=255*clamp(0.5+1.2*(sample(x,y-1)-sample(x,y+1)),0,1);
            texels[i+3]=255;
        }
    }
    const texture=new DataTexture(texels,width,height);
    texture.wrapS=texture.wrapT=RepeatWrapping;
    texture.generateMipmaps=true;
    texture.minFilter=LinearMipmapLinearFilter;
    texture.magFilter=LinearFilter;
    texture.needsUpdate=true;
    return texture;
}
