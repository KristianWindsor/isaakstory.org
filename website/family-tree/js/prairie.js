import {
    BufferGeometry, ConeGeometry, BoxGeometry, CylinderGeometry, DataTexture, DepthTexture, DoubleSide,
    ExtrudeGeometry, Float32BufferAttribute, Group, IcosahedronGeometry, InstancedBufferAttribute, InstancedBufferGeometry,
    InstancedMesh, LessEqualCompare, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, Object3D,
    OrthographicCamera, RedFormat, RepeatWrapping, ShaderMaterial, Shape, Sphere, SphereGeometry, UnsignedIntType, Vector2, Vector3,
    WebGLRenderTarget
} from '../../eureka/vendor/three-0.188.0.min.js';
import {clamp, sequence, turn} from './layout.js';
import {gate, height, lakes, lane, opening, road, spruces, stones, sunlight, swell, toward, town} from './place.js';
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

// Rings widen with distance, so the ground is fine by the roots and coarse at
// the horizon. The slope that lowers the horizon is left out of the shading.
function land() {
    const around=180, steps=78, positions=[], normals=[], indices=[];
    const rings=Array.from({length:steps},(_,i)=>i<34 ? i*i*1.9+i*22 : 0);
    for (let i=34;i<steps;i++) rings[i]=rings[33]*(56000/rings[33])**((i-33)/(steps-34));
    for (const r of rings) {
        const e=20+r*0.02;
        const level=(x,z)=>swell(x,z,0.3);
        for (let j=0;j<=around;j++) {
            const a=j/around*turn, x=Math.cos(a)*r, z=Math.sin(a)*r;
            positions.push(x,height(x,z),z);
            const n=r<60 ? new Vector3(0,1,0) :
                new Vector3(level(x-e,z)-level(x+e,z),2*e,level(x,z-e)-level(x,z+e)).normalize();
            normals.push(n.x,n.y,n.z);
        }
    }
    for (let i=1;i<steps;i++) {
        for (let j=1;j<=around;j++) {
            const b=i*(around+1)+j, a=b-around-1;
            indices.push(a-1,a,b,b,b-1,a-1);
        }
    }
    return geometry({position:[positions,3],normal:[normals,3]},indices);
}

// Weathered markers, built one meter tall and scaled when they are set out.
function outline(points) {
    const s=new Shape();
    points.forEach(([x,y],i)=>i ? s.lineTo(x,y) : s.moveTo(x,y));
    return s;
}
function slab(points,depth,bevel=0.012) {
    const g=new ExtrudeGeometry(outline(points),{depth:depth-2*bevel,bevelEnabled:true,bevelSegments:1,bevelSize:bevel,bevelThickness:bevel,steps:1});
    g.translate(0,0,-depth/2+bevel);
    return g;
}
// Join shapes into one, marking which part is the rough base.
function join(parts) {
    const position=[], normal=[], rough=[];
    for (const [g,isRough=0] of parts) {
        const flat=g.index ? g.toNonIndexed() : g;
        position.push(...flat.getAttribute('position').array);
        normal.push(...flat.getAttribute('normal').array);
        for (let i=0;i<flat.getAttribute('position').count;i++) rough.push(isRough);
    }
    return geometry({position:[position,3],normal:[normal,3],rough:[rough,1]});
}
const box=(w,h,d,x=0,y=0,z=0)=>new BoxGeometry(w,h,d).translate(x,y+h/2,z);
function arch(w,low,high,n=8) {
    const points=[[-w/2,0],[w/2,0],[w/2,low]];
    for (let i=1;i<n;i++) points.push([w/2*Math.cos(i/n*Math.PI),low+(high-low)*Math.sin(i/n*Math.PI)]);
    return points.concat([[-w/2,low]]);
}
const markers={
    // A polished die on a rock-faced base, straight or gently curved on top.
    granite:()=>[[slab(arch(0.76,0.70,0.79,6),0.20).translate(0,0.2,0)],[box(1.02,0.21,0.34),1]],
    wide:()=>[[slab(arch(1.12,0.52,0.60,6),0.21).translate(0,0.17,0)],[box(1.42,0.18,0.36),1]],
    marble:()=>[[slab(arch(0.54,0.80,0.98),0.13).translate(0,0.31,0)],[box(0.68,0.15,0.27,0,0.16),0.5],[box(0.86,0.17,0.40),1]],
    obelisk:()=>[[new CylinderGeometry(0.125,0.185,1.05,4,1).rotateY(Math.PI/4).translate(0,0.85,0)],
        [new ConeGeometry(0.125,0.17,4,1).rotateY(Math.PI/4).translate(0,1.46,0)],[box(0.38,0.17,0.38,0,0.17),0.4],[box(0.54,0.18,0.54),1]],
    slant:()=>[[new BoxGeometry(0.64,0.42,0.13).rotateX(-0.42).translate(0,0.24,0)],[box(0.76,0.09,0.38),1]],
    block:()=>[[slab([[-0.27,0],[0.27,0],[0.27,0.36],[-0.27,0.36]],0.17)],[box(0.62,0.06,0.28),1]],
    flat:()=>[[box(0.62,0.05,0.34)]],
    // Wrought iron with trefoil ends.
    cross:()=>[[box(0.055,1.34,0.035)],[box(0.62,0.055,0.035,0,0.92)],
        ...[[0,1.36],[-0.32,0.95],[0.32,0.95]].map(([x,y])=>[new IcosahedronGeometry(0.065,0).scale(1,1,0.4).translate(x,y,0)]),
        [new IcosahedronGeometry(0.15,1).scale(1,1,0.14).translate(0,0.945,0)],[box(0.2,0.05,0.16),1]]
};
const scale={granite:48,wide:47,marble:43,obelisk:50,slant:47,block:47,flat:48,cross:48};

