import {
    BufferGeometry, DataTexture, DepthTexture, DoubleSide, Float32BufferAttribute, Group, InstancedBufferAttribute,
    InstancedBufferGeometry, LessEqualCompare, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, OrthographicCamera,
    RedFormat, RepeatWrapping, ShaderMaterial, Sphere, Texture, UnsignedIntType, Vector2, Vector3, WebGLRenderTarget
} from '../../eureka/vendor/three-0.188.0.min.js';
import {clamp, sequence, turn} from './layout.js';
import {around, height, meter, opening, radii, shores, sunlight, swell} from './place.js';
import {air, shade} from './air.js';

// Three octaves of tiling noise in one texture: broad, medium and fine, with
// the broad field again in alpha at another offset.
function noise() {
    const size=256, random=sequence(2718);
    const layer=cells=>{
        const table=Float32Array.from({length:cells*cells},()=>random());
        return (x,y)=>{
            const u=x/size*cells, v=y/size*cells, i=Math.floor(u), j=Math.floor(v);
            const s=(u-i)**2*(3-2*(u-i)), t=(v-j)**2*(3-2*(v-j));
            const at=(a,b)=>table[(b%cells)*cells+a%cells];
            return (at(i,j)*(1-s)+at(i+1,j)*s)*(1-t)+(at(i,j+1)*(1-s)+at(i+1,j+1)*s)*t;
        };
    };
    const layers=[8,16,32,64,128,256].map(layer);
    const texels=new Uint8Array(size*size*4);
    for (let y=0;y<size;y++) {
        for (let x=0;x<size;x++) {
            const [a,b,c,d,e,f]=layers.map(read=>read(x,y)), i=(y*size+x)*4;
            texels[i]=255*(a*0.55+b*0.28+c*0.17);
            texels[i+1]=255*(c*0.5+d*0.32+e*0.18);
            texels[i+2]=255*(e*0.5+f*0.5);
            texels[i+3]=255*(b*0.5+c*0.3+d*0.2);
        }
    }
    const texture=new DataTexture(texels,size,size);
    texture.wrapS=texture.wrapT=RepeatWrapping;
    texture.generateMipmaps=true;
    texture.minFilter=LinearMipmapLinearFilter;
    texture.magFilter=LinearFilter;
    texture.anisotropy=8;
    texture.needsUpdate=true;
    return texture;
}

function geometry(attributes,indices) {
    const g=new BufferGeometry();
    for (const [name,[values,size]] of Object.entries(attributes)) g.setAttribute(name,new Float32BufferAttribute(values,size));
    if (indices) g.setIndex(indices);
    return g;
}

// The surveyed rings, with a few more by the roots. The slope that lowers the
// horizon is left out of the shading. `low` tells hollows, where the grass stays
// green, from rises.
function land(step) {
    const positions=[], normals=[], hollows=[], indices=[], n=around/step;
    const rings=[0,0.6,1.2,1.8,2.4,3,4,5,6,7.5,...radii.filter(r=>r>8)].map(r=>r*meter);
    for (const [i,r] of rings.entries()) {
        const e=Math.max(60,((rings[i+1] ?? r)-(rings[i-1] ?? 0))/2);
        for (let j=0;j<=n;j++) {
            const a=(j*step/around*360-opening+90)*Math.PI/180, x=-Math.cos(a)*r, z=-Math.sin(a)*r;
            positions.push(x,height(x,z),z);
            const v=new Vector3(swell(x-e,z)-swell(x+e,z),2*e,swell(x,z-e)-swell(x,z+e)).normalize();
            normals.push(v.x,v.y,v.z);
            const w=30*meter+r*0.06, rim=swell(x-w,z)+swell(x+w,z)+swell(x,z-w)+swell(x,z+w);
            hollows.push((rim/4-swell(x,z))/(w*0.022));
            if (!i || !j) continue;
            const b=i*(n+1)+j, c=b-n-1;
            indices.push(c-1,c,b,b,b-1,c-1);
        }
    }
    return geometry({position:[positions,3],normal:[normals,3],low:[hollows,1]},indices);
}

