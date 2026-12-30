import {connection, kinship} from './family.js';

// A link is one complete selection. Never resolve a name, or silently drop
// a repeated, missing or no longer public entry.
export function connectionHash(people,chart=false) {
    return '#connect/'+people.map(p=>encodeURIComponent(p.id)).join(',')+(chart ? '/chart' : '');
}

export function parseConnection(tree,hash) {
    if (!/^#connect(?:\/|$)/.test(hash)) return null;
    const match=hash.match(/^#connect\/([\w-]+(?:,[\w-]+)+)(\/chart)?$/);
    if (!match) return {error:'The link needs at least two complete tree entries.'};
    const ids=match[1].split(',');
    if (new Set(ids).size!==ids.length) return {error:'The link lists the same entry more than once.'};
    const people=ids.map(id=>tree.byId.get(id));
    if (people.some(p=>!p)) return {error:'At least one entry is missing from the public tree.'};
    return {people,chart:!!match[2]};
}

// Michael Andreas represents two unresolved accounts. A drawing convention
// cannot establish parentage, even if a status flag goes missing.
const uncertain=edge=>edge.status==='possible' || (edge.kind!=='partner' && edge.a.accounts?.length>1);
export function evidence(edge) {
    const label=uncertain(edge) ? 'Uncertain' : edge.status==='record' ? 'Record supported' : 'Family chart';
    return edge.kind==='gap' ? label+' · Parent omitted' : label;
}

// Include the person at distance zero for direct descent. Follow both
// parents. A grandparent edge spans two generations, never a guessed parent.
// Only the illustrative routes may cross a disputed link or enter a
// branch through the starting person's marriage.
function ancestry(start,{possible=false,marriage=false}={}) {
    const paths=new Map([[start,[]]]);
    const queue=[start];
    for (const p of queue) {
        for (const step of p.edges) {
            const {person,role,edge}=step;
            const marriedIn=marriage && p===start && role==='Partner' && p.partner===person.id;
            if (role!=='Parent' && role!=='Grandparent' && !marriedIn) continue;
            if (!possible && uncertain(edge)) continue;
            if (paths.has(person)) continue;
            paths.set(person,[...paths.get(p),step]);
            queue.push(person);
        }
    }
    return paths;
}

// Keep every lowest common ancestor. An older ancestor reached on a
// different branch need not be an ancestor of the nearer one.
function nearest(paths,possible=false) {
    const shared=[...paths[0].keys()].filter(p=>paths.every(map=>map.has(p)));
    const earlier=new Set();
    for (const p of shared) for (const q of ancestry(p,{possible}).keys()) if (q!==p) earlier.add(q);
    return shared.filter(p=>!earlier.has(p)).sort((a,b)=>a.id.localeCompare(b.id));
}

// An illustrative junction confers no kinship. A certain marriage says more
// than a disputed ancestor, so try marriages alone first, then the disputed
// parental links, then both. Enter through as few spouses as possible and
// prefer the shorter route when either parent could serve.
function illustration(people) {
    for (const [possible,marriage] of [[false,true],[true,false],[true,true]]) {
        const paths=people.map(p=>ancestry(p,{possible,marriage}));
        const choices=nearest(paths,possible).map(person=>{
            const steps=paths.flatMap(map=>map.get(person));
            const marriages=steps.filter(s=>s.role==='Partner').length;
            const length=steps.length+steps.filter(s=>s.edge.kind==='gap').length;
            return {person,marriages,length};
        });
        choices.sort((a,b)=>a.marriages-b.marriages || a.length-b.length);
        if (choices.length) return {paths,joins:[choices[0].person]};
    }
    return {joins:[]};
}

function relationship(lines,ancestors) {
    if (lines.length!==2) return '';
    const [a,b]=lines;
    if (!ancestors.length) {
        const steps=[...a.steps,...b.steps];
        if (!steps.some(s=>s.edge.kind==='partner') || steps.some(s=>uncertain(s.edge))) return '';
        return steps.length===1 ? 'Spouses' : 'Connected by marriage';
    }
    // A gap at the fork can hide the same intervening parent on both
    // sides. The two people may be siblings or cousins.
    if (ancestors.some((_,i)=>a.routes[i].length && b.routes[i].length &&
        [a,b].some(line=>line.routes[i].at(-1).edge.kind==='gap'))) return '';
    const names=ancestors.map((_,i)=>{
        const down=b.routes[i].map(({edge})=>edge.a.edges.find(s=>s.edge===edge)).reverse();
        return kinship([...a.routes[i],...down]);
    });
    if (new Set(names).size!==1) return '';
    return names[0]==='Shared parent' ? 'Siblings' : names[0];
}

// The panel, the tree and a separate chart all use the very same edge
// objects. Keep order for the reader, but never use the first selection to
// decide who is related. Each line starts at the chosen public endpoint.
export function groupConnection(tree,people) {
    if (people.length<2 || new Set(people).size!==people.length || people.some(p=>!p || tree.byId.get(p.id)!==p)) {
        throw new Error('Choose distinct people from this tree.');
    }
    const ascent=people.map(p=>ancestry(p));
    const ancestors=nearest(ascent);
    const couple=ancestors.length===2 && ancestors[0].edges.find(s=>s.role==='Partner' &&
        s.person===ancestors[1] && !uncertain(s.edge))?.edge || null;
    const {paths,joins}=ancestors.length ? {paths:ascent,joins:ancestors} : illustration(people);
    const members=new Map();
    const nodes=new Set(people);
    const anchor=!joins.length && [...people].sort((a,b)=>a.id.localeCompare(b.id))[0];
    const lines=people.map((person,i)=>{
        const routes=joins.length ? joins.map(p=>paths[i].get(p)) : [connection(person,anchor)];
        const steps=[];
        const seen=new Set();
        for (const step of routes.flat()) {
            if (!step || seen.has(step.edge)) continue;
            const {edge}=step;
            seen.add(edge);
            if (!members.has(edge)) members.set(edge,[]);
            members.get(edge).push(i+1);
            nodes.add(step.person);
            const from=edge.a===step.person ? edge.b : edge.a;
            steps.push({...step,from,possible:uncertain(edge)});
        }
        // At a disputed link or a marriage, the endpoint's own ascent
        // ends on the near side, even if the drawing continues beyond it.
        const limit=steps.find(s=>s.possible || s.role==='Partner');
        return {person,routes,steps,limit};
    });
    const edges=[...members.keys()];
    if (couple) edges.push(couple);
    const connected=lines.every(line=>line.routes.every(Boolean));
    return {people,ancestors,couple,lines,members,nodes:[...nodes],edges,connected,
        kinship:connected ? relationship(lines,ancestors) : '',
        traditions:edges.some(e=>e.a===tree.root && uncertain(e)),
        possible:edges.some(uncertain),
        chartOnly:edges.some(e=>!uncertain(e) && e.status!=='record')};
}

export function describeConnection(group) {
    const {ancestors,couple,people,edges,connected,kinship,traditions,possible,chartOnly}=group;
    const marriage=edges.some(e=>e.kind==='partner' && e!==couple);
    const sources=chartOnly ? 'Some links come from the family chart alone.' : 'Records support each step.';
    if (!connected) return {title:'No complete route',detail:'The public tree cannot connect everyone in this group.'};
    if (!ancestors.length) {
        const reason=traditions ? 'Michael Andreas Isaak represents two family traditions. The dashed links to him are uncertain.' :
            possible ? 'The dashed links are uncertain. The tree leaves those relationships open.' :
            marriage ? 'Marriage connects these lines. The tree does not establish a shared ancestor.' :
            'These links do not establish shared descent.';
        return {title:kinship || 'No shared ancestor established',
            detail:reason+(marriage && possible ? ' The route also crosses a marriage.' : '')};
    }
    const names=new Intl.ListFormat('en').format(ancestors.map(p=>p.name));
    const direct=ancestors.length===1 && people.includes(ancestors[0]);
    const label=couple ? 'Nearest shared couple' : ancestors.length>1 ? 'Nearest shared ancestors' :
        direct ? 'Direct descent' : 'Nearest shared ancestor';
    let detail='These lines meet at '+names+'.';
    if (direct) detail='The line runs from '+names+' to '+(people.length===2 ? people.find(p=>p!==ancestors[0]).name : 'the other selections')+'.';
    else if (kinship==='Siblings') detail=names+(ancestors.length>1 ? ' are their parents.' : ' is the one parent shown in common.');
    else if (kinship) detail=names+(couple ? ' are the nearest shared couple.' :
        ancestors.length>1 ? ' are the nearest shared ancestors.' : ' is the nearest shared ancestor.');
    return {title:kinship || label,detail:detail+' '+sources};
}
