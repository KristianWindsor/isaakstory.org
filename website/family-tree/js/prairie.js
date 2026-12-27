import {
    BufferGeometry, DataTexture, DepthTexture, DoubleSide, Float32BufferAttribute, Group, InstancedBufferAttribute,
    InstancedBufferGeometry, LessEqualCompare, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, OrthographicCamera,
    Points, RedFormat, RepeatWrapping, ShaderMaterial, Sphere, Texture, UnsignedIntType, Vector2, Vector3, WebGLRenderTarget
} from '../../eureka/vendor/three-0.188.0.min.js';
import {fade, sequence, turn} from './layout.js';
import {around, height, meter, opening, radii, shores, sunlight, swell, toward} from './place.js';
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

// One tuft shared across the hill. Three arching leaves, three low blades and a
// taller stem with a tapered head. Width faces the eye, lean turns with the tuft.
function tuft() {
    const random=sequence(33), position=[], blade=[], indices=[];
    for (let i=0;i<7;i++) {
        const a=i*2.4+random(), x=Math.cos(a), z=Math.sin(a);
        const r=0.3+random()*.7, lean=i===6 ? .12 : .18+.32*random();
        const tall=i===6 ? 1.16 : i<3 ? .72+.25*random() : .58;
        const start=position.length/3;
        function row(t,width,seed=0) {
            const bend=t*t*lean;
            for (const side of width ? [-width,width] : [0]) {
                position.push(x*r,t*tall,z*r);
                blade.push(x*bend,z*bend,side,seed);
            }
        }
        row(0,i===6 ? .55 : 1.8);
        if (i===6) {
            row(.77,.43);
            row(.88,1.16,1);
            row(1,0,.8);
        } else {
            if (i<3) row(.55,1.14);
            row(1,0);
        }
        for (let j=start;j<position.length/3-2;j++) indices.push(j,j+1,j+2);
    }
    return {position,blade,indices};
}
// Tufts are shuffled, so drawing fewer thins the whole hill evenly. Keep
// the roots clear and let the far edge merge into the shorter ground cover.
function grasses(material,count) {
    // Split the outer ring so the camera can skip the blades outside the view.
    const random=sequence(1871), rings=[8,16].map(n=>Array.from({length:n},()=>({place:[],look:[]})));
    for (let i=0;i<count;i++) {
        const a=random()*turn, r=120+random()**0.53*2860, x=Math.cos(a)*r, z=Math.sin(a)*r;
        const patch=Math.sin(x*0.0047+2*Math.sin(z*0.0021))+Math.sin(z*0.0059+x*0.0013+1.7);
        const tall=(42+24*random()+6*patch)*(.18+.82*fade(r,125,440))*(1-.87*fade(r,2320,3000));
        const ring=rings[r<1550 ? 0 : 1], w=ring[Math.floor(a/turn*ring.length)];
        w.place.push(x,height(x,z)-3,z,tall);
        w.look.push(random(),random()*turn,14+14*random(),patch);
    }
    const {position,blade,indices}=tuft();
    return rings.flat().map(({place,look})=>{
        const g=new InstancedBufferGeometry();
        g.setAttribute('position',new Float32BufferAttribute(position,3));
        g.setAttribute('blade',new Float32BufferAttribute(blade,4));
        g.setIndex(indices);
        g.setAttribute('place',new InstancedBufferAttribute(Float32Array.from(place),4));
        g.setAttribute('look',new InstancedBufferAttribute(Float32Array.from(look),4));
        const total=place.length/4, center=new Vector3(), p=new Vector3();
        for (let i=0;i<total;i++) center.add(p.fromArray(place,i*4));
        center.divideScalar(total);
        let reach=0;
        for (let i=0;i<total;i++) reach=Math.max(reach,p.fromArray(place,i*4).distanceTo(center));
        g.boundingSphere=new Sphere(center,reach+140);
        g.instanceCount=total;
        const mesh=new Mesh(g,material);
        mesh.userData.total=total;
        return mesh;
    });
}

// A few seeds above the grass. Each travels a short way with the wind,
// fading in and out within its own patch so none has to wrap across the view.
function drifting(material) {
    const random=sequence(1952), position=[], seed=[];
    for (let i=0;i<96;i++) {
        const a=random()*turn, r=350+1900*random();
        const x=r*Math.cos(a), z=r*Math.sin(a);
        position.push(x,height(x,z)+58+random()**2*204,z);
        seed.push(random(),random(),random());
    }
    const points=new Points(geometry({position:[position,3],seed:[seed,3]}),material);
    points.frustumCulled=false;
    return points;
}

// One wind across the stalks and the short grass underneath. Wind.x is time
// in seconds, wind.y the strength of the moving ripples.
const east=toward(90,1);
const breeze=`
    uniform vec2 wind;
    const vec2 east=vec2(${east.x.toFixed(5)},${east.z.toFixed(5)});
    float wave(vec2 p){
        float along=dot(p,east);
        float roll=sin(.007*along+.9*sin(p.y*.005)-wind.x*.91);
        float ripple=sin(.017*along-.006*p.y+roll-wind.x*1.76);
        return (.7*roll+.3*ripple)*wind.y;
    }`;

