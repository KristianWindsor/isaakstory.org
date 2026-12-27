import {
    BufferGeometry, DataTexture, DoubleSide, Float32BufferAttribute, Group, Mesh, NotEqualStencilFunc,
    PerspectiveCamera, ReplaceStencilOp, Scene, ShaderMaterial, Vector3, WebGLRenderer
} from '../../eureka/vendor/three-0.188.0.min.js';
import {barkTexture} from './bark.js';
import {turn, twigWidth, leafRange} from './layout.js';
import {air, shade} from './air.js';
import {prairie} from './prairie.js';

// Build one indexed surface per material per generation, rather than
// submitting thousands of separate twig and leaf objects on every orbit.
function roundEnds(part) {
    const points=part.points.slice(), radii=part.radii.slice();
    // Continue the grain over the shoulders. Capping with a flat disc
    // leaves a sawn end visible on the outside of a wide fork.
    for (const start of [true,false]) {
        const i=start ? 0 : radii.length-1;
        if (radii[i]<1) continue;
        const end=new Vector3().copy(points[i]);
        const axis=end.clone().sub(points[i+(start ? 1 : -1)]).normalize();
        const radius=radii[i];
        for (let k=1;k<=4;k++) {
            const t=k*0.39;
            const pos=end.clone().addScaledVector(axis,Math.sin(t)*radius);
            const r=Math.cos(t)*radius;
            if (start) { points.unshift(pos); radii.unshift(r); }
            else { points.push(pos); radii.push(r); }
        }
    }
    return {points,radii};
}

