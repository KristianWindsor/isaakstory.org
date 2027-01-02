import {familyTree, rootPath, searchFamily, years} from './family.js';
import {connectionHash, parseConnection, groupConnection, evidence} from './connections.js';
import {connectionPanel} from './connection-panel.js';
import {scene} from './scene.js';
import {familyCard} from './card.js';
import {relation} from './kin.js';
import {articleOn, fill, readingLink, titlesById} from '../../history/links.js';

const $ = id => document.getElementById(id);
const panel = $('panel'), content = $('content');
const compact = matchMedia('(max-width: 700px)');
let tree, view, current, lastGeneration, history = [], rotating = false;
let group=[];
let sectionView, sectorView;

function onTurn(sector,scope) {
    if (sectionView===scope && sectorView===sector) return;
    sectionView=scope;
    sectorView=sector;
    const name=sector.person.name.replace(/ Isaak$/,'');
    $('branchName').textContent=name+'’s branch';
    $('branchBar').style.setProperty('--sector',sector.color);
    $('branchBar').style.setProperty('--sector-day',sector.earth);
    $('isolate').setAttribute('aria-label','Focus on '+name+'’s branch');
    for (const id of ['previousBranch','nextBranch','isolate']) $(id).hidden=!!scope;
    $('whole').hidden=$('directory').hidden=!scope;
    if (scope) {
        $('directory').textContent=scope.root.name.replace(/ Isaak$/,'')+' · Browse '+scope.members.size;
        $('directory').title='Browse this family';
    }
}
function isolate(person) {
    if (person===tree.root) person=view.currentBranch();
    close();
    showThrough(tree.generations);
    view.isolate(person);
}
function directory() {
    openPanel('Branch directory');
    content.append(node('h2',sectionView.root.name,'person'));
    for (let i=1;i<=tree.generations;i++) {
        const family=[...sectionView.members].filter(p=>p.generation===i);
        if (!family.length) continue;
        section('Generation '+i);
        for (const p of family) content.append(row(p,context(p),()=>choose(p)));
    }
}


function node(tag, text, className) {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    if (className) el.className = className;
    return el;
}
function button(text, callback, className) {
    const b = node('button',text,className);
    b.type = 'button';
    b.onclick = callback;
    return b;
}
function link(text,url) {
    const a = node('a',text+' ↗');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
}

