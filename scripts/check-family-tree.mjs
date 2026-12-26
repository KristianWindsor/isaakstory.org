import {readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {familyTree, connection, kinship, searchFamily, withFamilyCopy} from '../website/family-tree/js/family.js';
import {layout, projection} from '../website/family-tree/js/layout.js';

const data = JSON.parse(readFileSync('website/family-tree/data/family.json','utf8'));
const ids = new Set(data.people.map(p=>p.id));
assert.equal(ids.size, data.people.length, 'Duplicate person ID');
assert.equal(data.people.filter(p=>/^c\d+$/.test(p.id)).length, 713, 'Chart coverage');
for (const p of data.people) {
    assert.ok(p.private || p.name, p.id);
    if (p.private) {
        const safe = ['id','parents','partner','private','mark','link','note'];
        assert.ok(Object.keys(p).every(k=>safe.includes(k)), 'Private details on '+p.id);
    }
    const relatives = [...(p.parents || []),p.partner,p.alternative].filter(Boolean);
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
assert.equal(get('c461').children.length,2);
assert.equal(get('c498').generation,9);
assert.equal(searchFamily(tree.people,'Michael Andreas').length,2);
assert.equal(searchFamily(tree.people,'46')[0].id,'c46');
assert.equal(searchFamily(tree.people,'c58')[0].id,'c58');
assert.equal(searchFamily(tree.people,'David Isaak 1860')[0].id,'c207');
assert.equal(searchFamily(tree.people,'SOPHIA WUDEL').length,2);
assert.equal(searchFamily(tree.people,'salmon isaak').length,2);
assert.throws(()=>withFamilyCopy(data,'# Unrecognized source'));

layout(tree);
const camera = {x:0,y:300,z:0,yaw:0,pitch:0,zoom:1};
const viewport = {cx:640,cy:420,unit:1,spread:1};
const lens = projection(camera,viewport);
const copy = familyTree(data);
layout(copy);
for (const p of tree.people) {
    assert.ok(route('c211',p.id),'Unreachable '+p.id);
    assert.deepEqual(p.pos,copy.byId.get(p.id).pos,'Unstable layout '+p.id);
    assert.ok(Object.values(lens.project(p.pos)).every(Number.isFinite),p.id);
}
const first = lens.project(get('c319').pos);
const rotated = projection({...camera,yaw:0.8},viewport).project(get('c319').pos);
assert.notEqual(first.depth,rotated.depth);
assert.notEqual(first.x,rotated.x);
console.log('Family tree checked',tree.people.length,'entries and',tree.edges.length,'links');