function timber(parts) {
    const positions=[], grain=[], axes=[], indices=[], seams=[], groups=[], slots=[], cores=[], twigs=[];
    for (const [index,part] of parts.entries()) {
        const {trunk,main,owner} = part;
        const first=indices.length;
        const {points,radii}=roundEnds(part);
        const base=Math.max(...part.radii);
        const sides=trunk ? 64 : base>12 ? 24 : base>2 ? 10 : 5;
        const repeats=Math.max(1,Math.round(turn*base/136));
        const seed=index*2.4;
        let right, distance=0;
        for (let i=0;i<points.length;i++) {
            const center=new Vector3().copy(points[i]);
            const prev=points[i-1] || points[i], next=points[i+1] || points[i];
            const tangent=new Vector3().subVectors(next,prev).normalize();
            if (i) distance+=center.distanceTo(prev);
            // Parallel transport keeps the grain continuous around a bend.
            if (!right) right=Math.abs(tangent.z)<0.9 ? new Vector3(0,0,1) : new Vector3(1,0,0);
            right.addScaledVector(tangent,-right.dot(tangent)).normalize();
            const up=new Vector3().crossVectors(tangent,right);
            const start=positions.length/3, t=i/(points.length-1);
            if (sides>=10) seams.push(start,start+sides);
            for (let j=0;j<=sides;j++) {
                const phi=turn*j/sides;
                const a=phi+0.54*t+0.06*Math.sin(9*t+seed)+seed;
                const ripple=0.09*Math.sin(5*a+1.3*t)+0.052*Math.sin(9*a-2*t)+0.027*Math.sin(17*a);
                const flute=trunk ? 0.13*Math.cos(7*a)*(1-t)+0.032*Math.sin(23*a+3*t) : 0;
                const radius=radii[i]*(1+ripple+flute);
                const p=center.clone().addScaledVector(right,Math.cos(phi)*radius).addScaledVector(up,Math.sin(phi)*radius);
                positions.push(p.x,p.y,p.z);
                axes.push(tangent.x,tangent.y,tangent.z);
                slots.push(owner?.slot || 0);
                cores.push(center.x,center.y,center.z);
                twigs.push(base<twigWidth ? 1 : 0);
                grain.push(repeats*(j/sides+0.048*t)+seed, distance/194+seed,main ? 1 : 0);
                if (i && j) {
                    const b=start+j, a=b-sides-1;
                    indices.push(a-1,a,b,b,b-1,a-1);
                }
            }
        }
        groups.push({start:first,end:indices.length,owner,trunk,radius:base});
    }
    const geometry=new BufferGeometry();
    geometry.setAttribute('slot',new Float32BufferAttribute(slots,1));
    geometry.setAttribute('core',new Float32BufferAttribute(cores,3));
    geometry.setAttribute('twig',new Float32BufferAttribute(twigs,1));
    geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
    geometry.setAttribute('grain',new Float32BufferAttribute(grain,3));
    geometry.setAttribute('axis',new Float32BufferAttribute(axes,3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const normals=geometry.getAttribute('normal');
    for (let i=0;i<seams.length;i+=2) {
        const a=seams[i], b=seams[i+1];
        const n=new Vector3().fromBufferAttribute(normals,a).add(new Vector3().fromBufferAttribute(normals,b)).normalize();
        normals.setXYZ(a,n.x,n.y,n.z);
        normals.setXYZ(b,n.x,n.y,n.z);
    }
    return {geometry,groups};
}

function foliage(leaves) {
    const positions=[], colors=[], indices=[], groups=[], slots=[], cores=[];
    for (const {center,length,tilt,angle,main,shade,tip,owner} of leaves) {
        const prior=groups.at(-1);
        if (!prior || prior.owner!==owner || indices.length-prior.start>=96) {
            groups.push({start:indices.length,owner,leaf:true});
        }
        const start=positions.length/3;
        const base=new Vector3().copy(center);
        const direction=new Vector3(Math.cos(angle),tilt,Math.sin(angle)).normalize();
        const side=new Vector3(-Math.sin(angle),0,Math.cos(angle)).multiplyScalar(length*0.225);
        side.y=(shade-0.5)*length*0.34;
        const middle=base.clone().addScaledVector(direction,length*0.47);
        const points=[base,middle.clone().add(side),middle.clone().sub(side),
            base.clone().addScaledVector(direction,length),middle];
        middle.y+=length*0.09;
        for (let i=0;i<points.length;i++) {
            const p=points[i];
            positions.push(p.x,p.y,p.z);
            slots.push(owner.slot);
            cores.push(base.x,base.y,base.z);
            colors.push(shade,main ? 1 : 0,(i===0 ? 0.45 : i===3 ? 1.25 : 0.92)*(tip ? 1.17 : 1));
        }
        for (const j of [0,4,1,1,4,3,3,4,2,2,4,0]) indices.push(start+j);
        groups.at(-1).end=indices.length;
    }
    const geometry=new BufferGeometry();
    geometry.setAttribute('slot',new Float32BufferAttribute(slots,1));
    geometry.setAttribute('core',new Float32BufferAttribute(cores,3));
    geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
    geometry.setAttribute('pigment',new Float32BufferAttribute(colors,3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return {geometry,groups};
}

// One texel per piece of the family graph. A zero alpha removes the entire
// piece in branch view. A partial one fades it around the family in question.
// The tree is then drawn twice: what is solid, and after everything else what
// has faded. `pass` is 1 and 2 for these, and 0 to draw it all at once.
// Distances are measured from the eye along the view.
const lighting=`
    uniform sampler2D tones;
    uniform float focus,calm;
    uniform int pass;
    uniform vec2 leafBand;
    attribute float slot;
    attribute vec3 core;
    varying vec4 illumination;
    varying float range;
    // Shrink a leaf toward its stalk, or a twig toward its own center line.
    vec3 slim(vec3 pos) {
        float away=max(0.,-(modelViewMatrix*vec4(core,1.)).z);
        float size=min(1.,away/${leafRange}.);
        if (leafBand.y>0.) size*=smoothstep(leafBand.x,leafBand.y,away);
        return core+(pos-core)*size;
    }
    // Leaves and twigs are scenery. They fade furthest around a family.
    void frame(vec4 p,bool scenery) {
        range=-p.z;
        vec4 tone=texelFetch(tones,ivec2(int(slot),0),0);
        illumination=vec4(tone.rgb*2.,tone.a*(scenery ? 1.-.86*calm : 1.));
        bool faded=illumination.a<.99, elsewhere=pass==1 && faded || pass==2 && !faded;
        gl_Position=tone.a==0. || elsewhere ? vec4(2.,2.,2.,1.) : projectionMatrix*p;
    }`;

// By day a dimmed limb recedes into the sky behind it. It never turns black.
const daylight=`
    ${air}
    vec3 recede(vec3 color,vec3 world,float strength){
        vec3 sky=heaven(normalize(world-cameraPosition));
        return mix(sky*vec3(.93,.92,.90),color,.44+.56*clamp(strength,0.,1.));
    }`;

// The solid family marks its pixels. What has faded leaves those alone, so it
// can't cover a relative from in front, and the hill can still hide it.
const mark={stencilWrite:true,stencilRef:1,stencilZPass:ReplaceStencilOp};
const yielding={stencilWrite:true,stencilRef:1,stencilFunc:NotEqualStencilFunc,transparent:true};

function woodMaterial(shared,manner) {
    return new ShaderMaterial({
        ...manner,
        uniforms:shared,
        vertexShader:`${lighting}
            attribute vec3 grain,axis;
            attribute float twig;
            varying vec3 N,T,uvs,world;
            varying float altitude,depth;
            void main(){
                vec4 p=modelViewMatrix*vec4(twig>.5 ? slim(position) : position,1.);
                frame(p,twig>.5);
                world=(modelMatrix*vec4(position,1.)).xyz;
                altitude=position.y;
                depth=p.z+focus;
                N=normalMatrix*normal;
                T=normalMatrix*axis;
                uvs=grain;
            }`,
        fragmentShader:`
            varying vec4 illumination;
            uniform sampler2D bark;
            uniform bool neon;
            uniform vec2 woodBand,haze;
            varying vec3 N,T,uvs,world;
            varying float altitude,depth,range;
            ${daylight}
            ${shade}
            void main(){
                // Dissolve a limb that is about to brush past the eye instead of
                // slicing through it. A fine stipple needs no sorting.
                if (range<woodBand.y) {
                    float grit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
                    if (smoothstep(woodBand.x,woodBand.y,range)<=grit) discard;
                }
                vec3 tex=texture2D(bark,uvs.xy).rgb;
                vec3 n=normalize(N);
                vec3 t=normalize(T);
                vec3 relief=normalize(n+cross(t,n)*(tex.g-.5)*1.48+t*(tex.b-.5)*.92);
                float grain=smoothstep(.22,.82,tex.r);
                float edge=pow(1.-max(0.,n.z),2.);
                if (neon) {
                    // The bark normal map catches cool light. Illuminate
                    // fine fissures and an occasional filament along the grain.
                    float light=max(0.,dot(relief,normalize(vec3(-.67,.77,.54))));
                    float dusk=max(0.,dot(relief,normalize(vec3(.7,.32,-.46))));
                    float seam=1.-smoothstep(.14,.36,tex.r);
                    float fiber=pow(.5+.5*cos(uvs.x*150.8+sin(uvs.y*16.)),24.);
                    vec3 blue=mix(vec3(.009,.038,.115),vec3(.074,.37,.71),grain);
                    vec3 color=blue*(.43+.87*light)+vec3(.025,.27,.46)*dusk;
                    color+=vec3(.08,.56,.78)*(edge+seam*.9+fiber*.38*grain);
                    color+=vec3(.14,.07,.015)*uvs.z;
                    color*=.70+.30*smoothstep(-80.,120.,altitude);
                    color=mix(color,vec3(.036,.085,.145),clamp(-depth/haze.x,0.,haze.y));
                    gl_FragColor=vec4(color*illumination.rgb,illumination.a);
                    return;
                }
                // Gray-brown bark in the same low sun as the hill, with light
                // from the open sky above and the bright grass below.
                vec3 w=normalize((vec4(relief,0.)*viewMatrix).xyz);
                vec3 outward=normalize((vec4(n,0.)*viewMatrix).xyz);
                float open=sunlit(world+outward*5.,.001);
                float light=max(0.,dot(w,sun))*(.15+.85*open);
                vec3 color=mix(vec3(.135,.095,.073),vec3(.60,.50,.39),grain);
                color*=mix(vec3(1.),vec3(1.20,1.02,.78),uvs.z);
                vec3 sky=mix(vec3(.46,.42,.37),vec3(.64,.70,.85),.5+.5*w.y);
                vec3 bounce=vec3(.21,.15,.06)*max(0.,-w.y);
                color*=sky+bounce+light*vec3(1.42,.93,.38);
                // Grazing light catches the raised grain on the sunward edge.
                float rim=edge*open*smoothstep(-.18,.54,dot(outward,sun));
                color+=rim*vec3(.57,.32,.10)*(.3+.7*grain);
                color*=.65+.35*smoothstep(-18.,72.,altitude);
                gl_FragColor=vec4(recede(color,world,illumination.g*(1.-clamp(-depth/haze.x,0.,haze.y)*.6)),illumination.a);
            }`
    });
}

function leafMaterial(shared,manner) {
    return new ShaderMaterial({
        ...manner,
        side:DoubleSide,
        uniforms:shared,
        vertexShader:`${lighting}
            ${daylight}
            ${shade}
            attribute vec3 pigment;
            uniform bool neon;
            uniform vec2 haze;
            varying vec3 tint;
            void main(){
                vec4 p=modelViewMatrix*vec4(slim(position),1.);
                frame(p,true);
                vec3 n=normalize(normalMatrix*normal);
                if (neon) {
                    float face=abs(dot(n,normalize(vec3(-.43,.83,.56))));
                    float shine=pow(face,6.)*pigment.x;
                    vec3 base=mix(vec3(.016,.054,.22),vec3(.072,.53,.81),pigment.x);
                    base+=vec3(.2,.46,.5)*pow(pigment.x,12.);
                    base=mix(base,vec3(.85,.52,.19),pigment.y*.7);
                    tint=base*(.3+.72*face)*pigment.z+shine*vec3(.17,.27,.24);
                    tint=mix(tint,vec3(.04,.13,.19),clamp(-(p.z+focus)/(haze.x*.923),0.,haze.y+.05));
                    tint*=illumination.rgb;
                    return;
                }
                // Late summer leaves, the first ones turning. Allegra's are already gold.
                vec3 world=(modelMatrix*vec4(position,1.)).xyz;
                vec3 way=normalize(world-cameraPosition);
                float face=abs(dot(normalize((vec4(n,0.)*viewMatrix).xyz),sun));
                vec3 base=mix(vec3(.235,.305,.115),vec3(.595,.565,.205),pigment.x);
                base=mix(base,vec3(.86,.68,.25),pow(pigment.x,7.)*.8);
                base=mix(base,mix(vec3(.80,.50,.09),vec3(.99,.76,.24),pigment.x),pigment.y);
                float through=pow(max(0.,dot(way,sun)),2.);
                float open=sunlit(world+sun*4.,.0006);
                vec3 light=vec3(.65,.70,.72)+open*(.18+.60*face+through*.55)*vec3(1.,.83,.48);
                tint=base*light*mix(1.,pigment.z,.6);
                tint=recede(tint,world,illumination.g*(1.-clamp(-(p.z+focus)/haze.x,0.,haze.y)*.6));
            }`,
        fragmentShader:`
            varying vec3 tint;
            varying vec4 illumination;
            void main(){gl_FragColor=vec4(tint,illumination.a);}`
    });
}

export function buildSurfaces(model,levels) {
    const surfaces=[];
    for (let level=1;level<=levels;level++) {
        const parts=model.wood.filter(p=>p.level===level);
        const leaves=model.leaves.filter(p=>p.level===level);
        if (parts.length) surfaces.push({level,...timber(parts)});
        if (leaves.length) surfaces.push({level,leaf:true,...foliage(leaves)});
    }
    return surfaces;
}

// Give up some of the grass, then the rest, where the graphics can't draw 18
// frames a second. Only two breeze frames in a row tell: they place no names,
// and a gap around any other frame may just be a slow hand on the wheel.
export function pacer(thin) {
    let last=-Infinity, slow=0, share=1;
    return {
        skip() {last=-Infinity;},
        frame(now) {
            const gap=now-last;
            last=now;
            if (gap>2000 || !share) return;
            slow=Math.max(0,slow+(gap>55 ? 1 : -1));
            if (slow<12) return;
            slow=0;
            share=share>0.5 ? 0.4 : 0;
            thin(share);
        },
        get share() {return share;}
    };
}

export function createModel(canvas,surfaces,lightingData,small,changed) {
    const gl=canvas.getContext('webgl2',{antialias:true,alpha:false,stencil:true});
    if (!gl) return null;
    const renderer=new WebGLRenderer({canvas,context:gl,antialias:true,stencil:true});
    const camera=new PerspectiveCamera(30,1,100,800000);
    const scene=new Scene(), wood=new Group(), hill=prairie(renderer,small,changed);
    const tones=new DataTexture(lightingData,lightingData.length/4,1);
    const uniforms={...hill.uniforms,tones:{value:tones},neon:{value:false},focus:{value:1},calm:{value:0},bark:{value:barkTexture()},
        haze:{value:[1,1]},leafBand:{value:[0,0]},woodBand:{value:[0,0]}};
    const pass={value:0}, faded=new Group();
    for (const [group,manner,shared] of [[wood,mark,{...uniforms,pass}],[faded,yielding,{...uniforms,pass:{value:2}}]]) {
        const bark=woodMaterial(shared,manner), leaf=leafMaterial(shared,manner);
        for (const surface of surfaces) {
            const mesh=new Mesh(surface.geometry,surface.leaf ? leaf : bark);
            mesh.userData.level=surface.level;
            group.add(mesh);
        }
    }
    scene.add(hill.group,wood,faded);
    const pace=pacer(hill.thin);
    let baked, ratio=1;
    canvas.addEventListener('webglcontextrestored',()=>{baked=null; changed();});
    return {
        resize(width,height,density) {
            ratio=density;
            renderer.setPixelRatio(ratio);
            renderer.setSize(width,height,false);
        },
        draw({eye,yaw,ox,oy,scale,reach,radial,focus,near,clear},width,height,generation,neon,calm=0) {
            pace.skip();
            tones.needsUpdate=true;
            uniforms.calm.value=calm;
            uniforms.neon.value=neon;
            uniforms.night.value=neon ? 1 : 0;
            hill.settle(neon,Math.max(near,calm));
            uniforms.pixel.value=1/(reach*scale*ratio);
            uniforms.focus.value=focus;
            // Texels of the sky to a pixel, as a level of detail.
            uniforms.blur.value=Math.max(0,Math.log2(Math.min(uniforms.clouds.value.image?.width || 1,renderer.capabilities.maxTextureSize)/turn/(reach*scale*ratio)));
            // Up close, let the far side of the tree recede sooner.
            uniforms.haze.value=[1300-650*near,0.55+0.2*near];
            uniforms.leafBand.value=clear.leaf;
            uniforms.woodBand.value=clear.wood;
            for (const group of [wood,faded]) {
                group.scale.set(radial,1,radial);
                for (const mesh of group.children) mesh.visible=mesh.userData.level<=generation;
            }
            // The whole tree casts the shadow, also while part of it is faded.
            faded.visible=false;
            pass.value=0;
            let shape=radial+'/'+generation;
            for (let i=3;i<lightingData.length;i+=4) if (!lightingData[i]) shape+=','+i;
            if (shape!==baked) hill.bake(scene);
            baked=shape;
            faded.visible=calm>0;
            pass.value=calm>0 ? 1 : 0;
            camera.position.copy(eye).multiply(wood.scale);
            camera.rotation.set(0,yaw,0);
            camera.near=Math.min(100,reach*0.08);
            camera.fov=2*Math.atan(height/(2*reach*scale))*180/Math.PI;
            camera.setViewOffset(width,height,width/2-ox,height/2-oy,width,height);
            renderer.render(scene,camera);
        },
        // The breeze moves only the scenery. Pins, names and camera stay put.
        blow(seconds,strength) {
            hill.blow(seconds,strength);
            return pace.share>0;
        },
        refresh(now) {
            pace.frame(now);
            renderer.render(scene,camera);
        }
    };
}