// Red-brown, gray and near-black granite, white marble and rusted iron.
function pigment({kind,shade,hue}) {
    const mix=(a,b)=>a.map((v,i)=>v+(b[i]-v)*shade);
    if (kind==='cross') return mix([0.50,0.24,0.12],[0.62,0.33,0.17]);
    if (kind==='marble') return mix([0.80,0.79,0.75],[0.93,0.92,0.88]);
    if (kind==='obelisk') return mix([0.72,0.70,0.65],[0.88,0.86,0.80]);
    return hue<0.36 ? mix([0.44,0.33,0.29],[0.61,0.48,0.42]) : hue<0.84 ? mix([0.54,0.55,0.56],[0.75,0.75,0.74]) :
        mix([0.29,0.30,0.32],[0.41,0.42,0.43]);
}

function instanced(g,material,items,arrange,tint) {
    const mesh=new InstancedMesh(g,material,items.length), at=new Object3D(), colors=[];
    items.forEach((item,i)=>{
        at.position.set(item.x,item.y,item.z);
        at.rotation.set(0,0,0);
        arrange(at,item);
        at.updateMatrix();
        mesh.setMatrixAt(i,at.matrix);
        colors.push(...tint(item),item.shade ?? 0.5);
    });
    g.setAttribute('tint',new InstancedBufferAttribute(Float32Array.from(colors),4));
    mesh.computeBoundingSphere();
    return mesh;
}

// A spruce in ragged skirts, one unit tall.
function spruce() {
    const parts=[[new CylinderGeometry(0.018,0.026,0.16,5).translate(0,0.06,0),1]];
    const random=sequence(9);
    for (let i=0;i<8;i++) {
        const t=i/8, r=0.21*(1-t)**0.82+0.018, g=new ConeGeometry(r,0.25-0.07*t,9,1,true);
        const p=g.getAttribute('position');
        for (let j=0;j<p.count;j++) {
            if (p.getY(j)<0) p.setXYZ(j,p.getX(j)*(0.76+0.46*random()),p.getY(j)-0.035*random(),p.getZ(j)*(0.76+0.46*random()));
        }
        g.computeVertexNormals();
        parts.push([g.translate(0,0.17+t*0.75,0)]);
    }
    return join(parts);
}