// One triangle per blade, seven to a tuft, always turned edge-out to the eye.
// Tufts are shuffled, so drawing fewer thins the whole hill evenly.
function tuft() {
    const random=sequence(33), position=[], blade=[];
    for (let i=0;i<7;i++) {
        const a=i*2.4+random(), r=Math.sqrt((i+0.4)/7), x=Math.cos(a)*r, z=Math.sin(a)*r;
        const lean=[x*0.45+(random()-0.5)*0.5,z*0.45+(random()-0.5)*0.5], tall=0.62+0.38*random();
        for (const [side,t] of [[-1,0],[1,0],[0,1]]) {
            position.push(x,t*tall,z);
            blade.push(lean[0]*t,lean[1]*t,side);
        }
    }
    return {position,blade};
}
function grasses(material,count) {
    const random=sequence(1871), wedges=Array.from({length:12},()=>({place:[],look:[]}));
    for (let i=0;i<count*3 && count>0;i++) {
        const a=random()*turn, r=110+random()**0.56*5200, x=Math.cos(a)*r, z=Math.sin(a)*r;
        const patch=Math.sin(x*0.0047+2*Math.sin(z*0.0021))+Math.sin(z*0.0059+x*0.0013+1.7);
        if (random()>0.72+0.2*patch) continue;
        const tall=(17+15*random()+5*patch)*clamp(r/420,0.55,1);
        const w=wedges[Math.floor(a/turn*12)%12];
        w.place.push(x,height(x,z)-1.5,z,tall);
        w.look.push(random(),random()*turn,0.95+0.6*random());
        if (--count<=0) break;
    }
    const {position,blade}=tuft();
    return wedges.filter(w=>w.place.length).map(({place,look})=>{
        const g=new InstancedBufferGeometry();
        g.setAttribute('position',new Float32BufferAttribute(position,3));
        g.setAttribute('blade',new Float32BufferAttribute(blade,3));
        g.setAttribute('place',new InstancedBufferAttribute(Float32Array.from(place),4));
        g.setAttribute('look',new InstancedBufferAttribute(Float32Array.from(look),3));
        const total=place.length/4, center=new Vector3(), p=new Vector3();
        for (let i=0;i<total;i++) center.add(p.fromArray(place,i*4));
        center.divideScalar(total);
        let reach=0;
        for (let i=0;i<total;i++) reach=Math.max(reach,p.fromArray(place,i*4).distanceTo(center));
        g.boundingSphere=new Sphere(center,reach+80);
        g.instanceCount=total;
        const mesh=new Mesh(g,material);
        mesh.userData.total=total;
        return mesh;
    });
}

const lit=`
    // Low, warm light from under the clouds and a broad glow from the whole
    // sky. After dark, faint moonlight and the tree's own glow around it.
    vec3 light(vec3 color,vec3 n,float open,vec3 world){
        float s=max(0.,dot(n,sun))*open;
        vec3 day=color*(vec3(.60,.61,.63)+n.y*vec3(.10,.10,.09)+s*vec3(1.05,.80,.42));
        float gray=dot(color,vec3(.3,.55,.15));
        float glow=exp(-dot(world.xz,world.xz)/420000.);
        vec3 dark=mix(vec3(gray),color,.35)*(vec3(.105,.155,.215)+max(0.,n.y)*vec3(.03,.05,.07)+glow*vec3(.02,.24,.40));
        return mix(day,dark,night);
    }`;

// A picture for a shader, black until it has loaded.
function picture(url,ready) {
    const texture=new Texture(), image=new Image();
    texture.flipY=false;
    texture.wrapS=RepeatWrapping;
    texture.minFilter=LinearMipmapLinearFilter;
    image.onload=()=>{
        texture.image=image;
        texture.needsUpdate=true;
        ready();
    };
    image.src=new URL('../img/'+url,import.meta.url);
    return texture;
}

