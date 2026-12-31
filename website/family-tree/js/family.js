// The same relationships drive profiles, search, layout and the connection finder.
// `articles` lists the people with a published article, by ID.
export function familyTree(data, articles=[]) {
    const featured = new Set(articles);
    const byId = new Map(data.people.map(row => [row.id, {
        ...row, parents: [], children: [], partners: [], edges: [],
        grandparents: [], grandchildren: [],
        direct: data.line.includes(row.id),
        article: featured.has(row.id),
        // A placeholder for someone the chart counts but doesn’t name
        unnamed: /^Unnamed\b/.test(row.name)
    }]));
    const people = [...byId.values()];
    const edges = [];

    function link(a, b, kind, status) {
        const edge = {a, b, kind, status, direct: b.direct && a.direct};
        edges.push(edge);
        const [down,up] = kind === 'partner' ? ['Partner','Partner'] :
            kind === 'gap' ? ['Grandchild','Grandparent'] : ['Child','Parent'];
        a.edges.push({person:b,edge,role:down});
        b.edges.push({person:a,edge,role:up});
        if (kind === 'partner') {
            a.partners.push(b);
            b.partners.push(a);
        } else if (kind === 'gap') {
            a.grandchildren.push(b);
            b.grandparents.push(a);
        } else {
            a.children.push(b);
            b.parents.push(a);
        }
    }
    for (const row of data.people) {
        const person = byId.get(row.id);
        for (const id of row.parents || []) {
            link(byId.get(id), person, 'parent', row.link);
        }
        for (const id of row.grandparents || []) link(byId.get(id), person, 'gap', row.link);
        if (row.partner) link(byId.get(row.partner), person, 'partner', row.link);
    }
    // A second family can join the chart through a married child. Its
    // oldest parent is one level below that child, with no invented ancestor.
    const joins=people.filter(p=>p.id!==data.line[0] && !p.partner && !p.parents.length && !p.grandparents.length);
    for (const p of joins) p.via=p.children.find(c=>c.partner && c.parents[0]===p);
    function generation(p) {
        if (!p.generation) {
            p.generation = p.partner ? generation(byId.get(p.partner))
                : p.grandparents.length ? generation(p.grandparents[0]) + 2
                : p.parents.length ? generation(p.parents[0]) + 1
                : p.via ? generation(p.via)-1 : 1;
            p.byMarriage=!!(p.via || p.partner || p.parents[0]?.byMarriage);
        }
        return p.generation;
    }
    // The sheet sends several branches to separate sections of the
    // transcription. Restore the order at the original junction.
    for (const [id,order] of Object.entries(data.chartOrder || {})) {
        const person = byId.get(id);
        person.children.sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id));
    }
    people.forEach(generation);
    // Someone who descends from one branch and marries into another stands
    // with their spouse. If that is no higher than their own parents, no limb
    // joins them. The panel and the connection finder still use the link.
    for (const p of people) p.apart=p.parents.length>0 && p.generation<=p.parents[0].generation;
    const line = data.line.map(id => byId.get(id));
    const root = line[0];
    const generations = Math.max(...people.map(p=>p.generation));
    return {people, edges, byId, line, root, joins:joins.filter(p=>p.via), generations, sources: data.sources};
}

const birth=p=>Number(p.born?.match(/\d{4}/)?.[0]) || Infinity;
export const eldest=list=>list.map((k,i)=>({k,i,year:birth(k.person)}))
    .sort((a,b)=>(a.year===b.year ? 0 : a.year-b.year) || a.i-b.i).map(({k})=>k);

// Isaak goes without saying on this tree.
export const short=p=>p.name.replace(/ Isaak(?= Jr\.| Sr\.|$)/,'');