// The far town as one mesh of plain, sunlit shapes.
function settlement() {
    const position=[], normal=[], tint=[], part=new Vector3(), nor=new Vector3(), at=new Object3D();
    const add=(g,color,windows=0)=>{
        const flat=g.index ? g.toNonIndexed() : g, p=flat.getAttribute('position'), n=flat.getAttribute('normal');
        for (let i=0;i<p.count;i++) {
            part.fromBufferAttribute(p,i).applyMatrix4(at.matrix);
            nor.fromBufferAttribute(n,i).transformDirection(at.matrix);
            position.push(part.x,part.y,part.z);
            normal.push(nor.x,nor.y,nor.z);
            tint.push(...color,windows);
        }
    };
    const roof=(w,h,d)=>new CylinderGeometry(0.01,0.7072,1,4,1).rotateY(Math.PI/4).scale(w,h,d);
    const gable=(w,h,d)=>slab([[-w/2,0],[w/2,0],[0,h]],d,0.001);
    const white=[0.94,0.92,0.87], tin=[0.80,0.82,0.83];
    for (const t of town()) {
        at.position.set(t.x,t.y-6,t.z);
        at.rotation.set(0,-t.turn+(t.shade ?? 0)*0.7,0);
        at.updateMatrix();
        const {kind,w,h,shade:s}=t;
        if (kind==='tree') {
            // Two uneven crowns, so that a row of them doesn't look turned on a lathe.
            const green=[0.31+0.16*s,0.35+0.08*s,0.19];
            for (const [side,size] of [[-0.2,1],[0.27,0.72]]) {
                const crown=new IcosahedronGeometry(0.5,1), p=crown.getAttribute('position');
                for (let i=0;i<p.count;i++) {
                    const [x,y,z]=[p.getX(i),p.getY(i),p.getZ(i)];
                    const k=1+0.17*Math.sin(x*9+s*40)+0.15*Math.sin(y*11+z*8+s*70);
                    p.setXYZ(i,x*k,y*k,z*k);
                }
                crown.computeVertexNormals();
                add(crown.scale(w*size,h*0.86*size,w*size).translate(side*w,h*0.47*size,0),green);
            }
        } else if (kind==='house') {
            add(box(w,h*0.6,w*0.72),s<0.7 ? white : [0.72,0.60,0.48],s);
            add(gable(w*1.06,h*0.5,w*0.78).translate(0,h*0.6,0),s<0.4 ? [0.47,0.42,0.40] : [0.58,0.45,0.39]);
        } else if (kind==='elevator') {
            // A tall crib house with a cupola, and the driveway shed beside it.
            add(box(w*0.56,h*0.72,w*0.5),tin);
            add(gable(w*0.58,h*0.09,w*0.52).translate(0,h*0.72,0),[0.62,0.63,0.64]);
            add(box(w*0.25,h*0.2,w*0.4,0,h*0.74),tin);
            add(gable(w*0.27,h*0.06,w*0.42).translate(0,h*0.94,0),[0.62,0.63,0.64]);
            add(box(w*0.5,h*0.3,w*0.4,w*0.5),white);
        } else if (kind==='tower') {
            add(new SphereGeometry(0.5,14,9).scale(w,w*0.86,w).translate(0,h*0.86,0),white);
            for (const [x,z] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
                add(new CylinderGeometry(4,5,h*0.8,5).rotateZ(x*0.07).rotateX(-z*0.07).translate(x*w*0.3,h*0.4,z*w*0.3),tin);
            }
            add(new CylinderGeometry(8,8,h*0.8,6).translate(0,h*0.4,0),tin);
        } else if (kind==='steeple') {
            add(box(w*0.46,h*0.5,w*0.46),white);
            add(roof(w*0.5,h*0.46,w*0.5).translate(0,h*0.73,0),[0.45,0.43,0.43]);
            add(box(w*0.7,h*0.27,w*1.4,w*0.1,0,-w*0.8),white);
        }
    }
    return geometry({position:[position,3],normal:[normal,3],tint:[tint,4]});
}

