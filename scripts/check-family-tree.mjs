import {readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {familyTree, connection, kinship, searchFamily, years} from '../website/family-tree/js/family.js';
import {initial, layout, projection} from '../website/family-tree/js/layout.js';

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
    const relatives = [...(p.parents || []),...(p.grandparents || []),p.partner,p.alternative].filter(Boolean);
    assert.equal(new Set(relatives).size,relatives.length,p.id);
    for (const id of relatives) assert.ok(ids.has(id) && id!==p.id,p.id+' → '+id);
    for (const key of p.sources || []) assert.ok(data.sources[key],p.id+' source '+key);
    if (p.alternative) assert.equal(p.link,'possible');
    if (p.link==='record') assert.ok(p.sources?.length,p.id+' needs a citation');
}

const tree = familyTree(data);
const get = id=>tree.byId.get(id);
const route = (a,b)=>connection(get(a),get(b));
assert.deepEqual(tree.line.map(p=>p.name),['Karl Isaak','Gottlieb Isaak','David Isaak','Albert Isaak','Allegra McBirney']);
assert.equal(tree.candidates.length,2);
assert.equal(route('andreas','c46'),null,'Do not join competing fathers through their child');
for (const p of tree.candidates) {
    assert.equal(route(p.id,'c211')[0].edge.status,'possible');
}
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
assert.equal(tree.generations,7);
assert.equal(years(get('c609')),'b. 1929');
for (const [id,grandparent] of [['c761','c741'],['c825','c778']]) {
    assert.equal(get(id).generation,7);
    assert.equal(get(id).parents.length,0);
    assert.ok(!get(grandparent).children.includes(get(id)));
    assert.equal(route(id,grandparent)[0].role,'Grandparent');
    assert.equal(kinship(route(grandparent,id)),'Grandparent and grandchild');
}
assert.equal(kinship(route('c761','c825')),'Second cousins');
for (const [id,children] of Object.entries(data.chartOrder)) {
    const arranged = get(id).children.map(p=>p.id).filter(key=>children.includes(key));
    assert.deepEqual(arranged,children);
}
assert.equal(searchFamily(tree.people,'Michael Andreas').length,2);
assert.equal(searchFamily(tree.people,'46')[0].id,'c46');
assert.equal(searchFamily(tree.people,'c58')[0].id,'c58');
assert.equal(searchFamily(tree.people,'David Isaak 1860')[0].id,'c207');
assert.equal(searchFamily(tree.people,'SOPHIA WUDEL').length,2);
assert.equal(searchFamily(tree.people,'salmon isaak').length,2);

layout(tree);
const camera = initial;
const viewport = {cx:640,cy:420,unit:1,spread:1};
const lens = projection(camera,viewport);
const copy = familyTree(data);
layout(copy);
for (const p of tree.people) {
    assert.ok(route('c211',p.id),'Unreachable '+p.id);
    assert.deepEqual(p.pos,copy.byId.get(p.id).pos,'Unstable layout '+p.id);
    assert.ok(Object.values(lens.project(p.pos)).every(Number.isFinite),p.id);
}
// Every visible parent precedes its children in the upward projection.
// Every family has one set of twigs, including families with two parents.
for (const p of tree.people) {
    for (const child of [...p.children,...p.grandchildren]) {
        assert.ok(p.pos.y>child.pos.y,p.id+' should be below '+child.id);
    }
    for (const partner of p.partners) assert.equal(partner.generation,p.generation);
}
assert.equal(tree.branches.filter(b=>b.child && !b.partner && !b.alternative).length,
    tree.people.filter(p=>p.parents.length || p.grandparents.length).length);

// Keep close spouses distinct even in the densest generation.
const projected = tree.people.map(p=>lens.project(p.pos));
for (const [i,p] of projected.entries()) {
    for (let j=0;j<i;j++) {
        const q = projected[j];
        assert.ok(Math.hypot(p.x-q.x,p.y-q.y)>2,tree.people[i].id+' overlaps '+tree.people[j].id);
    }
}

// A view from the side may have foreshortening. In the opening view, no
// two segments should cross away from their shared junctions.
const side = (a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
const segments = [];
for (const branch of tree.branches) {
    if (branch.alternative && !branch.main) continue;
    const points = branch.points.map(lens.project);
    for (let i=1;i<points.length;i++) {
        const a=points[i-1], b=points[i];
        for (const {c,d,owner} of segments) {
            if (Math.max(a.x,b.x)<Math.min(c.x,d.x) || Math.min(a.x,b.x)>Math.max(c.x,d.x)) continue;
            if (side(a,b,c)*side(a,b,d)<-1e-6 && side(c,d,a)*side(c,d,b)<-1e-6) {
                assert.fail('Crossing branches from '+owner+' and '+branch.parent.id);
            }
        }
        segments.push({c:a,d:b,owner:branch.parent.id});
    }
}
const first = lens.project(get('c319').pos);
const rotated = projection({...camera,yaw:0.8},viewport).project(get('c319').pos);
assert.notEqual(first.depth,rotated.depth);
assert.notEqual(first.x,rotated.x);
console.log('Family tree checked',tree.people.length,'entries and',tree.edges.length,'links');
