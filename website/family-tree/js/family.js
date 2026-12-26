// The same relationships drive profiles, search, layout and the connection finder.
export function familyTree(data) {
    const byId = new Map(data.people.map(row => [row.id, {
        ...row, parents: [], children: [], partners: [], edges: [],
        name: row.name || 'Private · ' + row.id.slice(1),
        direct: data.line.includes(row.id)
    }]));
    const people = [...byId.values()];
    const edges = [];

    function link(a, b, kind, status) {
        const edge = {a, b, kind, status, direct: b.direct && (a.direct || a.candidate)};
        edges.push(edge);
        a.edges.push({person: b, edge, role: kind === 'partner' ? 'Partner' : 'Child'});
        b.edges.push({person: a, edge, role: kind === 'partner' ? 'Partner' : 'Parent'});
        if (kind === 'partner') {
            a.partners.push(b);
            b.partners.push(a);
        } else {
            a.children.push(b);
            b.parents.push(a);
        }
    }
    for (const row of data.people) {
        const person = byId.get(row.id);
        for (const id of row.parents || []) {
            const parent = byId.get(id);
            if (row.alternative && person.direct) parent.candidate = true;
            link(parent, person, 'parent', row.link);
        }
        if (row.alternative) {
            const other = byId.get(row.alternative);
            if (person.direct) other.candidate = true;
            link(other, person, 'alternative', 'possible');
        }
        if (row.partner) link(byId.get(row.partner), person, 'partner', row.link);
    }
    function generation(p) {
        if (!p.generation) {
            p.generation = p.partner ? generation(byId.get(p.partner))
                : p.parents.length ? generation(p.parents[0]) + 1 : 1;
        }
        return p.generation;
    }
    people.forEach(generation);
    const line = data.line.map(id => byId.get(id));
    const candidates = line[0].parents;
    return {people, edges, byId, line, candidates, sources: data.sources};
}

// Breadth first, with mutually exclusive fathers tested one at a time. They
// cannot be connected to one another through a child as if they were a couple.
export function connection(start, end) {
    const queue = [{person: start, steps: []}];
    const seen = new Set([start]);
    for (const {person, steps} of queue) {
        if (person === end) return steps;
        for (const step of person.edges) {
            if (seen.has(step.person)) continue;
            if (person.alternative && step.role === 'Parent' && steps.at(-1)?.role === 'Child') continue;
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

// Match the original numbered transcription only. Changes stay in this tab.
// Never use values from the file as URLs, HTML, selectors or graph structure.
export function withFamilyCopy(data, text) {
    const lines = text.split(/\r?\n/);
    const check = {46:'Johann Michel Isaak', 117:'Karl', 211:'Allegra', 475:'August Jr.',
        625:'Richard A.', 910:'Wilhelm', 959:'Christian'};
    if (Object.entries(check).some(([i,name]) => !lines[i-1]?.includes('**' + name + '**'))) {
        throw new Error('Choose the matching Isaak family tree Markdown transcription.');
    }
    const people = data.people.map(p => {
        const match = /^c(\d+)([st]?)$/.exec(p.id);
        if (!match) return p;
        const [,index,suffix] = match;
        const row = lines[index - 1];
        const entry = row.match(/\*\*(.+?)\*\*/)?.[1];
        if (!entry) throw new Error('The transcription differs at entry ' + index + '.');
        const copy = {...p, reading: row.replace(/^[\s-]*[①-⑨]?\s*/, '').replaceAll('*','')};
        if (!p.private) return copy;
        const wife = row.match(/(?:Wife |[Mm]arried (?:\d{4}\[\?\] )?(?:to )?)(.+?)(?=,| of | \d|\. (?:Born|\*)|\.$)/)?.[1];
        const husband = row.match(/Mrs\. (.+?) \(.+?\) (.+?)\*\*|Mrs\. (.+?)\.(?: |$)/);
        const partner = wife || (husband?.[1] ? husband[1] + ' ' + husband[2] : husband?.[3]);
        const name = suffix ? (!partner || /^(Oct\.|\[blank\])$/.test(partner)
            ? 'Unnamed spouse' : partner.replace('[blank]', '…')) : entry;
        if (name) {
            copy.name = name.replace('[?]', '?').replace(' & 2 Daughters','');
            delete copy.private;
        }
        if (!suffix) {
            copy.born = row.split(/Died|Married|\*\[/)[0].replace('[?]', '?').match(/19\d\d\??/)?.[0];
            const extra = row.match(/\*\[(.+?) on the connecting line/)?.[1];
            if (extra && extra.length<40) copy.aliases = extra;
        }
        return copy;
    });
    return {...data, people};
}

// Summarize the selected route. A shortest path through a spouse cannot
// establish a blood relationship. A shared parent does not imply two.
export function kinship(steps) {
    if (!steps.length) return '';
    if (steps.some(s=>s.role==='Partner')) return steps.length===1 ? 'Spouses' : 'Connected by marriage';
    let up = 0;
    while (steps[up]?.role==='Parent') up++;
    if (steps.slice(up).some(s=>s.role!=='Child')) return 'Connected through a child';
    const down = steps.length-up;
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