// The overhead sign at the gate, seen from within. The photographs show its
// lettering from the road only, so this side stays blank.
function gateway() {
    const g=join([[box(5,230,5,-168)],[box(5,230,5,168)],[box(341,5,5,0,228)],[box(341,4,4,0,166)],
        [box(318,46,3,0,175),1]]);
    const facing=Math.atan2(gate.facing.x,gate.facing.z);
    return g.rotateY(facing).translate(gate.x,height(gate.x,gate.z)-3,gate.z);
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
        const a=random()*turn, r=110+random()**0.56*4700, x=Math.cos(a)*r, z=Math.sin(a)*r;
        const patch=Math.sin(x*0.0047+2*Math.sin(z*0.0021))+Math.sin(z*0.0059+x*0.0013+1.7);
        // Mown inside the cemetery with taller clumps by the roots, and
        // standing prairie outside it.
        const wild=clamp((r-2750)/500,0,1), roots=clamp((330-r)/160,0,1);
        if (random()>0.52+0.2*patch+wild*0.5+roots*0.5) continue;
        const tall=(9+7*random()+4*Math.max(0,patch))*(1+roots*0.8)*(1-wild)+wild*(24+26*random());
        const w=wedges[Math.floor(a/turn*12)%12];
        w.place.push(x,height(x,z)-1.5,z,tall);
        w.look.push(random(),random()*turn,0.75+0.5*random()+wild*0.35);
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
    // Low sun with a blue-gray sky fill. After dark, faint moonlight and the
    // tree's own glow on the ground around it.
    vec3 light(vec3 color,vec3 n,float open,vec3 world){
        float s=max(0.,dot(n,sun))*open;
        vec3 day=color*(vec3(.56,.555,.60)+n.y*vec3(.05,.055,.07)+s*vec3(.93,.80,.58));
        float gray=dot(color,vec3(.3,.55,.15));
        float glow=exp(-dot(world.xz,world.xz)/420000.);
        vec3 dark=mix(vec3(gray),color,.35)*(vec3(.105,.155,.215)+max(0.,n.y)*vec3(.03,.05,.07)+glow*vec3(.02,.24,.40));
        return mix(day,dark,night);
    }`;
const path=(name,points)=>`
    float ${name}(vec2 p){
        float d=1e9;
        ${points.slice(1).map((b,i)=>{
            const a=points[i], n=v=>v.toFixed(1);
            return `{vec2 a=vec2(${n(a.x)},${n(a.z)}),b=vec2(${n(b.x-a.x)},${n(b.z-a.z)});vec2 q=p-a;d=min(d,length(q-b*clamp(dot(q,b)/dot(b,b),0.,1.)));}`;
        }).join('\n        ')}
        return d;
    }`;
// Round the corners of a hand-placed route.
function rounded(points) {
    for (let k=0;k<2;k++) {
        points=points.flatMap((p,i)=>{
            const q=points[i+1];
            if (!q) return [p];
            const at=t=>({x:p.x+(q.x-p.x)*t,z:p.z+(q.z-p.z)*t});
            return i===0 ? [p,at(0.75)] : i===points.length-2 ? [at(0.25)] : [at(0.25),at(0.75)];
        });
    }
    return points;
}

export function prairie(renderer,small) {
    const {x,y,z}=sunlight(), light=new Vector3(x,y,z);
    const width=small ? 1024 : 2048;
    const depth=new DepthTexture(width,width,UnsignedIntType);
    depth.compareFunction=LessEqualCompare;
    depth.magFilter=depth.minFilter=LinearFilter;
    const map=new WebGLRenderTarget(width,width,{depthTexture:depth,format:RedFormat,generateMipmaps:false});
    // Look down the sunlight at the graves and the ground the shadow crosses.
    const eye=new OrthographicCamera(-3300,3300,2250,-1500,100,14000);
    const middle=toward(70,500);
    eye.position.set(middle.x,0,middle.z).addScaledVector(light,7000);
    eye.lookAt(middle.x,0,middle.z);
    eye.updateMatrixWorld();
    const fromSun=new Matrix4().set(0.5,0,0,0.5, 0,0.5,0,0.5, 0,0,0.5,0.5, 0,0,0,1)
        .multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse);
    const uniforms={
        sun:{value:light}, night:{value:0}, shadows:{value:depth}, fromSun:{value:fromSun}, soft:{value:1.15/width},
        grain:{value:noise()}, wind:{value:new Vector2()}, pixel:{value:1}
    };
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
            vec3 way=normalize(world);
            vec3 color=heaven(way);
            float e=above(way), a=atan(way.x,way.z);
            // High, thin cloud drawn out along the horizon.
            // Whole turns of the texture, so the last cloud meets the first.
            float turned=a*.159155, t=turned;
            // Where the angle wraps, count on so the texture doesn't blur there.
            if (fwidth(turned)>.4) t=fract(turned+1.);
            vec2 bend=(texture2D(grain,vec2(t*3.,e*.9)+.13).ra-.5)*vec2(.05,.10);
            float veil=texture2D(grain,vec2(t*3.,e*2.4+t)+bend).r*.5+texture2D(grain,vec2(t*5.,e*7.-t*2.)+bend+.37).r*.3
                +texture2D(grain,vec2(t*8.,e*19.+t*3.)+bend*2.+.71).g*.2;
            veil=smoothstep(.46,.74,veil)*smoothstep(.015,.13,e)*(1.-smoothstep(.8,1.7,e));
            float west=max(0.,dot(normalize(way.xz),normalize(sun.xz)));
            color=mix(color,mix(vec3(.985,.957,.900),vec3(1.,.93,.80),west),veil*.46*(1.-night));
            color+=(1.-night)*vec3(1.,.82,.52)*(pow(max(0.,dot(way,sun)),260.)*.8+pow(max(0.,dot(way,sun)),18.)*.16);
            if (night>.5) {
                vec2 grid=vec2(turned*880.,e*170.), cell=floor(grid);
                float h=fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.5453);
                vec2 at=.5+.3*(vec2(fract(h*57.),fract(h*131.))-.5)*2.;
                float star=(1.-smoothstep(0.,.07+.09*pow(fract(h*17.),3.),length((fract(grid)-at)*vec2(1.,.86))))*step(.87,h);
                color+=star*(.22+.78*pow(fract(h*311.),5.))*smoothstep(.02,.16,e)*mix(vec3(.62,.83,.93),vec3(.95,.83,.63),step(.83,fract(h*71.)));
                color+=veil*vec3(.010,.026,.034);
            }
            gl_FragColor=vec4(color+(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.,1.);
        }`,{depthWrite:false});

    const route=rounded(road), loop=rounded(lane);
    // Section lines run with the compass, not with the opening view.
    const a=opening*Math.PI/180, square=[Math.cos(a),-Math.sin(a),Math.sin(a),Math.cos(a)].map(v=>v.toFixed(4));
    const ground=material(`
        void main(){
            world=position;
            N=normal;
            gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
        }`,`
        ${path('toRoad',route)}
        ${path('toLane',loop)}
        void main(){
            vec2 p=world.xz;
            float r=length(p), d=distance(cameraPosition,world);
            vec4 broad=texture2D(grain,p/9100.), mid=texture2D(grain,p/1500.+.31), fine=texture2D(grain,p/330.);
            float close=1.-smoothstep(4000.,11000.,d);
            float thatch=mix(.5,fine.b*.55+fine.g*.45,close);
            // Cured buffalo grass, with a little green left in the hollows.
            vec3 color=mix(vec3(.535,.430,.262),vec3(.815,.695,.462),clamp(.10+.68*mid.g+.9*(thatch-.5)+.4*(broad.r-.5),0.,1.));
            color=mix(color,vec3(.520,.515,.315),smoothstep(.52,.80,mid.a*.6+broad.a*.4)*.5);
            // Beyond the graves: standing grass, then fields on the section lines.
            float wild=smoothstep(2700.,3300.,r+260.*(mid.r-.5));
            color=mix(color,mix(vec3(.615,.480,.275),vec3(.835,.695,.435),mid.a*.7+.3*broad.r),wild*.85);
            float far=smoothstep(7600.,10500.,r);
            if (far>0.) {
                vec2 q=mat2(${square})*p/vec2(6100.,3900.)+.25*(broad.ra-.5);
                vec2 cell=floor(q);
                float h=fract(sin(dot(cell,vec2(41.3,289.1)))*4137.31), k=fract(h*91.7);
                vec3 field=h<.52 ? mix(vec3(.68,.55,.33),vec3(.85,.73,.48),k) : h<.72 ? vec3(.78,.70,.51) :
                    h<.88 ? mix(vec3(.50,.47,.24),vec3(.58,.54,.27),k) : vec3(.55,.43,.30);
                vec2 edge=min(fract(q),1.-fract(q));
                field*=1.-.16*(1.-smoothstep(0.,.03,min(edge.x,edge.y)));
                color=mix(color,field*(.93+.14*broad.g),far*.72);
            }
            float track=toLane(p), gravel=0.;
            if (track<120.) {
                float rut=abs(track-27.)+9.*(fine.r-.5);
                gravel=(1.-smoothstep(9.,24.,rut))*(.55+.6*fine.g);
                gravel=max(gravel,.22*(1.-smoothstep(35.,60.,track)));
            }
            float street=toRoad(p), verge=mix(96.,150.,smoothstep(6000.,20000.,r));
            gravel=max(gravel,1.-smoothstep(verge*.72,verge*1.1,street+30.*(mid.b-.5)));
            color=mix(color,vec3(.79,.705,.56)*(.86+.28*thatch),clamp(gravel,0.,1.)*.86);
            float water=0.;
            ${lakes.map(({x,z,a,b})=>{
                const l=Math.hypot(x,z), c=x/l, s=z/l;
                return `{vec2 q=p-vec2(${x.toFixed(1)},${z.toFixed(1)});q=vec2(dot(q,vec2(${(-s).toFixed(4)},${c.toFixed(4)}))/${a}.,dot(q,vec2(${c.toFixed(4)},${s.toFixed(4)}))/${b}.);
                water=max(water,1.-smoothstep(.93,1.,length(q)+.5*(broad.a-.5)));}`;
            }).join('\n            ')}
            vec3 n=normalize(N);
            n=normalize(n+vec3(mid.a-.5,0.,mid.g-.5)*.22*close+vec3(fine.g-.5,0.,fine.b-.5)*.34*close);
            float open=d<9000. ? sunlit(world,.0011) : 1.;
            // Worn earth and fallen leaves under the crown.
            float worn=exp(-r*r/60000.);
            color=mix(color,vec3(.42,.315,.195)*(.8+.5*thatch),worn*.7);
            float leaf=step(.80,fine.b)*step(.52,mid.b)*(1.-smoothstep(250.,900.,r))*close;
            color=mix(color,vec3(.83,.60,.20),leaf*.5);
            // Upright grass catches more of a low sun than bare ground would.
            color=light(color,normalize(n+sun*.38),open,world);
            vec3 mirror=heaven(normalize(vec3(world.x-cameraPosition.x,length(world.xz-cameraPosition.xz)*.05,world.z-cameraPosition.z)));
            color=mix(color,mirror*mix(.93,.8,night),water);
            gl_FragColor=vec4(misted(color,cameraPosition,world),1.);
        }`);

    const stone=material(`
        attribute vec4 tint;
        attribute float rough;
        varying vec4 dye;
        varying vec3 local;
        varying float base;
        void main(){
            vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);
            world=p.xyz;
            N=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal);
            dye=tint;
            base=rough;
            local=position;
            gl_Position=projectionMatrix*viewMatrix*p;
        }`,`
        varying vec4 dye;
        varying vec3 local;
        varying float base;
        void main(){
            vec3 a=abs(N);
            vec2 q=(a.y>a.x && a.y>a.z ? local.xz : a.x>a.z ? local.zy : local.xy)+dye.w*17.;
            vec4 fine=texture2D(grain,q*.9), broad=texture2D(grain,q*.23);
            vec3 color=mix(dye.rgb,dye.rgb*.72+vec3(.10,.095,.085),base*.7);
            color*=.86+.30*fine.b+base*.35*(fine.g-.5);
            // Rain streaks and lichen, heaviest on the older stones.
            float streak=texture2D(grain,q*vec2(2.1,.16)).g;
            color*=1.-.20*smoothstep(.5,.75,streak)*(1.-base);
            float lichen=smoothstep(.61,.72,broad.g+.09*N.y)*smoothstep(.35,.75,dye.w);
            color=mix(color,mix(vec3(.71,.63,.30),vec3(.60,.63,.50),fine.r),lichen*.55);
            color*=.70+.30*smoothstep(0.,.2,local.y);
            vec3 n=normalize(N+(fine.rgb-.5)*(.12+base*.7));
            color=light(color,n,sunlit(world+N*3.,.0008),world);
            gl_FragColor=vec4(misted(color,cameraPosition,world),1.);
        }`);

    const needles=material(`
        attribute vec4 tint;
        attribute float rough;
        varying vec4 dye;
        varying float base,up;
        void main(){
            vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);
            world=p.xyz;
            N=normalize(mat3(instanceMatrix)*normal);
            dye=tint; base=rough; up=position.y;
            gl_Position=projectionMatrix*viewMatrix*p;
        }`,`
        varying vec4 dye;
        varying float base,up;
        void main(){
            vec4 fine=texture2D(grain,world.xy/160.+world.z/190.);
            vec3 color=mix(dye.rgb*(.65+.7*fine.g),vec3(.36,.27,.2),base)*(.72+.5*up);
            vec3 n=normalize(N);
            vec3 way=normalize(world-cameraPosition);
            color=light(color,n,1.,world)+(1.-night)*vec3(.16,.13,.04)*pow(max(0.,dot(way,sun)),2.);
            gl_FragColor=vec4(misted(color,cameraPosition,world),1.);
        }`,{side:DoubleSide});

    const plain=material(`
        attribute vec4 tint;
        varying vec4 dye;
        void main(){
            world=position; N=normal; dye=tint;
            gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
        }`,`
        varying vec4 dye;
        void main(){
            vec3 color=misted(light(dye.rgb,normalize(N),1.,world),cameraPosition,world);
            // After dark, a lamp in about half the houses.
            float lamp=step(.46,dye.w)*step(abs(N.y),.3);
            color=mix(color,vec3(.93,.66,.30)*(.45+.55*fract(dye.w*37.)),night*lamp*.8);
            gl_FragColor=vec4(color,1.);
        }`);

    const iron=material(`
        attribute float rough;
        varying float base;
        void main(){
            world=position; N=normal; base=rough;
            gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
        }`,`
        varying float base;
        void main(){
            vec3 color=light(mix(vec3(.17,.17,.18),vec3(.55,.68,.76),base),normalize(N),1.,world);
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
            vec3 cured=mix(vec3(.60,.465,.250),vec3(.90,.755,.475),clamp(look.x*.6+broad.g*.5,0.,1.));
            cured=mix(cured,vec3(.50,.49,.25),smoothstep(.52,.8,broad.a*.75+look.x*.2)*.5);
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
    cover.frustumCulled=false;
    const field=new Mesh(land(),ground);
    field.frustumCulled=false;
    group.add(cover,field,new Mesh(settlement(),plain),new Mesh(gateway(),iron));
    const graves=new Group(), all=stones();
    for (const kind of Object.keys(markers)) {
        const items=all.filter(s=>s.kind===kind);
        if (!items.length) continue;
        graves.add(instanced(join(markers[kind]()),stone,items,(at,s)=>{
            at.position.y-=2;
            at.rotation.set(s.lean*0.6,s.turn,s.lean);
            at.scale.setScalar(scale[kind]*s.size);
        },pigment));
    }
    group.add(graves,instanced(spruce(),needles,spruces(),(at,s)=>{
        at.rotation.y=s.turn;
        at.scale.set(s.size*(0.95+0.3*s.shade),s.size,s.size*(0.95+0.3*s.shade));
    },({shade:s})=>[0.17+0.07*s,0.25+0.05*s,0.17]));
    const blades=grasses(grass,small ? 14000 : 34000);
    group.add(...blades);

    return {
        group, uniforms,
        // Thin the grass on a device that can't keep up.
        thin(share) {
            for (const mesh of blades) mesh.geometry.instanceCount=Math.ceil(mesh.userData.total*share);
        },
        // Redraw the shadows after the tree changes: a new width, another last
        // generation or a single branch.
        bake(scene) {
            const hidden=group.children.filter(c=>c!==graves);
            const was=hidden.map(c=>c.visible);
            for (const c of hidden) c.visible=false;
            uniforms.shadows.value=null;
            renderer.setRenderTarget(map);
            renderer.clear();
            renderer.render(scene,eye);
            renderer.setRenderTarget(null);
            uniforms.shadows.value=depth;
            hidden.forEach((c,i)=>c.visible=was[i]);
        }
    };
}