// Preserve the existing replace-in-place person links. Completed comparisons
// get their own browser history entries, independently of the panel's Back.
function remember(hash) {
    const push=hash!==location.hash && (hash.startsWith('#connect/') || location.hash.startsWith('#connect/'));
    const state=hash.startsWith('#connect/') ? null : {group:group.map(p=>p.id),picking:current?.type==='pick'};
    window.history[push ? 'pushState' : 'replaceState'](state,'',hash || location.pathname+location.search);
}
function follow() {
    const saved=parseConnection(tree,location.hash);
    if (saved) {
        history=[];
        if (saved.error) {
            select([]);
            current={type:'invalid'};
            view.reset();
            openPanel('Family connection',location.hash);
            content.append(node('h2','Incomplete connection','person'),node('p',saved.error+' No comparison was made.'),
                button('Start a new connection',()=>revise([]),'action'));
        } else {
            select(saved.people);
            current={type:'path',...saved};
            showPath(false,false);
        }
        return;
    }
    // A profile or a return to exploration may have had a different group,
    // including no group at all. Keep those IDs out of the person link.
    const state=window.history.state;
    if (state?.group) {
        const previous=state.group.map(id=>tree.byId.get(id));
        select(previous.every(Boolean) ? previous : []);
    }
    const [,id] = location.hash.match(/^#person\/([\w-]+)$/) || [];
    const person = tree.byId.get(id);
    if (person) navigate({type:'person',p:person});
    else if (!location.hash && current) {
        reset();
        if (state?.picking) addPerson();
    }
}

function openPanel(title,hash='') {
    remember(hash);
    $('generations').open = false;
    panel.hidden = false;
    document.body.classList.add('open');
    panel.dataset.mode=current?.type || '';
    $('panelTitle').textContent = title;
    const last = history.at(-1);
    $('back').hidden = !last;
    const label = last?.type==='person' ? 'Back to '+last.p.name : last?.type==='tree' ? 'Back to the tree' :
        last?.type==='path' ? 'Back to connection' : 'Back';
    $('back').setAttribute('aria-label',label);
    $('back').title = label;
    view.point(null);
    content.replaceChildren();
    content.scrollTop = 0;
    if (!last || document.activeElement!==$('back')) $('close').focus({preventScroll:true});
    view.redraw();
}
function close() {
    panel.hidden = true;
    document.body.classList.remove('open');
    current = null;
    remember('');
    history = [];
    view.focusOn(null);
    $('scene').focus({preventScroll:true});
}
function context(p) {
    const parent = p.parents[0];
    const spouse = p.partners[0];
    const relation = p===tree.root ? 'Root of the tree' : p.grandparents.length ? 'Grandchild of '+p.grandparents[0].name
        : parent ? (p.link==='possible' ? 'Possible child of ' : 'Child of ')+parent.name
        : spouse ? 'Spouse of '+spouse.name : p.birthplace;
    return [years(p),relation,p.id.toUpperCase()].filter(Boolean).join(' · ');
}
function row(p, subtext, callback, className='') {
    const b = button('',callback,'row '+className);
    const small = node('small',subtext);
    b.append(node('span',p.name),small);
    articleOn('tree',p.id).then(article=>{ if (article) small.append(' · ',node('b','Biography')); });
    return b;
}
function section(title) {
    content.append(node('h3',title));
}
function choose(p,sibling) {
    if (current?.type==='pick') {
        if (group.includes(p)) {
            $('pickStatus').textContent=p.name+' is already selected.';
        } else revise([...group,p],current.onTree);
        return;
    }
    if (current?.type==='person' && current.p===p) {
        look('family');
        return;
    }
    navigate({type:'person',p,siblingTop:sibling?.getBoundingClientRect().top});
}
// Leaving a panel notes what the tree was showing and from where. Going back
// brings that view back along with the panel.
function leave(next) {
    const spot = {place:view.snapshot(),generation:lastGeneration,scroll:content.scrollTop};
    if (current?.type==='person') {
        spot.siblingsOpen=!!content.querySelector('.sibling[open]');
        spot.evidenceOpen=!!content.querySelector('.evidence[open]');
    }
    if (current && current.type!=='invalid') {
        if (current.type!=='pick' || !next.people) history.push(Object.assign(current,spot));
    } else if (next.type==='person') history.push({type:'tree',...spot});
    current = next;
}
function navigate(next,back=false) {
    if (back) {
        if (next.type==='tree') close();
        else current = next;
        if (next.generation!==lastGeneration) showThrough(next.generation);
        view.restore(next.place);
    } else leave(next);
    if (next.type==='tree') return;
    if (next.people) select(next.people);
    if (next.type==='person') profile(next.p,next.mode,back);
    else if (next.type==='branch') {
        if (!back && sectionView?.root!==next.p) view.isolate(next.p);
        directory();
    }
    else if (next.type==='path') showPath(back);
    else search(next.type,next.query);
}

function select(people) {
    group=people;
    $('groupCount').textContent=people.length;
    $('groupCount').hidden=!people.length;
    $('compare').setAttribute('aria-label',people.length ? 'Resume connection · '+people.length+' selected' : 'Find connection');
}
function revise(people,onTree=false) {
    navigate({type:people.length>=2 ? 'path' : 'pick',people,onTree});
}
function addPerson(onTree=false) {
    navigate({type:'pick',people:group,onTree});
}
function clearGroup() {
    select([]);
    reset();
}
function search(type,query='') {
    const picking=type==='pick';
    openPanel(picking ? group.length ? 'Add a person' : 'Find connection' : 'Search family',
        picking && group.length>=2 ? connectionHash(group) : '');
    if (picking) {
        const status=node('p',group.length ? 'Choose another person by name or on the tree.' :
            'Choose two or more people. If someone is missing, choose their nearest known ancestor in the public tree.','from');
        status.id='pickStatus';
        status.setAttribute('role','status');
        const choices=node('div',null,'choices');
        for (const p of group) {
            const drop=button(p.name+' · '+p.id.toUpperCase()+' ×',()=>revise(group.filter(q=>q!==p),current.onTree));
            drop.setAttribute('aria-label','Remove '+p.name+' '+p.id);
            choices.append(drop);
        }
        const tools=node('div',null,'pickTools');
        if (group.length>=2) tools.append(button('View connection',()=>revise(group)));
        tools.append(button(current.onTree ? 'Search by name' : 'Pick on tree',()=>addPerson(!current.onTree)));
        if (group.length) tools.append(button('Clear',clearGroup));
        content.append(choices,status,tools);
        if (current.onTree) {
            status.textContent='Select a name or dot on the tree.';
            showThrough(tree.generations);
            if (view.snapshot().showing) view.reset();
            $('scene').focus({preventScroll:true});
            return;
        }
        if (group.length<2 && view.snapshot().showing?.group) view.reset();
    }
    const field = node('input');
    field.type = 'search';
    field.placeholder = 'Name, year or entry number';
    field.setAttribute('aria-label', field.placeholder);
    field.autocomplete = 'off';
    field.value = query;
    const heading = node('h3');
    heading.setAttribute('aria-live','polite');
    const results = node('div');
    content.append(field,heading,results);
    function render() {
        const text = field.value.trim();
        current.query = text;
        const featured = [...tree.line,...tree.root.children,
            ...tree.people.filter(p=>p.children.length>=8 && !p.partner)];
        const matches = text ? searchFamily(tree.people,text) : [...new Set(featured)];
        heading.textContent = text ? matches.length+(matches.length===1 ? ' result' : ' results') : 'Start exploring';
        results.replaceChildren();
        let shown = 0;
        function more() {
            for (const p of matches.slice(shown,shown+40)) {
                const result=row(p,context(p),()=>choose(p));
                if (picking && group.includes(p)) {
                    result.disabled=true;
                    result.prepend(node('small','Already selected'));
                }
                results.append(result);
            }
            shown += 40;
            if (matches.length>shown) {
                const b = button('Show more',()=>{b.remove();more();},'action');
                results.append(b);
            }
        }
        more();
        if (!matches.length) results.append(node('p','Try a shorter name, a different spelling or an entry number. People born after 1929 are omitted unless their death is documented.'));
    }
    field.oninput = render;
    field.onkeydown = e=>{
        if (e.key==='Enter' && !e.isComposing) {
            e.preventDefault();
            const first=results.querySelector('button');
            const id=field.value.trim().toLowerCase();
            if (results.children.length===1 || /\d/.test(id) && tree.byId.has(id)) first?.click();
            else results.querySelector('button:enabled')?.focus();
        }
        if (e.key==='ArrowDown') {
            e.preventDefault();
            results.querySelector('button:enabled')?.focus();
        }
    };
    field.focus({preventScroll:true});
    render();
}

const photos = {
    store: ['1892-eureka-hardware-store','David’s hardware store, Eureka, 1892. The handwritten D. Isaak marks the man at the left.',true],
    band: ['1922-eureka-band','Albert kneels at the far left of the front row in the Eureka City Band, 1922.',true],
    eva: ['eva-roesch-portrait','Eva Roesch as a girl. Stanton Photo Novelty Co., McBirney family collection.',true],
    william: ['william-isaak-1910','William Isaak Jr. of Parkston. Hutchinson County atlas, 1910, p. 79.'],
    henry: ['/eureka/archive/p011-richard-henry-isaak.jpg','Richard Henry Isaak, entertainment chairman. Eureka 1887–1937, p. 11.'],
    alice: ['alice-isaak-child','Alice Isaak as a child. McBirney family collection.',true],
    allegra: ['1930-allegra-roesch-grandparents','Allegra with her Roesch grandparents near Eureka, 1930.'],
    jack: ['jack-mcbirney-portrait','Jack McBirney. McBirney family collection.',true]
};

// Three ways to see the selected person in the tree.
function show(p,mode) {
    const highest = mode==='branch' ? tree.generations :
        Math.max(p.generation,...(mode==='line' ? rootPath(tree,p) : p.edges).map(s=>s.person.generation));
    if (highest>lastGeneration) showThrough(highest);
    if (mode==='branch') view.isolate(p);
    else view.focusOn(p,mode==='line');
}
function look(mode) {
    current.mode = mode;
    for (const b of content.querySelectorAll('.views button')) b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
    show(current.p,mode);
}

function profile(p,mode='family',back=false) {
    const following = content.contains(document.activeElement);
    openPanel('Generation '+p.generation+'  ·  '+p.id.toUpperCase(),'#person/'+p.id);
    if (!back) show(p,mode);
    const family = familyCard(p,{mode,onChoose:choose,onMode:look,onPoint:view.point});
    const siblings=family.querySelector('details.sibling');
    if (siblings) siblings.open=back ? current.siblingsOpen : current.siblingTop!=null;
    const heading = node('div',null,'profileHeading'), identity = node('div');
    identity.append(node('h2',p.name,'person'));
    const dates = years(p);
    if (dates) identity.append(node('span',dates,'lifespan'));
    heading.append(identity);
    articleOn('tree',p.id).then(article=>{
        if (!article) return;
        // A chart entry can cover two accounts. Name the subject and keep their dates separate.
        const several = p.accounts?.length > 1;
        if (!dates && !several && article.dates) identity.append(node('span',article.dates,'lifespan'));
        heading.append(readingLink(article,several));
    });
    const included=group.includes(p);
    const action=included ? 'Resume connection' : group.length ? 'Add to connection' : 'Find connection to…';
    content.append(heading,button(action,()=>revise(included ? group : [...group,p]),'action comparePerson'),family);
    if (p.photo) {
        const [file,desc,hasScreenCopy] = photos[p.photo];
        const a = link('', file.startsWith('/') ? file : '/img/photos/'+file+'.jpg');
        a.className = 'photo '+p.photo;
        const img = node('img');
        img.alt = desc;
        img.src = hasScreenCopy ? '/img/screen/'+file+'.webp' : a.href;
        a.replaceChildren(img);
        content.append(a,node('small',desc+' Open photograph ↗','caption'));
    }
    for (const [title,date,place] of [['Born',p.born,p.birthplace],['Died',p.died,p.deathplace]]) {
        if (date || place) {
            const fact = node('div',null,'fact');
            fact.append(node('span',title),fill(node('div'),[date,place].filter(Boolean).join(' · '),{place:true}));
            content.append(fact);
        }
    }
    if (p.bio) content.append(fill(node('p'),p.bio));
    if (p.note) content.append(fill(node('p',null,'note'),p.note));
    for (const account of p.accounts || []) {
        section(account.name);
        content.append(fill(node('p'),[account.born,account.birthplace].join(' · '),{place:true}));
        if (account.died) content.append(fill(node('p'),'Died '+account.died+' · '+account.deathplace,{place:true}));
        content.append(node('p',account.detail));
    }
    if (p.mark) content.append(node('p','The chart marks generation '+p.mark+'. Following the connecting lines gives generation '+p.generation+'.','note'));
    if (p.portrait) content.append(link('See the family photographs on NDGenWeb',p.portrait));
    const sources=node('details',null,'evidence');
    sources.open=!!current.evidenceOpen;
    sources.append(node('summary','Relationship evidence'));
    for (const [role,title] of [['Parent',p.link==='possible' ? 'Possible parents' : 'Parents'],['Partner','Spouses'],['Child','Children'],
        ['Grandparent','Grandparents · parent omitted'],['Grandchild','Grandchildren · parent omitted']]) {
        const relatives = p.edges.filter(s=>s.role===role);
        if (!relatives.length) continue;
        sources.append(node('h3',title));
        for (const {person,edge} of relatives) {
            const type = evidence(edge);
            sources.append(row(person,[years(person),type].filter(Boolean).join(' · '),()=>choose(person),
                edge.status==='possible' ? 'possible' : ''));
        }
    }
    if (p.edges.length) content.append(sources);
    section('Sources');
    if (/^c\d+[abst]?$/.test(p.id)) content.append(node('p','Richard A. Isaak, Isaak Familytree, March 8, 1952, with later annotations.'));
    for (const key of p.sources || []) {
        const {title,url} = tree.sources[key];
        content.append(url ? link(title,url) : node('p',title));
    }
    // Keep the sibling just chosen in place even if the new heading is taller.
    if (back) content.scrollTop=current.scroll;
    else if (siblings?.open) {
        const selected=siblings.querySelector('[aria-current]');
        if (following) selected.focus({preventScroll:true});
        content.scrollTop+=selected.getBoundingClientRect().top-current.siblingTop;
        selected.scrollIntoView({block:'nearest'});
    } else if (following) family.querySelector('.views button')?.focus({preventScroll:true});
}

function showPath(back,animate=true) {
    const result=current.result ||= groupConnection(tree,group);
    openPanel('Family connection',connectionHash(group,current.chart));
    function render() {
        content.replaceChildren(connectionPanel(result,{
            chart:current.chart,line:current.line,inspect,profile:choose,point:view.point,
            remove:p=>revise(group.filter(q=>q!==p)),add:()=>addPerson(),clear:clearGroup
        }));
    }
    function inspect(line) {
        current.line=line;
        view.point(null);
        view.trace(result,line);
        render();
        const section=content.querySelector('.inspected');
        if (section) {
            section.querySelector('button').focus({preventScroll:true});
            section.scrollIntoView({block:'start'});
        } else {
            content.scrollTop=0;
            content.querySelector('.pick').focus({preventScroll:true});
        }
    }
    render();
    if (back) {
        content.scrollTop=current.scroll;
    } else {
        content.querySelector('h2').focus({preventScroll:true});
        const highest=Math.max(...result.nodes.map(p=>p.generation));
        if (highest>lastGeneration) showThrough(highest);
        view.trace(result,null,animate);
    }
}

function guide() {
    history = [];
    current = null;
    openPanel('About this tree');
    content.append(node('h2','Explore a family','person'),
        node('p','Spin the tree sideways or use the arrows beside the branch name. Names appear as their branches turn toward you. The people with a biography in the encyclopedia are named early, with a line under the name. Pale dots mark relatives coming into view.'),
        node('p','Double-click a limb or double-tap a name to focus on that family. Use the family name to browse everyone in the branch, and Whole tree to return.'),
        node('p','Start at the roots. Each dot marks a person. Follow a branch upward to the next generation. Select the count under the title to grow the tree one generation at a time.'),
        node('p','Scroll or pinch toward a person or fork to move in among the branches. More names appear as they draw apart. Up close, turning goes around the part you moved to. Zoom out to see the whole tree again.'),
        node('p','Pick a name or dot to move in on that person’s immediate family. The leaves and the rest of the tree fade back, and the color of each name tells parents, siblings, spouse and children apart. The panel lists the same people under the same colors. Choose one to move to their family. With a mouse, point at a name to read the relation and dates, or at someone in the panel to find them in the tree. The back arrow returns to the view you left.'),
        node('p','Ancestors lights the path from Michael Andreas. For relatives connected through a marriage, look for the name of the spouse or Isaak connection. Descendants sets a branch apart.'),
        node('p','Use Find connection to select two people, then Add person for each additional line. Choose the closest known ancestor shown for anyone outside the public tree. Pick a numbered name to inspect its line or Fit all to see the group. Copy link shares just the public entries. The numbered connection button resumes your group while you explore.'),
        node('p','Use the leaf button to switch between evening light and a blue tree at nightfall. Drag sideways to turn the tree. Use the turn or pan button to choose what dragging does. Hold Shift for the other mode. Use the arrow keys to move, + and − to zoom and Home to start over. With a name focused by Tab, + moves toward that person.'));
    section('Reading the lines');
    content.append(node('p','Amber traces Allegra’s branch. Each numbered level represents one generation. Lilac lines join spouses. Mint lines trace a connection. A thicker stretch belongs to several lines. A double line shows a marriage.'),
        node('p','The lists hold the relatives known from the chart and the records, and may be incomplete. Open Siblings to see everyone who shares at least one recorded parent. Children appear under a spouse only when the tree names both parents. A dashed line, a hollow dot or a question mark means the relationship is uncertain.'),
        node('p','Dashed lines mark uncertain links. Michael Andreas is a single root in this view. The 1952 chart names Johann Michel as Karl’s father. Another account names Andreas as the younger Michel’s father. Their identities and Karl’s parentage remain open questions.','note'),
        node('p','The chart and its handwritten additions supply the branches. A solid link can still rest on the chart alone. Profiles distinguish these links from those supported by other records. A question mark flags an uncertain reading or date.'),
        link('Read the source comparisons','https://github.com/KristianWindsor/isaakstory.org/blob/main/research/dossiers/topics/isaak-family-tree.md'));
    section('The place');
    content.append(fill(node('p'),'The tree stands on the hill of [Zion Lutheran Cemetery](/history/zion-lutheran-cemetery-eureka), just south of Eureka, South Dakota, where David and Gottlieb Isaak are buried. The opening view looks north-northeast, toward Eureka.'),
        node('p','The hills and lakes follow aerial surveys. The town, roads, fields and the cemetery’s stones and evergreens are left out, as if nobody had settled here yet. The ground also slopes away on every side, more than in life, so that the names stand against the sky. The sky, the grass and the tree are imagined.','note'));
    section('Who is shown');
    content.append(node('p','This tree ends with Allegra’s generation. To protect relatives’ privacy, some branches end earlier. People born after 1929 appear only when there is evidence of their death. Recent entries with no reliable date are also omitted.'));
}

function setRotate(on) {
    rotating = on;
    view.rotate(on);
    $('rotate').setAttribute('aria-pressed',String(on));
    $('pan').setAttribute('aria-pressed',String(!on));
    $('hint').textContent = on ? 'Drag to turn   ·   Scroll to move closer   ·   Shift + drag to pan' : compact.matches ?
        'Pinch to zoom · Drag to pan' : 'Drag to pan   ·   Scroll to move closer   ·   Shift + drag to rotate';
}
function reset() {
    close();
    $('generations').open = false;
    showThrough(tree.generations);
    setRotate(true);
    view.reset();
}
function showThrough(generation) {
    lastGeneration = generation;
    view.limit(generation);
    const count = tree.people.filter(p=>p.generation<=generation).length;
    $('branchBar').hidden=generation<2;
    $('count').textContent = count+(count===1 ? ' person' : ' people')+'  ·  '+generation+(generation===1 ? ' generation' : ' generations');
    Array.from($('levels').children).forEach((b,i)=>b.setAttribute('aria-pressed',String(i+1===generation)));
}

function start(data, articles) {
    for (const [role,[,color]] of Object.entries(relation)) document.documentElement.style.setProperty('--'+role,color);
    tree = familyTree(data, articles);
    view = scene(tree,choose,isolate,onTurn);
    for (let g=1;g<=tree.generations;g++) {
        const level = button(String(g),()=>{
            if (!panel.hidden) close();
            showThrough(g);
            view.reset();
        });
        level.setAttribute('aria-label','Through generation '+g);
        $('levels').append(level);
    }
    $('generations').ontoggle = ()=>view.redraw();
    showThrough(tree.generations);
    setRotate(true);
    follow();
}

try {
    // The people with articles are named sooner. Their list is built on request, so it can't be preloaded,
    // but it is small and already on its way. If it's slow, the tree starts without it.
    const late = new Promise(resolve => setTimeout(() => resolve(new Map()), 1500));
    const [response, articles] = await Promise.all([fetch(import.meta.resolve('../data/family.json')),
        Promise.race([titlesById('tree'), late])]);
    if (!response.ok) throw new Error('Chart unavailable');
    start(await response.json(), articles.keys());
    $('status').hidden = true;
} catch (error) {
    $('status').textContent = 'The tree could not load. Reload the page to try again.';
    throw error;
}
$('search').onclick = ()=>current?.type==='pick' ? addPerson() : navigate({type:'search'});
$('compare').onclick = ()=>revise(group);
$('back').onclick = ()=>navigate(history.pop(),true);
$('close').onclick = close;
$('guide').onclick = guide;
$('isolate').onclick = ()=>isolate(view.currentBranch());
$('directory').onclick = ()=>navigate({type:'branch',p:sectionView.root});
$('whole').onclick = ()=>{
    close();
    view.whole();
};
for (const [id,step] of [['previousBranch',-1],['nextBranch',1]]) {
    $(id).onclick=()=>{
        close();
        view.adjacent(step);
    };
}
$('skin').onclick = ()=>{
    const neon=$('skin').getAttribute('aria-pressed')!=='true';
    $('skin').setAttribute('aria-pressed',String(neon));
    $('skin').title=neon ? 'Switch to evening light and natural bark' : 'Switch to nightfall and a blue tree';
    document.documentElement.classList.toggle('night',neon);
    document.querySelector('meta[name=theme-color]').content=neon ? '#070f17' : '#4f5254';
    view.skin(neon);
};
$('in').onclick = ()=>view.zoom(1.45);
$('out').onclick = ()=>view.zoom(1/1.45);
$('rotate').onclick = ()=>setRotate(true);
$('pan').onclick = ()=>setRotate(false);
$('reset').onclick = reset;
addEventListener('hashchange',follow);
compact.addEventListener('change',()=>setRotate(rotating));
document.addEventListener('pointerdown',e=>{
    if (!e.target.closest('#generations')) $('generations').open = false;
});
document.addEventListener('keydown',e=>{
    if (e.key==='Escape') {
        if ($('generations').open) $('generations').open = false;
        else if (panel.hidden && sectionView) view.whole();
        else close();
        return;
    }
    if (e.target.tagName==='INPUT' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key==='/') {e.preventDefault();$('search').click();}
    if (e.key==='Home') reset();
    if (e.key==='+' || e.key==='=') $('in').click();
    if (e.key==='-') $('out').click();
});