const lit=`
    // Low, warm light from under the clouds and a broad glow from the whole
    // sky. After dark, faint moonlight and the tree's own glow around it.
    vec3 light(vec3 color,vec3 n,float open,vec3 world){
        float s=max(0.,dot(n,sun))*open;
        vec3 day=color*(vec3(.43,.50,.60)+n.y*vec3(.09,.10,.12)+s*vec3(1.18,.75,.31));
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
        blur:{value:0}, cloudy:{value:0}, drift:{value:0}, quiet:{value:0}
    };
    uniforms.clouds={value:picture(small ? 'clouds-small.webp' : 'clouds.webp',()=>{uniforms.cloudy.value=1; changed();})};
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
            if (night<.5) color+=radiance(at);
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
        ${breeze}
        uniform sampler2D lakes;
        varying float hollow;
        void main(){
            vec2 p=world.xz;
            float r=length(p), d=distance(cameraPosition,world);
            vec4 broad=texture2D(grain,p/9100.), mid=texture2D(grain,p/1500.+.31), fine=texture2D(grain,p/330.);
            float close=1.-smoothstep(4000.,14000.,d);
            float thatch=mix(.5,fine.b*.55+fine.g*.45,close);
            // Dense blades shade their own roots. The tops catch light as
            // the wind combs them over, even beyond the last standing stalks.
            float tips=.40+.68*(mid.g-.5)+.94*(thatch-.5)+.6*(broad.r-.5)+.17*wave(p)*close;
            vec3 color=mix(vec3(.095,.142,.066),vec3(.44,.49,.205),clamp(tips,0.,1.));
            // Farther off, sweeps of straw and green follow the hollows.
            vec4 sweep=texture2D(grain,p.yx/52000.+.17), wide=texture2D(grain,p/210000.+.53);
            float far=smoothstep(2200.,9000.,r);
            vec3 plain=mix(vec3(.35,.435,.25),vec3(.72,.645,.38),clamp(sweep.r*.8+wide.g*.6-.2,0.,1.));
            plain=mix(plain,vec3(.25,.38,.20),smoothstep(.0,1.1,hollow+1.5*(sweep.g-.42)+.8*(broad.a-.5))*.72);
            plain*=.90+.19*mid.g+.18*(broad.g-.5)+.25*(mid.b-.5)*(1.-smoothstep(12000.,60000.,d));
            // From here on some of the ground is unrolled around the trunk, by
            // bearing and by the logarithm of the distance.
            float turned=atan(p.x,-p.y)*.1591549, t=turned;
            if (fwidth(turned)>.4) t=fract(turned+1.);
            vec2 around=vec2(t,log(max(r,1.)));
            // Tussocks, drawn out sideways because the eye is low. Whole repeats
            // close the circle.
            float tussock=texture2D(grain,around*vec2(37.,17.)).b*.6+texture2D(grain,around*vec2(13.,5.)+.4).b*.4;
            plain*=1.+.75*(tussock-.5)*(1.-smoothstep(20000.,90000.,d));
            color=mix(color,plain,far);
            float water=smoothstep(.35,.6,texture2D(lakes,vec2(t+${(opening/360).toFixed(5)},log(max(r,${shores[0]*meter}.)/${shores[0]*meter}.)/${Math.log(shores[1]/shores[0]).toFixed(5)})).r);
            water*=step(${shores[0]*meter}.,r);
            vec3 n=normalize(N);
            n=normalize(n+vec3(mid.a-.5,0.,mid.g-.5)*.20*close+vec3(fine.g-.5,0.,fine.b-.5)*.34*close);
            float open=d<9000. ? sunlit(world,.0011) : 1.;
            // The same eastward wind carries broad shadows over distant hills.
            float cover=texture2D(grain,(p-east*wind.x*360.)/240000.+.71).r;
            open*=1.-.94*smoothstep(.38,.62,cover*.8+sweep.r*.2)*smoothstep(3000.,18000.,r);
            // Worn earth and fallen leaves under the crown.
            float worn=exp(-r*r/60000.);
            color=mix(color,vec3(.36,.27,.165)*(.8+.5*thatch),worn*.7);
            float leaf=step(.80,fine.b)*step(.52,mid.b)*(1.-smoothstep(250.,900.,r))*close;
            color=mix(color,vec3(.83,.60,.20),leaf*.5);
            // Upright grass catches more of a low sun than bare ground would.
            color=light(color,normalize(n+sun*.46),open,world);
            float west=max(0.,dot(normalize(world-cameraPosition),sun));
            color+=vec3(.31,.15,.035)*pow(west,30.)*far*(1.-night);
            if (water>0.) {
                vec2 at=aloft(world-cameraPosition);
                color=mix(color,skyward(vec2(at.x,.05+.05*mid.r),3.5)*mix(1.02,.8,night),water);
            }
            gl_FragColor=vec4(misted(color,cameraPosition,world),1.);
        }`);

    const grass=material(`
        ${air}${shade}${breeze}
        attribute vec4 place,blade,look;
        uniform float pixel,quiet;
        varying vec3 dye;
        void main(){
            float c=cos(look.y), s=sin(look.y), t=position.y, tall=place.w;
            vec3 root=place.xyz;
            mat2 turn=mat2(c,s,-s,c);
            vec3 p=root;
            float gust=wave(root.xz);
            float bend=.30+.13*look.x+.25*gust+.055*sin(look.y+wind.x*2.3)*wind.y;
            // Bow toward the east without uprooting the blades. A taller
            // stalk gives more to the wind, lowering the tip as it bends.
            p.xz+=turn*(position.xz*look.z+blade.xy*tall)+east*tall*t*t*bend;
            p.y+=t*tall*(1.-.41*t*t*bend*bend);
            vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
            // Never thinner than a pixel, or distant blades would sparkle.
            float d=distance(cameraPosition,p);
            p+=right*sign(blade.z)*max(abs(blade.z),.54*pixel*d);
            world=p;
            N=vec3(0.,1.,0.);
            float ripe=smoothstep(.1,.95,look.x+.12*look.w);
            vec3 green=mix(vec3(.24,.32,.115),vec3(.54,.50,.225),ripe);
            vec3 stem=mix(vec3(.16,.21,.088),green,min(t*1.1,1.));
            // One filtered shadow sample per vertex. Neighboring stalks
            // soften the edge without extra taps.
            vec3 shadow=(fromSun*vec4(root+vec3(0.,tall*.67,0.),1.)).xyz;
            float open=abs(shadow.x-.5)>.5 ? 1. : texture(shadows,shadow-vec3(0.,0.,.0011));
            float through=pow(max(0.,dot(normalize(p-cameraPosition),sun)),2.);
            float glint=open*t*(.82+.09*look.w+.27*gust+.26*through);
            vec3 day=stem*(vec3(.52,.60,.63)+glint*vec3(1.05,.76,.34));
            vec3 seed=mix(vec3(.40,.38,.21),vec3(1.,.77,.39),open);
            day=mix(day,seed*(.60+.51*ripe+.14*through+.14*gust),blade.w);
            // Let the meadow fall out of focus behind a close family.
            day=mix(day,vec3(.22,.25,.135),quiet*.73);
            float glow=exp(-dot(root.xz,root.xz)/420000.);
            vec3 dark=mix(vec3(.10,.145,.19),vec3(.19,.24,.26),t)*(.6+.5*look.x)+glow*t*vec3(.02,.15,.26);
            dye=mix(day,dark,night);
            gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,`
        varying vec3 dye;
        void main(){gl_FragColor=vec4(dye,1.);}`,{side:DoubleSide});

    const seeds=drifting(material(`
        ${breeze}
        attribute vec3 seed;
        uniform float pixel,quiet;
        varying float gleam;
        void main(){
            float t=fract(wind.x*(.033+seed.y*.02)+seed.x);
            vec3 p=position;
            p.xz+=east*(t-.5)*(260.+seed.z*190.);
            p.y+=sin(t*8.+seed.z*6.)*14.+t*46.;
            float d=distance(p,cameraPosition);
            gleam=wind.y*(1.-quiet)*smoothstep(600.,1650.,d)*sin(t*3.14159)*(.32+.50*seed.y);
            gl_PointSize=clamp((7.+9.*seed.z)/(pixel*d),3.,22.);
            gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,`
        varying float gleam;
        void main(){
            vec2 p=gl_PointCoord-.5;
            float light=exp(-dot(p,p)*22.);
            gl_FragColor=vec4(1.,.86,.53,gleam*(.32*light+.68*smoothstep(.45,.94,light)));
        }`,{transparent:true,depthWrite:false}));
    const group=new Group();
    const cover=new Mesh(geometry({position:[[-1,-1,0,3,-1,0,-1,3,0],3]}),heavens);
    cover.renderOrder=10;
    const field=new Mesh(land(small ? 2 : 1),ground);
    cover.frustumCulled=field.frustumCulled=false;
    const blades=grasses(grass,small ? 18000 : 23500);
    group.add(cover,field,...blades,seeds);

    return {
        group, uniforms,
        blow(seconds,strength) {
            uniforms.wind.value.set(seconds,strength);
            // The sun and horizon stay fixed as the upper clouds shift by
            // a fraction of a degree. Bound the drift across repeated visits.
            uniforms.drift.value=.0024*Math.sin(seconds*.022);
        },
        settle(neon,quiet) {
            uniforms.quiet.value=quiet;
            seeds.visible=!neon && quiet<1;
        },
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
