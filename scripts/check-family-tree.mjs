import {readdirSync, readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {familyTree, connection, eldest, household, rootPath, kinship, searchFamily, years} from '../website/family-tree/js/family.js';
import {connectionHash, describeConnection, evidence, groupConnection, parseConnection} from '../website/family-tree/js/connections.js';
import {Ray, Vector3} from '../website/eureka/vendor/three-0.188.0.min.js';
import {distance, initial, layout, levelHeight, projection, reachAt, turn, twigWidth, angleDelta, facing} from '../website/family-tree/js/layout.js';
import {approach, closest, flight, hub, orbit, place, refocus} from '../website/family-tree/js/camera.js';
import {allowedView, bearing, branchDepth, claim, connectionRoute, exposure, familyBranch, frame, namedFrom} from '../website/family-tree/js/branches.js';
import {buildSurfaces, pacer} from '../website/family-tree/js/mesh.js';
import {sightlines} from '../website/family-tree/js/sight.js';
import {specimens} from '../website/family-tree/js/wood.js';
import {routePoints} from '../website/family-tree/js/trail.js';
import {nameplates} from '../website/family-tree/js/labels.js';
import {height, horizon, meter, radii, sun, survey, toward} from '../website/family-tree/js/place.js';
import {bottom, overhead, top} from '../website/family-tree/js/air.js';
import {familyCard} from '../website/family-tree/js/card.js';
import {closeFamily, gather} from '../website/family-tree/js/kin.js';

const raw = readFileSync('website/family-tree/data/family.json','utf8');
const data = JSON.parse(raw);
// JSON keeps only the last of two equal keys, so a reused one would replace another person's source.
const sourceKeys = [...raw.matchAll(/^    "([^"]+)": \{"title"/gm)].map(m=>m[1]);
assert.deepEqual(sourceKeys.toSorted(), Object.keys(data.sources).toSorted(), 'Duplicate or misplaced source key');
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

// The people with an article, as the tree reads them from /history/index.json
const articles = readdirSync('website/history').filter(file=>file.endsWith('.md'))
    .map(file=>readFileSync('website/history/'+file,'utf8').match(/^---\n(.*?)^---$/ms)?.[1].match(/^tree: *['"]?([^'"\s]+)/m)?.[1])
    .filter(Boolean);
assert.ok(articles.length>=30,'Too few articles about people on the tree');
const tree = familyTree(data,articles);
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
// Keep the Milltown family distinct from August Sr. and his son August Jr.
assert.deepEqual(get('c133').parents.map(p=>p.id),['c117','c117r']);
assert.equal(kinship(route('c133','c152')),'Shared parent');
assert.equal(years(get('c133')),'1839–1922');
assert.ok(searchFamily(tree.people,'Louisa Isaak').includes(get('louisewittchen1837')));
for (const id of ['gottlieb1867','gotthilf1874','nathaniel1879']) {
    assert.deepEqual(get(id).parents.map(p=>p.id),['c133','louisewittchen1837']);
}
for (const id of ['jakob1869','david1871']) {
    assert.ok(route('c133',id).some(s=>s.edge.status==='possible'));
}
// Christian of Kulm, North Dakota, had children by two wives.
assert.deepEqual(get('c74').parents.map(p=>p.id),['c60','karoline1823']);
assert.deepEqual(get('c90').parents.map(p=>p.id),['c60','wilhelmine1827']);
assert.equal(years(get('c60')),'1821–1912');
assert.equal(get('c62').born,'December 9, 1849');
assert.ok(searchFamily(tree.people,'Karolina Kuehn').includes(get('karoline1823')));
assert.equal(get('c319').parents[0].id,'c297');
assert.equal(get('c625').parents[0].id,'c475');
assert.equal(get('c912').parents[0].id,'c910');
assert.ok(route('c152','c319').some(s=>s.edge.status==='possible'));
assert.ok(route('c319','c625').every(s=>s.edge.status==='record'));
assert.equal(get('c207').children.length,5);
for (const parent of ['c159','c159r']) {
    assert.equal(get(parent).children.length,8);
    assert.equal(get(parent).children.at(-1).id,'elmasailer');
}
assert.equal(searchFamily(tree.people,'Elma Sailer Brown')[0],get('elmasailer'));
assert.equal(kinship(route('c152','elmasailer')),'Grandparent and grandchild');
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
assert.equal(years(get('c609')),'1929–2017');
assert.equal(years(get('c641')),'b. 1926');
assert.ok(!get('c430'),'The revised birth year puts this entry beyond the publication cutoff');
assert.equal(get('c743').born,'December 24, 1928');
for (const [id,year,source] of [['c613',1996,'grhs37'],['c714',2003,'reubenObit'],['c799',1975,'richterIndex']]) {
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
    ['c276s','Louisa Pittschler','Louise W. Pitzschler'], ['c342s','Emma Nesper','Nesler'],
    ['c384','Jacob (Jakie) Isaak','Jakie'], ['c484','Reinhold Isaak','Reinhold L. Isaak'],
    ['c683s','Martha Wiedrich','Martha Wiedrick'], ['c741s','Emma Machau','Emma Mauchau'],
    ['c831s','Lea Wegerle','Lea Wergala'], ['c631s','Reinhold Guenthner','Reinhold Guenther'],
    ['c778s','Adam Guenthner','Adam Guenther'], ['dorthea1864','Dorothea Isaak','Dorthea Isaak'],
    ['c939','Adina M. Slaughter','Adina Staughter'], ['c942','Leone Shows','Leona Show']
]) {
    assert.equal(get(id).name,name);
    if (variant) assert.equal(searchFamily(tree.people,variant)[0].id,id);
}
for (const name of ['Maria Mueller','Marie Mueller','Maria Muller','Marie Miller','Maria Miller']) {
    assert.equal(searchFamily(tree.people,name)[0].id,'c220s');
}
assert.equal(get('c194s').name,'Gladys Sierwald?','Preserve the unresolved chart reading');

// The immediate family of everyone, compared with the raw entries.
const rows=new Map(data.people.map(row=>[row.id,row]));
const sorted=list=>[...list].sort();
const compare=(...ids)=>groupConnection(tree,ids.map(get));
const cross=compare('c211','c60','c338');
{
    const hash='#connect/c211,c60,c338';
    assert.equal(connectionHash(cross.people),hash);
    assert.equal(connectionHash(cross.people,true),hash+'/chart');
    assert.deepEqual(parseConnection(tree,hash+'/chart'),{people:cross.people,chart:true});
    assert.equal(parseConnection(tree,'#person/c207'),null);
    for (const bad of ['c211','c211,','c211,,c60','c211,c60,c60','c211,c60,c430','c211,c60,unknown/chart',
        'c211,c60/other','c211,c60,%ZZ','c211,c60,','c211,c60/chart/']) {
        const invalid=parseConnection(tree,'#connect/'+bad);
        assert.ok(invalid.error && !invalid.people,bad+' must not produce a partial comparison');
    }
    assert.throws(()=>compare('c211','c211'));
    assert.throws(()=>compare('c211','c60','removed'));
    assert.deepEqual(sorted(searchFamily(tree.people,'Fred Isaak').filter(p=>p.name==='Fred Isaak').map(p=>p.id)),['c309','c338','c423']);
    assert.deepEqual(cross.people.map(p=>p.name),['Allegra McBirney','Christian Isaak','Fred Isaak']);
    assert.deepEqual(cross.lines.map(l=>l.steps.map(s=>s.person.id)),[
        ['c210','c207','c152','c117','c46'],['c58','c46'],['c336','c319','c297','c46']
    ]);
    assert.deepEqual(cross.lines.map(l=>l.limit.from.id),['c117','c58','c297']);
    assert.ok(cross.traditions && cross.possible && cross.chartOnly && !cross.kinship && !cross.ancestors.length);
    assert.match(describeConnection(cross).title,/No shared ancestor/);
    assert.deepEqual(new Set(compare('c338','c211','c60').edges),new Set(cross.edges));
    const long=compare('c211s','c375s');
    assert.ok(long.edges.length>=12 && long.possible && !long.kinship);
    const shared=compare('c211','c222','alice1921');
    assert.deepEqual(shared.ancestors.map(p=>p.id),['c152','c152s']);
    assert.equal(shared.couple.kind,'partner');
    assert.deepEqual(shared.members.get(route('c210','c207')[0].edge),[1,3]);
    assert.equal(shared.edges.length,new Set(shared.edges).size);
    for (const group of [cross,long,shared]) {
        for (const {steps} of group.lines) for (const {from,person,edge,possible} of steps) {
            const raw=rows.get(from.id);
            assert.ok(edge.kind==='partner' ? raw.partner===person.id : raw.parents.includes(person.id));
            assert.equal(edge.status,raw.link);
            assert.equal(possible,raw.link==='possible');
        }
    }
    for (const [a,b,kind,parents] of [
        ['c211','alice1921','Siblings',['c210','c210r']],
        ['c278','c279','Siblings',['c276']],
        ['c211','c210r','Parent and child',['c210r']],
        ['c211','c222','First cousins once removed',['c152','c152s']],
        ['c211','c211s','Spouses',[]],
        ['c276s','c276t','Connected by marriage',[]],
        ['c910','albert1912','Parent and child',['c910']],
        ['c133','jakob1869','',[]],
        // Eldor descends from Gottlieb and married into August’s family. The
        // marriage comes before the disputed ancestor behind both.
        ['idasailer','c890s','Parent and child',['idasailer']],
        ['c152','c890s','Great-grandparent and descendant',['c152']],
        ['c890','c890s','Spouses',[]],
        ['c475','c890s','Connected by marriage',[]],
        ['c58','c117','',[]]
    ]) for (const pair of [compare(a,b),compare(b,a)]) {
        assert.equal(pair.kinship,kind);
        assert.deepEqual(pair.ancestors.map(p=>p.id),parents);
    }
    // A direct disputed parent edge still takes precedence over a detour
    // via the other parent's marriage, in either order.
    for (const e of tree.edges) for (const pair of [[e.a,e.b],[e.b,e.a]]) {
        const g=groupConnection(tree,pair);
        assert.equal(g.edges.length,1,e.a.id+' to '+e.b.id);
        assert.equal(g.edges[0],e);
        if (e.status==='possible') assert.ok(g.possible && !g.ancestors.length && !g.kinship);
    }
    assert.deepEqual(compare('c211s','c210r').lines[0].steps.map(s=>s.person.id),['c211','c210r']);
}
{
    // The public data currently has no skipped generation. Also exercise a
    // marriage shortcut, two unconnected entries and a missing status flag.
    const test=familyTree({line:['root'],people:[
        {id:'root',accounts:[{},{}]}, {id:'r',parents:['root']}, {id:'other',parents:['root']},
        {id:'a',parents:['r']}, {id:'b',parents:['r']}, {id:'x',parents:['a']},
        {id:'spouse',partner:'x'}, {id:'y',parents:['b','spouse']},
        {id:'gap',grandparents:['r']}, {id:'maybe',grandparents:['r'],link:'possible'}, {id:'apart'}
    ]});
    const pair=(a,b)=>groupConnection(test,[test.byId.get(a),test.byId.get(b)]);
    assert.equal(connection(test.byId.get('x'),test.byId.get('y')).length,2);
    assert.equal(pair('x','y').kinship,'First cousins');
    assert.ok(pair('x','y').edges.every(e=>e.kind==='parent'));
    assert.equal(pair('gap','r').kinship,'Grandparent and grandchild');
    assert.match(evidence(pair('maybe','r').edges[0]),/Uncertain.*Parent omitted/);
    assert.equal(pair('gap','x').kinship,'','An omitted parent can hide siblings');
    assert.ok(pair('r','other').traditions && !pair('r','other').ancestors.length);
    assert.ok(!pair('x','apart').connected);
}
for (const p of tree.people) {
    const row=rows.get(p.id), parents=row.parents || [], family=household(p);
    const ids=group=>sorted(family[group].map(k=>k.person.id));
    const siblings=data.people.filter(q=>q!==row && q.parents?.some(id=>parents.includes(id)));
    assert.deepEqual(ids('parents'),sorted(parents),p.id+' parents');
    assert.deepEqual(ids('siblings'),sorted(siblings.map(q=>q.id)),p.id+' siblings');
    assert.deepEqual(ids('partners'),sorted([row.partner,...data.people.filter(q=>q.partner===p.id).map(q=>q.id)].filter(Boolean)),p.id+' partners');
    assert.deepEqual(ids('children'),sorted(data.people.filter(q=>q.parents?.includes(p.id)).map(q=>q.id)),p.id+' children');
    for (const {person,shared,possible} of family.siblings) {
        const other=rows.get(person.id);
        assert.deepEqual(shared.map(q=>q.id),parents.filter(id=>other.parents.includes(id)),'Parents shared by '+p.id+' and '+person.id);
        assert.equal(possible,row.link==='possible' || other.link==='possible','Certainty of '+p.id+' and '+person.id);
    }
    const everyone=Object.values(family).flat().map(k=>k.person);
    assert.equal(new Set([p,...everyone]).size,everyone.length+1,p.id+' has someone in two groups');
}
{
    const siblings=id=>household(get(id)).siblings;
    const names=id=>siblings(id).map(s=>s.person.name);
    for (const name of ['Jacob','Daniel','Solomon','Emanuel','Simon']) assert.ok(names('c207').includes(name+' Isaak'),name+' is David’s brother');
    assert.equal(siblings('c207').find(s=>s.person.id==='son').possible,false,'The obituary counts both sons who died in Russia');
    assert.equal(siblings('c152').find(s=>s.person.id==='c146').possible,true,'Friederich’s parents remain uncertain');
    // Karl and Gottlieb each had a Daniel. They must never trade places.
    assert.ok(siblings('c152').some(s=>s.person.id==='c131') && siblings('c207').some(s=>s.person.id==='c162'));
    assert.ok(![...siblings('c152')].some(s=>s.person.id==='c162') && !siblings('c207').some(s=>s.person.id==='c131'));
    const row=eldest([...siblings('c207'),{person:get('c207')}]).map(k=>k.person);
    assert.ok(row.indexOf(get('c169'))<row.indexOf(get('c207')) && row.indexOf(get('c207'))<row.indexOf(get('c220')),'Eldest first');
    assert.deepEqual(get('c152s').parents.map(p=>p.id),['johannschulz','christinawinter']);
    assert.equal(siblings('c152s').length,10);
    assert.ok(siblings('c152s').some(s=>s.person.id==='simonschulz1846' && !s.possible));
    assert.equal(kinship(route('simonschulz1864','c207')),'First cousins');
    assert.equal(kinship(route('johannschulz','c152')),'Connected by marriage');
    assert.equal(kinship(route('christinawinter','c207')),'Grandparent and grandchild');
    assert.deepEqual(rootPath(tree,get('wilhelmschulz')).map(s=>s.person.id),
        ['c117','c152','c152s','johannschulz','wilhelmschulz']);
}

// The same people in the panel, on just enough of a page to build it.
{
    globalThis.document={createElement:tag=>({tag,children:[],attributes:{},dataset:{},
        append(...items) {this.children.push(...items);},setAttribute(name,value) {this.attributes[name]=value;}})};
    const all=el=>[el,...el.children.flatMap(all)];
    const peopleIn=el=>all(el).filter(item=>item.dataset.person);
    function checkCount(group,relatives) {
        const unsure=relatives.filter(k=>k.possible).length, known=relatives.length-unsure;
        const heading=all(group).find(el=>el.tag==='h3');
        assert.equal(heading.children[0].textContent,[known && known+' known',unsure && unsure+' possible'].filter(Boolean).join(', '));
    }
    for (const p of tree.people) {
        const card=all(familyCard(p,{mode:'family'})), family=household(p);
        const buttons=card.filter(el=>el.dataset.person), relatives=Object.values(family).flat();
        assert.deepEqual(sorted(buttons.filter(el=>!el.attributes['aria-current']).map(el=>el.dataset.person)),
            sorted(relatives.map(k=>k.person.id)),p.id+' panel');
        for (const {person,possible} of relatives) {
            const button=buttons.find(el=>el.dataset.person===person.id);
            assert.equal(button.children[0].textContent,person.name+(possible ? '?' : ''));
            assert.equal(button.children[1]?.textContent || '',years(person));
        }
        const siblings=card.find(el=>el.tag==='details' && el.className==='group sibling');
        assert.equal(!!siblings,!!family.siblings.length,p.id+' foldable siblings');
        if (siblings) {
            assert.ok(!siblings.open && siblings.children[0].tag==='summary');
            checkCount(siblings,family.siblings);
            assert.deepEqual(peopleIn(siblings).filter(el=>el.attributes['aria-current']).map(el=>el.dataset.person),[p.id]);
        }
        // Check birth order within each marriage and keep unassigned children separate.
        const pairs=card.filter(el=>el.className==='couple');
        assert.equal(pairs.length,family.partners.length);
        for (const parent of [...p.partners,null]) {
            const container=parent ? pairs.find(el=>el.children[0].dataset.person===parent.id) : card[0];
            const group=container.children.find(el=>el.className==='group child');
            const children=family.children.filter(k=>(k.person.parents.find(q=>q!==p) || null)===parent);
            assert.equal(!!group,!!children.length,p.id+' children with '+parent?.id);
            if (!group) continue;
            assert.deepEqual(peopleIn(group).map(el=>el.dataset.person),children.map(k=>k.person.id));
            checkCount(group,children);
            assert.equal(group.children.some(el=>el.textContent==='The other parent isn’t recorded here.'),!parent);
        }
        const silent=card.some(el=>el.tag==='p' && el.textContent==='The other parent isn’t recorded here.');
        if (p.parents.length===1) assert.ok(silent,p.id+' has one recorded parent');
        if (p.parents.length || p.grandparents.length) {
            assert.ok(!card.some(el=>el.textContent==='Parents and siblings aren’t on this tree.'),p.id+' has recorded ancestors');
        }
        assert.ok(!card.some(el=>el.dataset.mode==='branch') || [...p.children,...p.grandchildren].some(c=>!c.apart),p.id+' has no branch to isolate');
        for (const el of card.filter(el=>el.dataset.mode)) assert.ok(!/^Dr\./.test(el.textContent),'A title is not a name');
    }
    delete globalThis.document;
}

layout(tree);
{
    const compared=connectionRoute(tree,cross);
    assert.equal(compared.numbers.size,3);
    for (const edge of cross.edges) assert.ok([...compared.limbs.keys()].some(b=>b.edges.includes(edge)));
    const mother=connectionRoute(tree,compare('c211','c210r'));
    assert.equal(mother.limbs.size,1);
    assert.deepEqual(mother.extra[0].points,[get('c210r').pos,get('c211').pos]);
    const siblings=compare('c211','alice1921');
    const limbs=[...connectionRoute(tree,siblings).limbs.keys()];
    for (const e of siblings.edges) assert.ok(limbs.some(b=>b.parent===e.a && b.edges.includes(e)));
    const shared=compare('c211','c222','alice1921');
    const line=connectionRoute(tree,shared,shared.lines[0]);
    assert.ok([...line.limbs.values()].some(b=>b.shared && !b.muted));
    assert.ok([...line.limbs.values()].some(b=>b.muted));
}
{
    // Eldor stands beside Hilda, level with his own mother in another branch.
    const ida=get('idasailer'), eldor=get('c890s');
    assert.ok(eldor.apart);
    assert.ok(!tree.branches.some(b=>b.edges.some(e=>e.a===ida)),'A limb would run level across the crown');
    assert.deepEqual(closeFamily(tree,eldor).people,[eldor,get('c890')]);
    assert.ok(!closeFamily(tree,ida).people.includes(eldor));
    const {limbs,extra}=connectionRoute(tree,compare('idasailer','c890s'));
    assert.equal(limbs.size,1);
    assert.deepEqual(extra[0].points,[ida.pos,eldor.pos]);
}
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
        assert.ok(child.apart || p.pos.y<child.pos.y,p.id+' should be below '+child.id);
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
    tree.people.filter(p=>!p.apart && (p.parents.length || p.grandparents.length)).length);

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
// The survey: the hill drops to the lakes in the west. The bank of Tenth Street,
// 108 m to the east, is leveled. The camera circles above all of it.
assert.ok(survey(270,1000)<-8 && survey(270,1000)>-16);
const ground=(x,y)=>survey((Math.atan2(x,y)*180/Math.PI+360)%360,Math.hypot(x,y));
for (let y=-300;y<=300;y+=20) {
    assert.ok(Math.abs(ground(108,y)-(ground(92,y)+ground(124,y))/2)<0.35,'The road bank shows at '+y);
}
// Readings from the cemetery dossier's own elevation table and its road to
// town, in feet. The knoll under the tree is at 1,866.
for (const [north,west,feet] of [[45.7655,99.6247,1875],[45.7635,99.6247,1867],[45.7610,99.6247,1872],
    [45.7581,99.6266,1853.4],[45.7577,99.6251,1854.7],[45.7573,99.6242,1868.5],[45.7569,99.6260,1865.7],[45.7569,99.6254,1858.8],
    [45.7566,99.6266,1856.9],[45.7562,99.6263,1859.5],[45.7558,99.6266,1866.5],[45.7558,99.6242,1867.3]]) {
    const y=(north-45.75693)*111150, x=(99.62615-west)*77750;
    const rise=ground(x,y);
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
// Match the light to the measured center of the disk in each panorama,
// within one texel. Check the vertical field against the shader as well.
for (const [name,x,y] of [['clouds',9745,753],['clouds-small',5684,439]]) {
    const file=readFileSync('website/family-tree/img/'+name+'.webp');
    const [w,h]=[file.readUInt16LE(26),file.readUInt16LE(28)];
    assert.ok(Math.abs(h/w*turn-(top-bottom))<0.005,name+' has the wrong shape');
    assert.ok(Math.abs(sun.bearing/360*w-.5-x)<1,name+' has the wrong sun bearing');
    assert.ok(Math.abs((top-Math.tan(sun.height*turn/360))/(top-bottom)*h-.5-y)<1,name+' has the wrong sun height');
}
// The sky is fixed to the land. Wherever the view turns or moves, a far point on
// the land stands under the clouds of its own bearing, and a level horizon meets
// the bottom of the sky. This covers the Canvas fallback. `aloft`, the shader's
// version of the same sum, has to be changed along with it.
for (const view of [initial,{...initial,zoom:2.4,x:180,y:260},{...initial,stretch:1.2}]) for (let yaw=0;yaw<360;yaw+=7) {
    const eye=projection({...view,yaw:yaw*Math.PI/180},viewport);
    for (let side=-24;side<=24;side+=6) {
        const bearing=((23-yaw+side)%360+360)%360, {x,z}=toward(bearing,3e9), p=eye.project({x,y:-horizon*3e9,z});
        const sky=overhead(eye,p.x);
        assert.ok(Math.abs((sky.at*360-bearing+540)%360-180)<1e-3,'The sky slips over the land at '+bearing+'°');
        assert.ok(Math.abs(sky.level-p.y)<0.05,'The sky leaves the horizon at '+bearing+'°');
    }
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
// A spouse's branch can lead back to the trunk through a marriage bar.
for (const p of tree.people) {
    const scope=familyBranch(tree,p);
    if (!scope) continue;
    for (const {edge} of rootPath(tree,scope.root)) {
        const trail=tree.branches.filter(b=>b.partner ? b.edges[0]===edge : b.edges.includes(edge));
        assert.ok(trail.length && trail.every(b=>scope.branches.has(b)),p.id+' disconnected from the trunk');
    }
}
const schulzes=familyBranch(tree,get('johannschulz')).members;
assert.ok(schulzes.has(get('c152s')) && schulzes.has(get('c207')));
assert.ok(schulzes.has(get('martinleischner')) && !schulzes.has(get('c117')));
assert.ok(familyBranch(tree,get('leischnerelder')).members.has(get('gustavleischner1869')));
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
const landmark=p=>p.direct || (p.generation===2 && !p.byMarriage);
function drag(start,path=new Set(),shape={},subject=tree.root) {
    const stage={...view,unit:0.58,cx:720,cy:420,right:1440,floor:890,...shape,
        blocks:shape.blocks || [{left:43,top:27,right:323,bottom:140,width:280},{left:1081,top:813,right:1397,bottom:859,width:316}]};
    const target={...initial,...start}, pivot=hub(target,stage,initial,subject.pos);
    let now=1000, eye, held=new Set(), last=new Map(), visible;
    const names=nameplates({
        landmark, standing:p=>path.has(p) ? 2 : 0,
        admits:(p,up)=>p.screen.label>=0.08 && (path.size ? path.has(p) :
            target.zoom*p.screen.perspective*(up ? 1.18 : 1)>=namedFrom(tree,p,tree.generations)),
        text:(p,dated)=>({w:Math.ceil(p.name.length*6.9)+14,h:path.size && !dated ? 24 : 39,dated,roomy:p.mass>8 || p.generation===2,through:p.direct}),
        clear:p=>sight.around(eye,p,stage)>=3
    });
    function show() {
        eye=projection(target,stage);
        const people=tree.people.filter(p=>{
            const s=p.screen=eye.project(p.pos), zone=exposure(tree,p,eye);
            Object.assign(s,zone,{rank:(path.has(p) ? 100 : 0)+claim(tree,p)+zone.label*5+s.depth/160});
            return s.x>=0 && s.x<=stage.right && s.y>=0 && s.y<=900 && zone.pin &&
                sight.pin(eye,p,stage,names.up(p) || held.has(p));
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
    // sweeps in the crowded view counted over a thousand changes. Articles add
    // a name or two to the opening view, and each may step aside once.
    assert.ok(sweep<=(start.zoom ? 40 : 8),sweep+' changes in a slow sweep');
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
        if (!sight.visible(hand.lens,followed.p.pos,view,followed.p) && !sight.around(hand.lens,followed.p,view))
            assert.ok(!hand.shown.has(followed.p),'A fully hidden pin cannot carry a name');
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
    // Test a specific pair even when no names repeat in the opening view.
    const pair=[get('simonschulz1846'),get('simonschulz1864')];
    const shot=drag(frame(tree,desktop,sight,pair,pair,[],0,[],true),new Set(pair),desktop);
    assert.equal(shot.shown.size,2,'Both Simons should be visible');
    assert.ok([...shot.shown.values()].some(box=>box.text.dated),'Namesakes should differ');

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
{
    // A placeholder is named only in the close view of their family, on a
    // connection or under the pointer.
    const placeholders=tree.people.filter(p=>p.unnamed);
    assert.ok(placeholders.length>=20,'Too few placeholders to test');
    for (const p of placeholders) {
        const branch=familyBranch(tree,p);
        assert.ok(branch?.members.has(p),p.id+' belongs to no family in focus');
        assert.equal(namedFrom(tree,p,tree.generations),Infinity,p.id);
        assert.equal(namedFrom(tree,p,tree.generations,branch),Infinity,p.id+' is named in a family in focus');
        assert.equal(namedFrom(tree,branch.root,tree.generations,branch),0,'Everyone else in focus can be named');
    }
    assert.ok(!get('c931s').unnamed && !get('c194s').unnamed,'A partial or doubtful name is still a name');
    // Everyone with an article can be named in the overview. Before the view
    // adds its part, nobody but the root, the five sons and Allegra’s line
    // has a stronger claim.
    const featured=articles.map(get);
    assert.ok(featured.every(Boolean),'An article names someone missing from the tree');
    assert.equal(tree.people.filter(p=>p.article).length,new Set(articles).size);
    for (const p of featured) assert.equal(namedFrom(tree,p,tree.generations),0.44,p.id+' waits for the camera');
    const least=Math.min(...featured.map(p=>claim(tree,p)));
    for (const p of tree.people.filter(p=>!p.article && !landmark(p) && p!==tree.root)) {
        assert.ok(claim(tree,p)<least,p.id+' goes before someone with an article');
    }
}
// The close view of an immediate family. From the opening side of each branch,
// everyone in it stands within the view. The names go to the person selected,
// both parents and nearly all siblings.
{
    const worth={self:3,parent:2,sibling:2,partner:1,child:1};
    for (const [shape,most,panel] of [[{...desktop,right:1027,cx:513.5,cy:469,top:148,floor:890},1,370],[{...narrow,cy:262,bottom:430,floor:428},0.8,0]]) {
        const blocks=panel ? [{left:43,top:27,right:323,bottom:140,width:280},{left:584,top:813,right:857,bottom:858,width:273}] :
            [{left:16,top:14,right:182,bottom:92,width:166},{left:205,top:14,right:374,bottom:50,width:169}];
        let named=0, siblings=0;
        for (const p of tree.people.filter((p,i)=>p.direct || i%5===0 || p.apart || p.children.some(c=>c.apart))) {
            const kin=closeFamily(tree,p), stage={...shape,blocks,solid:b=>!b || kin.limbs.has(b)};
            // Each limb takes the role of someone it carries, by the raw entries.
            const raw=q=>rows.get(q.id).parents || [], own=raw(p);
            const kind={self:q=>q===p,sibling:q=>q!==p && raw(q).some(id=>own.includes(id)),child:q=>raw(q).includes(p.id)};
            for (const [b,role] of kin.limbs) {
                const pair=[b.edges[0].a,b.edges[0].b], ends=b.edges.map(e=>e.b);
                if (kind[role]) assert.ok(ends.some(kind[role]),p.id+' has a limb for the wrong '+role);
                else if (role==='partner') assert.ok(pair.includes(p) && b.partner,p.id+' has a limb for the wrong partner');
                else if (role==='parent') assert.ok(pair.every(q=>own.includes(q.id)),p.id+' has a limb for the wrong parents');
                else assert.ok(role==='base' && !ends.some(q=>kind.self(q) || kind.sibling(q) || kind.child(q)),p.id+' has a limb without a role');
            }
            for (const q of kin.people) if (q!==tree.root && kin.role(q)!=='partner') {
                assert.ok([...kin.limbs.keys()].some(b=>b.edges.some(e=>e.a===q || e.b===q)),q.id+' has no limb beside '+p.id);
            }
            const size=q=>({w:panel ? Math.max(118,q.name.length*7+14) : q.name.replace(/ Isaak$/,'').length*7+8,h:panel ? 36 : 22,roomy:true});
            const placed=(lens,people)=>{
                for (const q of people) q.screen={...lens.project(q.pos),pin:1,label:1,rank:worth[kin.role(q)]*10};
                const names=nameplates({standing:q=>worth[kin.role(q)],landmark:()=>false,admits:()=>true,text:size,clear:()=>true});
                names.arrange(people,stage,{now:0,still:true,limit:99,held:new Set(),stage:[]});
                return new Set(people.filter(names.up));
            };
            const yaw=p===tree.root ? 0 : tree.sectors[p.branch].yaw;
            const shot=projection(gather(tree,stage,sight,kin,yaw,{size,placed}),stage);
            if (p!==tree.root) assert.equal(facing(tree,shot.outlook),p.branch,p.id+' wrong branch in the close view');
            for (const q of kin.people) {
                const {x,y}=shot.project(q.pos);
                assert.ok(x>0 && x<stage.right && y>0 && y<stage.floor,q.id+' is out of view beside '+p.id);
            }
            const up=placed(shot,kin.people);
            for (const q of kin.people) if (q===p || kin.role(q)==='parent') assert.ok(up.has(q),q.id+' has no name beside '+p.id);
            const brood=kin.people.filter(q=>kin.role(q)==='sibling');
            siblings+=brood.length;
            named+=brood.filter(q=>up.has(q)).length;
        }
        assert.ok(named>=siblings*most*0.95,'Only '+named+' of '+siblings+' siblings are named in the close view');
        console.log('Close view',panel ? 'on a desktop:' : 'on a phone:',named,'of',siblings,'siblings named');
    }
}
console.log('Family tree checked',tree.people.length,'entries and',tree.edges.length,'links');