export function prairie(renderer,small,changed) {
    const {x,y,z}=sunlight(), light=new Vector3(x,y,z);
    const width=small ? 1024 : 2048;
    const depth=new DepthTexture(width,width,UnsignedIntType);
    depth.compareFunction=LessEqualCompare;
    depth.magFilter=depth.minFilter=LinearFilter;
    const map=new WebGLRenderTarget(width,width,{depthTexture:depth,format:RedFormat,generateMipmaps:false});
    // Look down the sunlight at the tree and the ground its shadow crosses.
    const eye=new OrthographicCamera(-1700,1700,1250,-1100,100,16000);
    eye.position.copy(light).multiplyScalar(8000);
    eye.lookAt(0,0,0);
    eye.updateMatrixWorld();
    const fromSun=new Matrix4().set(0.5,0,0,0.5, 0,0.5,0,0.5, 0,0,0.5,0.5, 0,0,0,1)
        .multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse);
    const uniforms={
        sun:{value:light}, night:{value:0}, shadows:{value:depth}, fromSun:{value:fromSun}, soft:{value:2/width},
        grain:{value:noise()}, wind:{value:new Vector2()}, pixel:{value:1},
        blur:{value:0}, cloudy:{value:0}
    };
    const large=!small && renderer.capabilities.maxTextureSize>=12288;
    uniforms.clouds={value:picture(large ? 'clouds.webp' : 'clouds-small.webp',()=>{uniforms.cloudy.value=1; changed();})};
    uniforms.lakes={value:picture('lakes.webp',changed)};
    const material=(vertexShader,fragmentShader,more={})=>new ShaderMaterial({uniforms,
        vertexShader:'varying vec3 world,N;\n'+vertexShader,
        fragmentShader:'varying vec3 world,N;\nuniform sampler2D grain;\n'+air+shade+lit+fragmentShader,...more});

    const heavens=material(`
        void main(){
            // One triangle over the whole view, at the far plane.
            vec2 p=vec2(position.x,position.y);
            vec4 far=inverse(projectionMatrix)*vec4(p,1.,1.);
            world=(inverse(viewMatrix)*vec4(far.xyz/far.w,0.)).xyz;
            N=vec3(0.);
            gl_Position=vec4(p,1.,1.);
        }`,`
        void main(){
            vec2 at=aloft(world);
            vec3 color=skyward(at,blur);
            if (night>.5) {
                vec2 grid=vec2(at.x*2400.,at.y*459.), cell=floor(grid);
                float h=fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.5453);
                vec2 spot=.5+.3*(vec2(fract(h*57.),fract(h*131.))-.5)*2.;
                float star=(1.-smoothstep(0.,.07+.09*pow(fract(h*17.),3.),length((fract(grid)-spot)*vec2(1.,.86))))*step(.87,h);
                color+=star*(.22+.78*pow(fract(h*311.),5.))*smoothstep(.007,.06,at.y)*mix(vec3(.62,.83,.93),vec3(.95,.83,.63),step(.83,fract(h*71.)));
            }
            gl_FragColor=vec4(color+(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.,1.);
        }`,{depthWrite:false});

    const ground=material(`
        attribute float low;
        varying float hollow;
        void main(){
            world=position;
            N=normal;
            hollow=low;
            gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
        }`,`
        uniform sampler2D lakes;
        varying float hollow;
        void main(){
            vec2 p=world.xz;
            float r=length(p), d=distance(cameraPosition,world);
            vec4 broad=texture2D(grain,p/9100.), mid=texture2D(grain,p/1500.+.31), fine=texture2D(grain,p/330.);
            float close=1.-smoothstep(4000.,14000.,d);
            float thatch=mix(.5,fine.b*.55+fine.g*.45,close);
            // Ripe seed heads over grass that is green again after rain.
            vec3 color=mix(vec3(.470,.400,.165),vec3(.900,.690,.350),clamp(.18+.74*mid.g+.9*(thatch-.5)+.5*(broad.r-.5),0.,1.));
            color=mix(color,vec3(.420,.470,.160),smoothstep(.54,.80,mid.a*.6+broad.a*.4)*.55);
            // Farther off, sweeps of straw, russet and green follow the hollows.
            vec4 sweep=texture2D(grain,p.yx/52000.+.17), wide=texture2D(grain,p/210000.+.53);
            float far=smoothstep(3000.,14000.,r);
            vec3 plain=mix(vec3(.735,.560,.275),vec3(.905,.735,.400),clamp(sweep.r*.8+wide.g*.6-.2,0.,1.));
            plain=mix(plain,vec3(.640,.400,.215),smoothstep(.52,.74,sweep.a*.6+broad.r*.4)*.55);
            plain=mix(plain,vec3(.430,.500,.175),smoothstep(.0,1.1,hollow+1.5*(sweep.g-.42)+.8*(broad.a-.5))*.72);
            plain*=.82+.30*mid.g+.26*(broad.g-.5)+.40*(mid.b-.5)*(1.-smoothstep(12000.,60000.,d));
            // Tussocks, drawn out sideways because the eye is low.
            vec2 across=vec2(dot(p,vec2(viewMatrix[0][0],viewMatrix[2][0])),length(p-cameraPosition.xz));
            float tussock=texture2D(grain,across*vec2(1./2600.,1./900.)).b*.6+texture2D(grain,across*vec2(1./7800.,1./4200.)+.4).b*.4;
            plain*=1.+.75*(tussock-.5)*(1.-smoothstep(20000.,90000.,d));
            color=mix(color,plain,far);
            // Unrolled by bearing and distance.
            float turned=atan(p.x,-p.y)*.1591549, t=turned;
            if (fwidth(turned)>.4) t=fract(turned+1.);
            float water=smoothstep(.35,.6,texture2D(lakes,vec2(t+${(opening/360).toFixed(5)},log(max(r,${shores[0]*meter}.)/${shores[0]*meter}.)/${Math.log(shores[1]/shores[0]).toFixed(5)})).r);
            water*=step(${shores[0]*meter}.,r);
            vec3 n=normalize(N);
            n=normalize(n+vec3(mid.a-.5,0.,mid.g-.5)*.20*close+vec3(fine.g-.5,0.,fine.b-.5)*.34*close);
            float open=d<9000. ? sunlit(world,.0011) : 1.;
            // The clouds lay broad shadows over the plain.
            open*=1.-.80*smoothstep(.50,.62,texture2D(grain,p/330000.+.71).r*.75+sweep.r*.25)*smoothstep(9000.,30000.,r);
            // Worn earth and fallen leaves under the crown.
            float worn=exp(-r*r/60000.);
            color=mix(color,vec3(.36,.27,.165)*(.8+.5*thatch),worn*.7);
            float leaf=step(.80,fine.b)*step(.52,mid.b)*(1.-smoothstep(250.,900.,r))*close;
            color=mix(color,vec3(.83,.60,.20),leaf*.5);
            // Upright grass catches more of a low sun than bare ground would.
            color=light(color,normalize(n+sun*.42),open,world);
            if (water>0.) {
                vec2 at=aloft(world-cameraPosition);
                color=mix(color,skyward(vec2(at.x,.05+.05*mid.r),3.5)*mix(1.02,.8,night),water);
            }
            gl_FragColor=vec4(misted(color,cameraPosition,world),1.);
        }`);

    const grass=material(`
        uniform sampler2D grain;
        ${air}${shade}
        attribute vec3 blade,look;
        attribute vec4 place;
        uniform vec2 wind;
        uniform float pixel;
        varying vec3 dye;
        void main(){
            float c=cos(look.y), s=sin(look.y), t=position.y, tall=place.w;
            vec3 root=place.xyz;
            vec3 p=root+vec3((position.x*c-position.z*s)*13.*look.z,t*tall,(position.x*s+position.z*c)*13.*look.z);
            p.xz+=vec2(blade.x*c-blade.y*s,blade.x*s+blade.y*c)*tall*.75;
            // One slow gust travels over the hill with a smaller flutter in it.
            float gust=sin(root.x*.0021+root.z*.0013-wind.x*1.05)*.6+sin(root.x*.011-root.z*.007-wind.x*2.7+look.x*2.)*.4;
            p.xz+=vec2(.86,.5)*t*tall*(.10+.20*gust)*wind.y;
            vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
            // Never thinner than a pixel, or distant blades would sparkle.
            float d=distance(cameraPosition,p);
            p+=right*blade.z*max(1.25+tall*.022,.62*pixel*d);
            world=p;
            N=vec3(0.,1.,0.);
            vec4 broad=texture2D(grain,root.xz/1500.+.31);
            vec3 cured=mix(vec3(.62,.470,.200),vec3(.95,.775,.420),clamp(look.x*.6+broad.g*.5,0.,1.));
            cured=mix(cured,vec3(.56,.56,.20),smoothstep(.52,.80,broad.a*.75+look.x*.2)*.6);
            // Green at the foot, ripe at the tip.
            cured=mix(vec3(.42,.38,.13),cured,.25+.75*t);
            float open=sunlit(root+vec3(0.,tall*.5,0.),.0011);
            float through=pow(max(0.,dot(normalize(p-cameraPosition),sun)),2.);
            vec3 day=cured*(mix(.52,.80,t)+open*mix(.26,.62,t)*vec3(1.,.90,.66)+open*through*t*vec3(.42,.32,.12));
            float glow=exp(-dot(root.xz,root.xz)/420000.);
            vec3 dark=mix(vec3(.10,.145,.19),vec3(.19,.24,.26),t)*(.6+.5*look.x)+glow*t*vec3(.02,.15,.26);
            dye=misted(mix(day,dark,night),cameraPosition,p);
            gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,`
        varying vec3 dye;
        void main(){gl_FragColor=vec4(dye,1.);}`,{side:DoubleSide});

    const group=new Group();
    const cover=new Mesh(geometry({position:[[-1,-1,0,3,-1,0,-1,3,0],3]}),heavens);
    cover.renderOrder=10;
    const field=new Mesh(land(small ? 2 : 1),ground);
    cover.frustumCulled=field.frustumCulled=false;
    const blades=grasses(grass,small ? 24000 : 46000);
    group.add(cover,field,...blades);

    return {
        group, uniforms,
        // Thin the grass on a device that can't keep up.
        thin(share) {
            for (const mesh of blades) mesh.geometry.instanceCount=Math.ceil(mesh.userData.total*share);
        },
        // Redraw the shadow after the tree changes: a new width, another last
        // generation or a single branch.
        bake(scene) {
            group.visible=false;
            uniforms.shadows.value=null;
            renderer.setRenderTarget(map);
            renderer.clear();
            renderer.render(scene,eye);
            renderer.setRenderTarget(null);
            uniforms.shadows.value=depth;
            group.visible=true;
        }
    };
}
