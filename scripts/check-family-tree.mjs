import {readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {familyTree, connection, rootPath, kinship, searchFamily, years} from '../website/family-tree/js/family.js';
import {Ray, Vector3} from '../website/eureka/vendor/three-0.188.0.min.js';
import {distance, initial, layout, levelHeight, projection, reachAt, turn, twigWidth, angleDelta, facing} from '../website/family-tree/js/layout.js';
import {approach, closest, flight, hub, orbit, place, refocus} from '../website/family-tree/js/camera.js';
import {allowedView, bearing, branchDepth, exposure, familyBranch, frame} from '../website/family-tree/js/branches.js';
import {buildSurfaces, pacer} from '../website/family-tree/js/mesh.js';
import {sightlines} from '../website/family-tree/js/sight.js';
import {specimens} from '../website/family-tree/js/wood.js';
import {routePoints} from '../website/family-tree/js/trail.js';
import {nameplates} from '../website/family-tree/js/labels.js';
import {buildings, height, landmarks, meter, radii, survey, toward, trees} from '../website/family-tree/js/place.js';
import {bottom, overhead, shrink, top} from '../website/family-tree/js/air.js';

const data = JSON.parse(readFileSync('website/family-tree/data/family.json','utf8'));
const ids = new Set(data.people.map(p=>p.id));
assert.equal(ids.size, data.people.length, 'Duplicate person ID');
for (const p of data.people) {
    assert.ok(p.name && !('private' in p), 'Omit private entries entirely');
    const birthYears = p.born?.match(/\d{4}/g) || [];
    if (birthYears.some(y=>Number(y)>=1930)) {
        const deathYear = Number(p.died?.match(/\d{4}/)?.[0]);
        assert.ok(deathYear>=Math.max(...birthYears),p.id+' needs death evidence');
        assert.ok(p.sources?.length || /^c\d+$/.test(p.id),'Missing source for death');
    }
    if (p.grandparents) assert.ok(!p.parents,'Use a gap only for an omitted parent');
    const relatives = [...(p.parents || []),...(p.grandparents || []),p.partner].filter(Boolean);
    assert.equal(new Set(relatives).size,relatives.length,p.id);
    for (const id of relatives) assert.ok(ids.has(id) && id!==p.id,p.id+' → '+id);
    for (const key of p.sources || []) assert.ok(data.sources[key],p.id+' source '+key);
    if (p.link==='record') assert.ok(p.sources?.length,p.id+' needs a citation');
}

const tree = familyTree(data);
const get = id=>tree.byId.get(id);
const route = (a,b)=>connection(get(a),get(b));
assert.deepEqual(tree.line.map(p=>p.name),['Michael Andreas Isaak','Karl Isaak','Gottlieb Isaak','David Isaak','Albert Isaak','Allegra McBirney']);
assert.deepEqual(tree.root.accounts.map(a=>a.name),['Johann Michel Isaak','Andreas Isaak']);
assert.deepEqual(tree.people.filter(p=>p.generation===1),[tree.root]);
assert.ok(tree.root.children.every(child=>child.link==='possible'));
assert.deepEqual(route('c117','c211').map(s=>s.edge.status),Array(4).fill('record'));
assert.equal(route('c152s','c211').length,3);
assert.equal(route('c276s','c276t').length,2);
assert.equal(kinship(route('c152','c211')),'Great-grandparent and descendant');
assert.equal(kinship(route('c209','c210')),'Shared parent');
assert.equal(kinship(route('c210','c222')),'First cousins');
assert.equal(kinship(route('c222','c211')),'First cousins once removed');
assert.equal(kinship(route('c276s','c276t')),'Connected by marriage');
assert.equal(get('c319').children.length,11);
assert.equal(get('gottlieb1872').parents[0].id,'c319');
assert.equal(get('c475').children.length,14);
assert.equal(get('c207').children.length,5);
assert.equal(get('c46').children.length,5);
assert.equal(get('c46').children.map(p=>p.id).join(','),'c58,c117,c297,c948,c957');
assert.equal(get('c461').children.length,0,'Do not add placeholders for undated recent descendants');
assert.equal(tree.generations,6);
assert.ok(!get('c761') && !get('c825'),'Keep the two seventh-generation profiles out of the public tree');
assert.equal(get('c210').died,'April 16, 1975');
assert.equal(years(get('c210')),'1887–1975');
const alice=get('alice1921');
assert.equal(alice.name,'Alice Isaak');
assert.equal(alice.born,'May 8, 1921');
assert.equal(alice.generation,6);
assert.equal(alice.direct,false);
assert.deepEqual(alice.parents.map(p=>p.id),['c210','c210r']);
for (const parent of alice.parents) {
    assert.deepEqual(parent.children.map(p=>p.id),['alice1921','c211']);
}
assert.equal(kinship(route('alice1921','c211')),'Shared parent');
assert.equal(searchFamily(tree.people,'Alice Lamson')[0],alice);
assert.equal(years(get('c609')),'b. 1929');
assert.ok(!get('c430'),'The revised birth year puts this entry beyond the publication cutoff');
assert.equal(get('c743').born,'December 24, 1928');
for (const [id,year,source] of [['c714',2003,'isaakIndex'],['c799',1975,'richterIndex']]) {
    assert.ok(get(id).died.endsWith(String(year)));
    assert.ok(get(id).sources.includes(source));
}
for (const parent of ['c631','c778']) {
    assert.deepEqual(get(parent+'s').children.map(p=>p.id),get(parent).children.map(p=>p.id));
}
assert.equal(get('c464').generation,5);
assert.equal(get('c464').mark,6);
assert.equal(kinship(route('c207','alice1921')),'Grandparent and grandchild');
for (const [id,children] of Object.entries(data.chartOrder)) {
    const arranged = get(id).children.map(p=>p.id).filter(key=>children.includes(key));
    assert.deepEqual(arranged,children);
}
assert.equal(searchFamily(tree.people,'Michael Andreas').length,1);
assert.equal(searchFamily(tree.people,'46')[0].id,'c46');
assert.equal(searchFamily(tree.people,'c58')[0].id,'c58');
assert.equal(searchFamily(tree.people,'David Isaak 1860')[0].id,'c207');
assert.equal(searchFamily(tree.people,'SOPHIA WUDEL').length,2);
assert.equal(searchFamily(tree.people,'salmon isaak').length,2);

// Keep chart readings and documented variants searchable on the same profile.
for (const [id,name,variant] of [
    ['c175','Elizabeth Pfeifer'], ['c175s','Phil Pfeifer'], ['c176s','Minnie Albrecht'],
    ['c276s','Louisa Pittschler','Louise W. Pitzschler'], ['c342s','… Nesler'],
    ['c384','Jacob (Jakie) Isaak','Jakie'], ['c484','Reinhold Isaak','Reinhold L. Isaak'],
    ['c683s','Martha Wiedrick','Martha Wiedrich'], ['c741s','Emma Mauchau','Emma Machau'],
    ['c831s','Lea Wergala','Lea Wegerle'], ['c631s','Reinhold Guenthner','Reinhold Guenther'],
    ['c778s','Adam Guenthner','Adam Guenther']
]) {
    assert.equal(get(id).name,name);
    if (variant) assert.equal(searchFamily(tree.people,variant)[0].id,id);
}
for (const name of ['Maria Mueller','Marie Mueller','Maria Muller','Marie Miller','Maria Miller']) {
    assert.equal(searchFamily(tree.people,name)[0].id,'c220s');
}
assert.equal(get('c194s').name,'Gladys Sierwald?','Preserve the unresolved chart reading');

layout(tree);
const camera = initial;
const viewport = {cx:640,cy:420,unit:1,radial:1};
const lens = projection(camera,viewport);
// At the narrowest phone layout the sisters used to project onto one dot.
const phone = projection(camera,{cx:160,cy:270,unit:0.26,radial:0.57});
assert.ok(Math.abs(phone.project(alice.pos).x-phone.project(get('c211').pos).x)>20);
const copy = familyTree(data);
layout(copy);
for (const p of tree.people) {
    assert.ok(route('c211',p.id),'Unreachable '+p.id);
    assert.deepEqual(p.pos,copy.byId.get(p.id).pos,'Unstable layout '+p.id);
    if (p.partner) {
        for (const q of tree.people) {
            if (p===q || p.generation!==q.generation) continue;
            assert.ok(Math.hypot(p.pos.x-q.pos.x,p.pos.z-q.pos.z)>=24,p.id+' too close to '+q.id);
        }
    }
    assert.ok(Object.values(lens.project(p.pos)).every(Number.isFinite),p.id);
}
// A level orbit must preserve each generation’s height, including spouses.
for (const p of tree.people) {
    assert.equal(p.pos.y,levelHeight(p.generation));
    for (const child of [...p.children,...p.grandchildren]) {
        assert.ok(p.pos.y<child.pos.y,p.id+' should be below '+child.id);
    }
    const steps=rootPath(tree,p);
    if (p===tree.root) {
        assert.equal(steps.length,0);
        continue;
    }
    assert.equal(steps.at(-1).person,p);
    assert.equal(steps[0].edge.status,'possible');
    const trail=routePoints(tree,steps);
    assert.equal(trail[0],tree.root.pos);
    assert.equal(trail.at(-1),p.pos);
    // Every joint is contiguous and the pulse visits each named ancestor
    // in order, including the final connector when following a marriage.
    let index=0;
    for (const step of steps) {
        index=trail.indexOf(step.person.pos,index);
        assert.ok(index>=0,p.id+' disconnected from '+step.person.id);
    }
}
assert.equal(tree.branches.filter(b=>b.child && !b.partner).length,
    tree.people.filter(p=>p.parents.length || p.grandparents.length).length);

// The principal limbs must surround the trunk, not share a plane.
const angles=tree.root.children.map(p=>Math.atan2(p.pos.z-tree.root.pos.z,
    p.pos.x-tree.root.pos.x)).sort((a,b)=>a-b);
const gaps=angles.map((a,i)=>(angles[i+1] ?? angles[0]+turn)-a);
assert.ok(Math.min(...gaps)>0.55 && Math.max(...gaps)<Math.PI*0.72);
const model=specimens(tree);
const bole=model.wood.find(p=>p.trunk);
assert.ok(Math.max(...bole.radii)>80);
assert.ok(model.leaves.length>1000);
for (const part of model.wood) {
    assert.equal(part.points.length,part.radii.length);
    assert.ok(part.radii.every(r=>Number.isFinite(r) && r>0));
    assert.ok(part.points.every(p=>[p.x,p.y,p.z].every(Number.isFinite)));
}
for (const {center,angle,length,tilt} of model.leaves) {
    assert.ok([center.x,center.y,center.z,angle,length,tilt].every(Number.isFinite));
}
// The camera stays upright. Perspective makes a near point larger while
// preserving the 3D elevation of each generation through a complete turn.
for (const radial of [0.57,1,1.16]) {
    const view={...viewport,radial};
    const front=projection(initial,view);
    for (let i=0;i<=12;i++) {
        const eye=projection({...initial,yaw:initial.yaw+turn*i/12},view);
        assert.equal(eye.eye.y,front.eye.y);
        for (const p of tree.people) {
            const point=eye.project(p.pos);
            if (i===12) {
                assert.ok(Math.abs(point.x-front.project(p.pos).x)<1e-8);
                assert.ok(Math.abs(point.y-front.project(p.pos).y)<1e-8);
            }
        }
    }
    const close=front.project({x:0,y:700,z:500});
    const far=front.project({x:0,y:700,z:-500});
    assert.ok(close.perspective>far.perspective && close.y<far.y);
}
// The hill. Roots reach the ground however narrow the crown is drawn.
const roots=model.wood.filter(p=>!p.owner && !p.trunk && p.points.at(-1).y<100);
assert.ok(roots.length>4);
for (const radial of [0.57,1,1.16]) {
    const under=p=>p.y-height(p.x*radial,p.z*radial);
    assert.ok(bole.points.some(p=>under(p)<0),'The trunk should start below the grass');
    for (const root of roots) {
        assert.ok(under(root.points.at(-1))<0,'A root ends in the air');
    }
}
// The survey: the hill drops to the lakes in the west and Tenth Street runs on
// a bank along the east side. The camera circles above all of it.
assert.ok(survey(270,1000)<-8 && survey(270,1000)>-16);
assert.ok(survey(90,108)-survey(90,96)>0.8,'The road bank is missing');
// Readings from the cemetery dossier's own elevation table and its road to
// town, in feet. The knoll under the tree is at 1,866.
for (const [north,west,feet] of [[45.7655,99.6247,1875],[45.7635,99.6247,1867],[45.7610,99.6247,1872],
    [45.7581,99.6266,1853.4],[45.7577,99.6251,1854.7],[45.7573,99.6242,1868.5],[45.7569,99.6260,1865.7],[45.7569,99.6254,1858.8],
    [45.7566,99.6266,1856.9],[45.7562,99.6263,1859.5],[45.7558,99.6266,1866.5],[45.7558,99.6242,1867.3]]) {
    const y=(north-45.75693)*111150, x=(99.62615-west)*77750;
    const rise=survey((Math.atan2(x,y)*180/Math.PI+360)%360,Math.hypot(x,y));
    assert.ok(Math.abs(rise-(feet-1866)*0.3048)<1.2,'Wrong height at '+north+', '+west+': '+rise);
}
for (let bearing=0;bearing<360;bearing+=5) {
    const {x,z}=toward(bearing,distance);
    assert.ok(height(x,z)<260,'The hill reaches the camera');
    for (const r of radii.slice(1)) {
        const here=survey(bearing,r);
        for (const near of [survey(bearing+359.99,r),survey(bearing,r*0.9999),survey(bearing,r*1.0001)]) {
            assert.ok(Math.abs(here-near)<0.2 && Math.abs(here)<60,'A gap in the survey');
        }
    }
}
// The sky is fixed to the land. Every part of it moves by the same amount as the
// view turns, and only the west gets the sunset.
for (let bearing=0;bearing<360;bearing+=0.5) {
    const here=overhead(bearing), next=overhead(bearing+0.01);
    assert.ok(here[0].share===1 && here.every(s=>s.at>=0 && s.at<1));
    for (const {at,sunset,share} of here) {
        const then=next.find(s=>s.sunset===sunset);
        if (then) assert.ok(Math.abs(((then.at-at)*360+540)%360-180-0.01*shrink)<1e-6,'The sky slips over the land at '+bearing+'°');
        if (sunset && share>0.01 && Math.abs(at*360-275)<8) assert.ok(Math.abs(bearing-285)<4,'The sun sets at '+bearing+'°');
    }
}
const [dusk]=overhead(285);
assert.ok(dusk.sunset && Math.abs(dusk.at*360-275)<2,'The sunset is missing');
// The pictures of the sky cover the heights that the shader expects.
for (const name of ['sky','sky-small']) {
    const file=readFileSync('website/family-tree/img/'+name+'.webp');
    const [w,h]=[file.readUInt16LE(26),file.readUInt16LE(28)];
    assert.ok(Math.abs(h/w*turn-(top-bottom))<0.005,name+' has the wrong shape');
}
assert.ok(trees.length>1000 && buildings.length>100);
for (const t of [...trees,...buildings,...landmarks]) {
    assert.ok([t.x,t.y,t.z,t.w,t.h].every(Number.isFinite) && t.h>0 && t.h<45*meter);
    assert.ok(Math.hypot(t.x,t.z)>distance+300,'Too close to the camera');
}
// From every side the horizon lies under the second generation, so the names
// have the sky behind them.
for (const radial of [0.57,1]) {
    const view={...viewport,radial};
    for (let yaw=0;yaw<360;yaw+=10) {
        const eye=projection({...initial,yaw:yaw*Math.PI/180},view), fork=eye.project({x:0,y:levelHeight(2),z:0}).y;
        for (let side=-15;side<=15;side+=5) for (let r=9000;r<15000*meter;r*=1.12) {
            const {x,z}=toward(23-yaw+side,r), p=eye.project({x:x/radial,y:height(x,z),z:z/radial});
            assert.ok(p.y>fork+20,'The horizon rises into the crown at '+yaw+'°');
        }
    }
}
// Eureka is in the opening view, with the water tower west of the elevator.
const [tower,elevator]=landmarks.map(t=>projection(initial,{cx:720,cy:420,unit:0.6}).project(t).x);
assert.ok(tower>0 && tower<660 && elevator>tower && elevator<1440,'The town should show in the opening view');

// Only a slow device gives up grass. Slow scrolling draws other frames between
// the breeze's, which must not count.
function paced(gap,between) {
    const pace=pacer(()=>{});
    for (let now=0;now<20000;now+=gap) {
        if (between) pace.skip();
        pace.frame(now);
    }
    return pace.share;
}
assert.equal(paced(33),1);
assert.equal(paced(66,true),1,'Slow scrolling should leave the grass alone');
assert.equal(paced(90),0);
assert.equal(paced(430),0,'The slowest devices need it most');

const surfaces=buildSurfaces(model,tree.generations);
const sight=sightlines(surfaces);
const view={...allowedView(tree,tree.generations),...viewport,right:1280,top:110,bottom:710};
assert.ok(Math.abs(tree.sectors.reduce((n,s)=>n+s.span,0)-turn)<1e-8);
const assigned=new Set();
for (const [i,sector] of tree.sectors.entries()) {
    const branch=familyBranch(tree,sector.person);
    assert.equal(facing(tree,sector.yaw),i);
    assert.equal(facing(tree,sector.yaw+turn),i);
    assert.equal(exposure(tree,sector.person,projection({...initial,yaw:sector.yaw},view)).label,1);
    const local=branchDepth(branch,projection({...initial,yaw:sector.yaw+Math.PI},view));
    assert.ok([...branch.members].some(p=>local(p).label===1));
    for (const p of branch.members) {
        assert.ok(!assigned.has(p),p.id+' appears in multiple families');
        assigned.add(p);
        assert.equal(p.branch,i);
        assert.ok(Math.abs(angleDelta(bearing(p),sector.yaw))<=sector.span/2);
        const back=exposure(tree,p,projection({...initial,yaw:sector.yaw+Math.PI},view));
        assert.equal(back.pin,0);
        assert.equal(back.label,0);
    }
    for (const b of tree.branches) assert.equal(branch.branches.has(b),b.sector===i);
}
assert.equal(assigned.size,tree.people.length-1);
assert.equal(familyBranch(tree,get('c211')).root,get('c210'));
assert.ok(familyBranch(tree,get('c211')).members.has(alice));

// A point behind the trunk is hidden even when there's no other label.
assert.equal(sight.visible(lens,{x:0,y:77,z:-400},view,null),false);
assert.equal(sight.visible(lens,{x:0,y:77,z:350},view,null),true);
let blocked=0;
for (const p of tree.people) {
    if (exposure(tree,p,lens).label && !sight.visible(lens,p.pos,view,p)) blocked++;
    const route=[tree.root,...rootPath(tree,p).map(s=>s.person)];
    const tablet={...view,unit:0.70,radial:0.65,right:438,cx:219,top:135,bottom:912,cy:523.5};
    const household=p.edges.map(e=>e.person);
    const target=frame(tree,tablet,sight,route,[p,...route],[],initial.yaw,household);
    const shot=projection(target,tablet);
    const projected=shot.project(p.pos);
    assert.ok(projected.x>0 && projected.x<tablet.right && projected.y>tablet.top && projected.y<tablet.bottom,
        p.id+' hidden by the profile panel or header');
    assert.ok(exposure(tree,p,shot).label>0.4,p.id+' faces away after selection');
    assert.ok(sight.visible(shot,p.pos,tablet,p),p.id+' obstructed after selection');
    if (p!==tree.root) assert.equal(facing(tree,shot.outlook),p.branch,p.id+' wrong branch after search');
}
assert.ok(blocked>0,'The canopy should obscure some forward-facing markers');
const first = lens.project(get('c319').pos);
const rotated = projection({...camera,yaw:0.8},viewport).project(get('c319').pos);
assert.notEqual(first.depth,rotated.depth);
assert.notEqual(first.x,rotated.x);

// Moving in. Each check runs on a desktop and a narrow phone layout.
const desktop={...allowedView(tree,tree.generations),unit:0.58,radial:1.16,cx:720,cy:436,right:1440,top:83,bottom:790,floor:890};
const narrow={...desktop,unit:0.3685,radial:0.57,cx:195,cy:393,right:390,top:94,bottom:692,floor:834,mobile:true};
const near=(a,b,most,message)=>assert.ok(Math.abs(a-b)<=most,message+': '+a+' and '+b);
const on=(camera,shape,pos)=>projection(camera,shape).project(pos);
// Scroll toward a person in small steps with the pointer on the pin.
function visit(id,shape,times,start={...initial,yaw:tree.sectors[get(id).branch].yaw}) {
    const point=get(id).pos, {x,y}=on(start,shape,point);
    let camera=start;
    for (let i=0;i<12;i++) camera=approach(camera,shape,{point,x,y},times**(1/12),initial);
    return camera;
}
const lineage=['c117','c207','c211'], crown=['c465','c92','c303'];
for (const shape of [desktop,narrow]) {
    // The opening composition, from every side, is the one it always was.
    for (let i=0;i<8;i++) {
        const yaw=turn*i/8, far=projection({...initial,yaw},shape), c=Math.cos(yaw), s=Math.sin(yaw);
        for (const {pos} of tree.people) {
            const size=4300/(4300-(pos.z*c+pos.x*s)*shape.radial), {x,y}=far.project(pos);
            near(x,shape.cx+(pos.x*c-pos.z*s)*shape.radial*shape.unit*size,1e-6,'Opening view');
            near(y,shape.cy-(pos.y-500)*shape.unit*size,1e-6,'Opening view');
        }
        assert.deepEqual([far.near,far.slim(3000),...far.clear.leaf],[0,1,0,0],'Nothing should fade from afar');
    }
    for (const id of [...lineage,...crown]) {
        const person=get(id), start={...initial,yaw:tree.sectors[person.branch].yaw}, spot=on(start,shape,person.pos);
        let camera=start, away=Infinity, size=0;
        for (let i=0;i<40;i++) {
            camera=approach(camera,shape,{point:person.pos,...spot},1.1,initial);
            const lens=projection(camera,shape), {x,y}=lens.project(person.pos);
            near(x,spot.x,1e-6,id+' slid sideways while approaching');
            near(y,spot.y,1e-6,id+' slid up or down while approaching');
            const range=lens.range(person.pos), scale=lens.scale*lens.project(person.pos).perspective;
            assert.ok(range<=away+1e-6 && scale>=size-1e-6,'Zooming in should always move closer to '+id);
            assert.ok(range>150,'Stop short of '+id);
            away=range;
            size=scale;
            // The lens widens, but never enough to bend the edges of the view.
            assert.ok(shape.cx/(lens.scale*lens.reach)<0.62,'Exaggerated perspective');
        }
        assert.ok(away<4300/12,'Zooming in should walk most of the way to '+id);
        // Look around it: the subject keeps its place and its name from any side.
        const pivot=hub(camera,shape,initial,person.pos);
        for (let i=0;i<24;i++) {
            const turned=orbit(camera,pivot,turn*i/24), {x,y}=on(turned,shape,person.pos);
            near(x,spot.x,1e-6,id+' swept away by a turn');
            near(y,spot.y,1e-6,id+' swept away by a turn');
            assert.equal(exposure(tree,person,projection(turned,shape)).label,1,id+' unnamed from behind');
        }
        // A new subject at another depth never moves the picture.
        const other=refocus(camera,shape,get('c319').pos);
        for (const p of tree.people) {
            if (projection(camera,shape).range(p.pos)<10) continue;
            const a=on(camera,shape,p.pos), b=on(other,shape,p.pos);
            near(a.x,b.x,1e-6*Math.max(1,Math.abs(a.x)),'Jump on a new subject');
            near(a.y,b.y,1e-6*Math.max(1,Math.abs(a.y)),'Jump on a new subject');
        }
        // Backing out from a corner still ends on the whole tree.
        let out=camera, last=Infinity;
        for (let i=0;i<60;i++) {
            const lens=projection(out,shape), x=shape.right*0.2, y=shape.top+80;
            out=approach(out,shape,{point:lens.at(x,y),x,y},0.9,initial);
            assert.ok(out.zoom<=last+1e-9,'Zooming out should never move in');
            last=out.zoom;
        }
        for (const key of ['x','y','z']) near(out[key],initial[key],0.1,'Backing out should center the whole tree');
        near(out.stretch,1,0.001,'Backing out should restore the lens');
        near(projection(out,shape).eye.y,500,0.1,'Backing out should restore the height of the eye');
        assert.ok(out.zoom>0.6,'The whole tree should stay a useful size');
        // Dragging holds on to the point under the pointer.
        const held=place(camera,shape,person.pos,shape.cx+40,shape.cy-30);
        near(on(held,shape,person.pos).x,shape.cx+40,1e-6,'Drag');
        near(on(held,shape,person.pos).y,shape.cy-30,1e-6,'Drag');
    }
    // An isolated family and a tree cut off at an early generation have a home
    // of their own to back out to.
    const johann=familyBranch(tree,get('c297')), members=[...johann.members];
    const family=frame(tree,{...shape,...allowedView(tree,tree.generations,johann)},sight,members,
        [johann.root,...johann.root.limbs],[johann.root.pos,...members.map(p=>p.pos)],tree.sectors[johann.root.branch].yaw);
    for (const home of [family,{...initial,y:300,zoom:1.6}]) {
        const point=get('c297').pos, spot=on(home,shape,point);
        let camera=approach(home,shape,{point,...spot},4,home);
        near(on(camera,shape,point).x,spot.x,1e-6,'Approach from a closer home');
        for (let i=0;i<60;i++) {
            const x=shape.right*0.8, y=shape.bottom-60;
            camera=approach(camera,shape,{point:projection(camera,shape).at(x,y),x,y},0.9,home);
        }
        for (const key of ['x','y','z']) near(camera[key],home[key],0.1,'Backing out should center the family in focus');
        near(camera.zoom,home.zoom*0.7,0.001,'Backing out should stop just beyond the family in focus');
    }
    // A pinch works from where it began. Closing the fingers bit by bit never
    // makes the picture snap, not even on the way past the whole tree.
    for (const times of [1.2,2,5]) {
        const start=visit('c207',shape,times), x=shape.right*0.3, y=shape.top+120;
        const pinch=k=>approach(start,shape,{point:projection(start,shape).at(x,y),x,y},k,initial);
        let last=pinch(1);
        for (let k=0.999;k>0.1;k*=0.999) {
            const next=pinch(k);
            for (const id of ['c117','c207','c319']) {
                const a=on(last,shape,get(id).pos), b=on(next,shape,get(id).pos);
                assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<4,'Pinching out from '+times+' snapped at '+k);
            }
            last=next;
        }
    }
    // Taking hold of a near or far branch of the whole tree leaves the number
    // of names alone, since nothing has moved yet.
    for (const id of ['c207','c319','c465','c297']) near(projection(refocus(initial,shape,get(id).pos),shape).power,
        projection(initial,shape).power,1e-9,'A new subject from afar should not change the detail');
    // Close views on opposite sides are joined by a flight around the outside.
    const from=visit('c92',shape,8), to=visit('c465',shape,8), path=flight(from,to,shape);
    const parts=Array.from({length:61},(_,i)=>path(i/60));
    assert.deepEqual(parts.at(-1),to);
    for (const key of Object.keys(initial)) near(parts[0][key],from[key],1e-9,'Flights start from the present view');
    assert.ok(Math.min(...parts.map(c=>c.zoom))<1.6,'Step back to cross the tree');
    for (const [i,c] of parts.entries()) if (i) assert.ok(Math.abs(Math.log(c.zoom/parts[i-1].zoom))<0.25,'Flights should be smooth');
}
// Moving in separates a crowded fork. Compare with the former long lens at the
// same magnification, looking at the same person, and count crowded pairs.
{
    let before=0, after=0;
    for (const id of crown) {
        const person=get(id), camera=visit(id,desktop,4), lens=projection(camera,desktop), {scale}=lens;
        const spot=lens.project(person.pos), c=Math.cos(camera.yaw), s=Math.sin(camera.yaw);
        const image=p=>{
            const size=4300/(4300-(p.z*c+p.x*s)*1.16);
            return {size,x:(p.x*c-p.z*s)*1.16*size,y:-(p.y-500)*size};
        };
        const center=image(person.pos), k=scale/center.size;
        const old=pos=>{
            const {x,y}=image(pos);
            return {x:spot.x+(x-center.x)*k,y:spot.y+(y-center.y)*k};
        };
        // The same people for both lenses: those the reader could name here.
        const group=tree.people.filter(p=>p.branch===person.branch && exposure(tree,p,lens).label>0.3 && sight.visible(lens,p.pos,desktop,p));
        assert.ok(group.length>12,'Too few people around '+id);
        const crowded=at=>{
            const spots=group.map(p=>at(p.pos));
            return spots.reduce((n,a,i)=>n+spots.slice(i+1).filter(b=>Math.hypot(a.x-b.x,a.y-b.y)<40).length,0);
        };
        before+=crowded(old);
        after+=crowded(lens.project);
    }
    assert.ok(after<before*0.6,'Moving in should separate a crowded fork: '+after+' close pairs instead of '+before);
    console.log('Pins within 40 px of each other in three crowded forks:',before,'with the long lens,',after,'moving in');
}
// From among the branches, sight lines must still meet every leaf and limb.
// Check the hierarchy against a plain search of all triangles.
{
    const ray=new Ray(), corners=[new Vector3(),new Vector3(),new Vector3()], core=new Vector3(), hit=new Vector3();
    let hidden=0, cleared=0;
    // From the last angle some limbs pass right in front of the eye.
    for (const [id,angle] of [['c207',0.4],['c465',0.4],['c297',5.2]]) {
        const camera=orbit(visit(id,desktop,closest),get(id).pos,angle), lens=projection(camera,desktop);
        const bark=(lens.clear.wood[0]+lens.clear.wood[1])/2;
        for (const p of tree.people.filter((p,i)=>i%24===0 && lens.range(p.pos)>1)) {
            ray.origin.copy(lens.eye);
            ray.direction.copy(p.pos).sub(ray.origin).normalize();
            const length=ray.origin.distanceTo(p.pos);
            let nearest=length, found=null;
            for (const {geometry,groups} of surfaces) {
                const points=geometry.getAttribute('position'), cores=geometry.getAttribute('core');
                for (const group of groups) {
                    const slim=group.leaf || group.radius<twigWidth;
                    for (let i=group.start;i<group.end;i+=3) {
                        for (let k=0;k<3;k++) {
                            corners[k].fromBufferAttribute(points,geometry.index.array[i+k]);
                            if (!slim) continue;
                            core.fromBufferAttribute(cores,geometry.index.array[i+k]);
                            corners[k].sub(core).multiplyScalar(lens.slim(lens.range(core))).add(core);
                        }
                        if (!ray.intersectTriangle(...corners,!group.leaf,hit)) continue;
                        const away=ray.origin.distanceTo(hit);
                        if (away>=nearest) continue;
                        if (!slim && lens.range(hit)<bark) { cleared++; continue; }
                        nearest=away;
                        found=group;
                    }
                }
            }
            const part=sight.first(lens,p.pos,desktop);
            assert.ok(part?.owner===found?.owner && !part===!found,p.id+' judged differently from inside the crown at '+id);
            // Only the bark of a person's own fork may cover the pin.
            const fork=found && !found.leaf && (found.owner?.child===p || found.owner?.parent===p || (found.trunk && p===tree.root));
            assert.equal(sight.visible(lens,p.pos,desktop,p),!found || !!fork && length-nearest<found.radius*3.4+3,
                p.id+' shown or hidden wrongly from inside the crown at '+id);
            if (part) hidden++;
        }
    }
    assert.ok(hidden>5,'Limbs should still hide people up close');
    assert.ok(cleared>0,'A limb in front of the eye should make way');
}
// Names keep their places. Drag the real tree one pixel at a time through a
// simulated clock and count each name that arrives, leaves or changes spots.
const landmark=p=>p.direct || (p.generation===2 && !p.partner);
function drag(start,path=new Set(),shape={},subject=tree.root) {
    const stage={...view,unit:0.58,cx:720,cy:420,right:1440,floor:890,...shape,
        blocks:shape.blocks || [{left:43,top:27,right:323,bottom:140,width:280},{left:1081,top:813,right:1397,bottom:859,width:316}]};
    const target={...initial,...start}, pivot=hub(target,stage,initial,subject.pos);
    let now=1000, eye, held=new Set(), last=new Map(), visible;
    const names=nameplates({
        landmark, standing:p=>path.has(p) ? 2 : 0,
        admits:(p,up)=>p.screen.label>=0.08 && (path.size ? path.has(p) : target.zoom*p.screen.perspective*(up ? 1.18 : 1)>=
            (landmark(p) || p.mass>=9 || p.generation===6 ? 0.44 : p.partner ? 1.52 : p.mass>1 ? 1.26 : 2.15)),
        text:(p,dated)=>({w:Math.ceil(p.name.length*6.9)+14,h:path.size && !dated ? 24 : 39,dated,roomy:p.mass>8 || p.generation===2,through:p.direct}),
        clear:p=>sight.around(eye,p,stage)>=3
    });
    function show() {
        eye=projection(target,stage);
        const people=tree.people.filter(p=>{
            const s=p.screen=eye.project(p.pos), zone=exposure(tree,p,eye);
            Object.assign(s,zone,{rank:(path.has(p) ? 100 : landmark(p) ? 11 : 0)+Math.log(p.mass+1)*2+zone.label*5+s.depth/160});
            return s.x>=0 && s.x<=stage.right && s.y>=0 && s.y<=900 && zone.pin &&
                (sight.visible(eye,p.pos,stage,p) || (names.up(p) && sight.around(eye,p,stage)));
        });
        visible=people;
        const {list}=names.arrange(people,stage,{now,held,still:true,stage:[],limit:15*Math.min(1.7,eye.power)});
        const current=new Map(list.map(box=>[box.p,box]));
        let changes=0;
        for (const [p,box] of current) if (last.get(p)?.spot!==box.spot) changes++;
        for (const p of last.keys()) if (!current.has(p)) changes++;
        for (const [i,a] of list.entries()) {
            assert.ok(people.includes(a.p),a.p.id+' is named but hidden');
            for (const b of list.slice(i+1)) {
                assert.ok(a.l+a.w-b.l<=3 || b.l+b.w-a.l<=3 || a.t+a.h-b.t<=3 || b.t+b.h-a.t<=3,a.p.id+' overlaps '+b.p.id);
            }
        }
        last=current;
        return changes;
    }
    show();
    return {
        names, held, show, get lens() {return eye;}, get shown() {return last;}, get visible() {return visible;},
        turn(pixels,wait=16) {
            Object.assign(target,orbit(target,pivot,-pixels*0.006));
            now+=wait;
            return show();
        },
        rest() {now+=400; return show();}
    };
}
// Among the branches of Johann's crown, turning about the person approached.
const crowded=visit('c465',{...view,unit:0.58,cx:720,cy:420},2.6);
for (const start of [{},crowded]) {
    const hand=drag(start,undefined,undefined,start.zoom ? get('c465') : tree.root);
    assert.equal(hand.rest(),0,'The first arrangement should already be complete');
    assert.ok(hand.shown.size>=8,'Too few names to test');
    const opening=[...hand.shown].map(([p,box])=>p.id+box.spot).sort();
    let nudges=0, sweep=0;
    for (const step of [1,1,1,1,-1,-1,-1,-1]) nudges+=hand.turn(step,400);
    assert.ok(nudges<=(start.zoom ? 5 : 0),nudges+' changes from single-pixel turns');
    for (let i=0;i<100;i++) sweep+=hand.turn(i<50 ? 1 : -1);
    // When every frame placed the names afresh, a browser trace of two such
    // sweeps in the crowded view counted over a thousand changes.
    assert.ok(sweep<=(start.zoom ? 40 : 6),sweep+' changes in a slow sweep');
    hand.names.refresh();
    hand.show();
    assert.deepEqual([...hand.shown].map(([p,box])=>p.id+box.spot).sort(),opening,'The same view should come out the same');
}
{
    // A name under the pointer or keyboard focus outlasts its neighbors.
    const hand=drag(crowded,undefined,undefined,get('c465'));
    const [followed]=[...hand.shown.values()].filter(box=>Math.abs(box.p.screen.x-720)<250 && box.p.screen.label===1)
        .sort((a,b)=>a.p.screen.rank-b.p.screen.rank);
    hand.held.add(followed.p);
    for (let i=0;i<25;i++) {
        hand.turn(1);
        assert.ok(hand.shown.has(followed.p) || !sight.around(hand.lens,followed.p,view),'The followed name should stay up');
    }
    // Hovering over a dot that faces away must not create an invisible name.
    const still=drag({}), away=still.visible.filter(p=>p.screen.label<0.08);
    assert.ok(away.length>10);
    for (const p of away) {
        still.held.add(p);
        still.show();
        assert.ok(!still.shown.has(p),p.id+' has an invisible name');
        still.held.clear();
    }
    // Once two namesakes are up, at least one of them is told apart.
    const twins=[...still.shown.values()].filter((a,i,all)=>all.some(b=>b!==a && b.p.name===a.p.name));
    assert.ok(twins.length>1 && twins.some(box=>box.text.dated),'Namesakes should differ');

    // On a phone above the open panel, everyone on a selected path who can
    // be seen has a name.
    const phone={unit:0.3685,radial:0.57,right:390,cx:195,cy:262,top:94,bottom:430,floor:428,mobile:true,
        blocks:[{left:16,top:14,right:182,bottom:92,width:166},{left:205,top:14,right:374,bottom:50,width:169}]};
    for (const p of tree.people.filter((p,i)=>p.direct || i%12===0)) {
        if (p===tree.root) continue;
        const steps=rootPath(tree,p), route=[tree.root,...steps.map(s=>s.person)];
        const household=p.edges.map(e=>e.person);
        const shot=drag(frame(tree,{...view,...phone},sight,route,[p,...household,...route],routePoints(tree,steps),
            initial.yaw,household),new Set(route),phone);
        for (const q of route) assert.ok(shot.shown.has(q) || !shot.visible.includes(q) || q.screen.label<0.08,
            q.id+' on the path to '+p.id+' has no name');
    }
    // A long turn brings in the other families, even without a pause.
    const orbit=drag({}), met=new Set();
    for (let i=0;i<210;i++) {
        orbit.turn(5,50);
        for (const p of orbit.shown.keys()) if (p!==tree.root) met.add(p.branch);
    }
    assert.equal(met.size,tree.sectors.length,'Every family should be named during a full turn');
}
console.log('Family tree checked',tree.people.length,'entries and',tree.edges.length,'links');