// A person's immediate family, in reading order. Siblings share a recorded
// parent, and `shared` names which. Anyone without a birth year follows in the order of the chart.
export function household(p) {
    const step=(role,name)=>p.edges.filter(s=>s.role===name)
        .map(({person,edge})=>({person,role,possible:edge.status==='possible'}));
    const siblings=new Map();
    for (const parent of p.parents) for (const person of parent.children) {
        if (person===p) continue;
        const shared=[...(siblings.get(person)?.shared || []),parent];
        siblings.set(person,{person,role:'sibling',shared,possible:p.link==='possible' || person.link==='possible'});
    }
    return {
        grandparents:step('grandparent','Grandparent'),
        parents:step('parent','Parent'),
        siblings:eldest([...siblings.values()]),
        partners:step('partner','Partner'),
        children:eldest(step('child','Child')),
        grandchildren:eldest(step('grandchild','Grandchild'))
    };
}

// Follow the physical route from the trunk. A marriage can lead to
// the spouse’s own parents. This path describes layout, not descent.
export function rootPath(tree,p) {
    const steps=[];
    while (p!==tree.root) {
        const origin = tree.byId.get(p.partner) || p.parents[0] || p.grandparents[0] || p.via;
        const step = origin.edges.find(s=>s.person===p);
        steps.unshift(step);
        p=origin;
    }
    return steps;
}

export function connection(start, end) {
    const queue = [{person: start, steps: []}];
    const seen = new Set([start]);
    for (const {person, steps} of queue) {
        if (person === end) return steps;
        for (const step of person.edges) {
            if (seen.has(step.person)) continue;
            seen.add(step.person);
            queue.push({person: step.person, steps: [...steps, step]});
        }
    }
    return null;
}

export function years(p) {
    const short = date => {
        const year = date?.match(/(?:c\. )?\d{4}\??/)?.[0];
        return year && date.includes(' or ') ? year+'?' : year;
    };
    const birth = short(p.born);
    const death = short(p.died);
    if (birth && death) return birth+'–'+death;
    if (birth) return birth.startsWith('c.') ? birth : 'b. '+birth;
    return death ? 'd. '+death : '';
}

export function normalize(value) {
    return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
        .replace(/[.?,()]/g, '').replace(/\s+/g, ' ').trim();
}

export function searchFamily(people, value) {
    const query = normalize(value);
    const words = query.split(' ');
    return people.map(p => {
        const name = normalize(p.name);
        const terms = normalize([p.name, p.aliases, p.born, p.died, p.id].join(' '));
        if (!words.every(w => words.length===1 ? terms.includes(w) :
            terms.split(' ').some(t=>t.startsWith(w)))) return null;
        const rank = p.id === query || p.id === 'c'+query ? -1 : name === query ? 0 : name.startsWith(query) ? 1 : name.includes(query) ? 2 : 3;
        return {p, rank};
    }).filter(Boolean).sort((a,b) => a.rank - b.rank || Number(b.p.direct) - Number(a.p.direct))
        .map(result => result.p);
}

// Summarize the selected route. A shortest path through a spouse cannot
// establish a blood relationship. A shared parent does not imply two.
export function kinship(steps) {
    if (!steps.length) return '';
    if (steps.some(s=>s.role==='Partner')) return steps.length===1 ? 'Spouses' : 'Connected by marriage';
    // A privacy gap still represents two generations.
    const roles = steps.flatMap(s=>s.role==='Grandchild' ? ['Child','Child'] :
        s.role==='Grandparent' ? ['Parent','Parent'] : [s.role]);
    let up = 0;
    while (roles[up]==='Parent') up++;
    if (roles.slice(up).some(role=>role!=='Child')) return 'Connected through a child';
    const down = roles.length-up;
    if (!up || !down) {
        const generations = Math.max(up,down);
        if (generations===1) return 'Parent and child';
        const great = generations===2 ? '' : generations===3 ? 'Great-' : (generations-2)+'× great-';
        return great ? great+'grandparent and descendant' : 'Grandparent and grandchild';
    }
    if (up===1 && down===1) return 'Shared parent';
    if (Math.min(up,down)===1) return 'One descends from the other’s sibling';
    const level = Math.min(up,down)-1, gap = Math.abs(up-down);
    const ordinal = ['','First','Second','Third','Fourth','Fifth','Sixth','Seventh','Eighth'];
    const removed = gap===0 ? '' : gap===1 ? ' once removed' : gap===2 ? ' twice removed' : ' '+gap+' times removed';
    return (ordinal[level] || level+'th')+' cousins'+removed;
}
