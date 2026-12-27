import {familyTree, connection, kinship, searchFamily, years} from './family.js';
import {scene} from './scene.js';
import {familyCard} from './card.js';
import {relation} from './kin.js';
import {articleOn, fill, readingLink} from '../../history/links.js';

const $ = id => document.getElementById(id);
const panel = $('panel'), content = $('content');
const compact = matchMedia('(max-width: 700px)');
let tree, view, first, current, lastGeneration, history = [], rotating = false;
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

// Keeps the address on the open person. This file has its own history, so name the browser's.
function remember(p) {
    window.history.replaceState(null,'',p ? '#person/'+p.id : location.pathname+location.search);
}
// /family-tree/#person/c207 opens David
function follow() {
    const [,id] = location.hash.match(/^#person\/([\w-]+)$/) || [];
    const person = tree.people.find(p=>p.id===id);
    if (person) navigate({type:'person',p:person});
}

function openPanel(title) {
    remember();
    $('generations').open = false;
    panel.hidden = false;
    document.body.classList.add('open');
    $('panelTitle').textContent = title;
    const last = history.at(-1);
    $('back').hidden = !last;
    const label = last?.type==='person' ? 'Back to '+last.p.name : last?.type==='tree' ? 'Back to the tree' : 'Back';
    $('back').setAttribute('aria-label',label);
    $('back').title = label;
    view.point(null);
    content.replaceChildren();
    content.scrollTop = 0;
    if (!last || document.activeElement!==$('back')) $('close').focus({preventScroll:true});
    view.redraw();
}
function close() {
    remember();
    panel.hidden = true;
    document.body.classList.remove('open');
    first = current = null;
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
function choose(p) {
    if (current?.type==='pair' && !first) {
        navigate({type:'pair',p});
        return;
    }
    if (first) {
        if (p!==first) showPath(first,p);
        return;
    }
    if (current?.type==='person' && current.p===p) {
        look('family');
        return;
    }
    navigate({type:'person',p});
}
// Leaving a panel notes what the tree was showing and from where. Going back
// brings that view back along with the panel.
function leave(next) {
    const spot = {place:view.snapshot(),generation:lastGeneration};
    if (current) history.push(Object.assign(current,spot));
    else if (next.type==='person') history.push({type:'tree',...spot});
    current = next;
}
function navigate(next,back=false) {
    first = null;
    if (back) {
        if (next.type==='tree') close();
        else current = next;
        if (next.generation!==lastGeneration) showThrough(next.generation);
        view.restore(next.place);
    } else leave(next);
    if (next.type==='tree') return;
    if (next.type==='person') profile(next.p,next.mode,back);
    else if (next.type==='branch') {
        if (!back && sectionView?.root!==next.p) view.isolate(next.p);
        directory();
    }
    else if (next.type==='path') showPath(next.a,next.b,true);
    else search(next.type,next.p,next.query);
}
function search(type, from, query='') {
    first = from;
    openPanel(from ? 'Choose second person' : type==='pair' ? 'Choose first person' : 'Search family');
    if (from) content.append(node('p','From '+from.name,'from'));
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
        const matches = (text ? searchFamily(tree.people,text) : [...new Set(featured)]).filter(p=>p!==from);
        heading.textContent = text ? matches.length+(matches.length===1 ? ' result' : ' results') : 'Start exploring';
        results.replaceChildren();
        let shown = 0;
        function more() {
            for (const p of matches.slice(shown,shown+40)) {
                results.append(row(p,context(p),()=>choose(p)));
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
            results.querySelector('button')?.click();
        }
        if (e.key==='ArrowDown') {
            e.preventDefault();
            results.querySelector('button')?.focus();
        }
    };
    field.focus({preventScroll:true});
    render();
}

const photos = {
    store: ['1892-eureka-hardware-store','David’s hardware store, Eureka, 1892. The handwritten D. Isaak marks the man at the left.'],
    band: ['1922-eureka-band','Albert sits at the far left of the front row in the Eureka City Band, 1922.'],
    allegra: ['1930-allegra-roesch-grandparents','Allegra with her Roesch grandparents near Eureka, 1930.']
};

// Three ways to see the selected person in the tree.
function show(p,mode) {
    const highest = mode==='branch' ? tree.generations :
        Math.max(p.generation,...(mode==='line' ? [] : p.edges.map(s=>s.person.generation)));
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
    openPanel('Generation '+p.generation+'  ·  '+p.id.toUpperCase());
    remember(p);
    if (!back) show(p,mode);
    const family = familyCard(p,{mode,onChoose:choose,onMode:look,onPoint:view.point});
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
    content.append(heading,family);
    // Someone moving through the family by keyboard stays in the list.
    if (following) (family.querySelector('[aria-current]') || family.querySelector('.views button'))?.focus({preventScroll:true});
    if (p.photo) {
        const [file,desc] = photos[p.photo];
        const a = link('', '/img/photos/'+file+'.jpg');
        a.className = 'photo '+p.photo;
        const img = node('img');
        img.alt = desc;
        img.src = a.href;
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
    content.append(button('Find connection to…',()=>navigate({type:'pair',p}),'action'));
    for (const [role,title] of [['Parent',p.link==='possible' ? 'Possible parents' : 'Parents'],['Partner','Spouses'],['Child','Children'],
        ['Grandparent','Grandparents · parent omitted'],['Grandchild','Grandchildren · parent omitted']]) {
        const relatives = p.edges.filter(s=>s.role===role);
        if (!relatives.length) continue;
        section(title);
        for (const {person,edge} of relatives) {
            const type = evidence(edge);
            content.append(row(person,[years(person),type].filter(Boolean).join(' · '),()=>choose(person),
                edge.status==='possible' ? 'possible' : ''));
        }
    }
    section('Sources');
    if (/^c\d+[abst]?$/.test(p.id)) content.append(node('p','Richard A. Isaak, Isaak Familytree, March 8, 1952, with later annotations.'));
    for (const key of p.sources || []) {
        const {title,url} = tree.sources[key];
        content.append(url ? link(title,url) : node('p',title));
    }
}

function evidence(edge) {
    if (edge.kind==='gap') return 'Parent omitted';
    return edge.status==='possible' ? 'Uncertain' : edge.status==='record' ? 'Record supported' : 'Family chart';
}
function showPath(a,b,revisit=false) {
    if (!revisit) leave({type:'path',a,b});
    first = null;
    openPanel('Family connection');
    const steps = connection(a,b);
    const highest = Math.max(a.generation,b.generation,...(steps || []).map(s=>s.person.generation));
    if (!revisit && highest>lastGeneration) showThrough(highest);
    content.append(node('h2',a.name+' → '+b.name,'person'));
    if (!steps) {
        content.append(node('p','No route between these people has been established.','note'));
        if (!revisit) view.trace([a,b],[]);
    } else {
        const people=[a,...steps.map(s=>s.person)];
        const edges=steps.map(s=>s.edge);
        if (current.turned) people.reverse();
        if (!revisit) view.trace(people,edges);
        if (a.branch!==b.branch && a!==tree.root && b!==tree.root) {
            const toward=()=>'Turn toward '+people.at(-1).name;
            const flip=button(toward(),()=>{
                people.reverse();
                current.turned=!current.turned;
                view.trace(people,edges);
                flip.textContent=toward();
            },'branchAction');
            content.append(flip);
        }
        const disputed = steps.some(s=>s.edge.status==='possible');
        const chart = steps.some(s=>!s.edge.status);
        content.append(node('h3',(disputed ? 'Possible · ' : '') + kinship(steps)));
        content.append(node('p',disputed ? 'A possible route only. Dashed links are uncertain.' :
            chart ? 'This route includes relationships reported on the family chart.' :
            'Records support every step on this route.',disputed ? 'note' : ''));
    }
    content.append(row(a,years(a) || 'Starting person',()=>choose(a)));
    for (const {person,edge,role} of steps || []) {
        const direction = role==='Partner' ? 'Spouse' : role;
        const previous = edge.a===person ? edge.b : edge.a;
        content.append(row(person,direction+' of '+previous.name+' · '+evidence(edge),()=>choose(person),edge.status==='possible' ? 'possible' : ''));
    }
    if (!steps) content.append(row(b,context(b),()=>choose(b)));
    content.append(button('New connection',()=>navigate({type:'pair'}),'action'));
}

function guide() {
    history = [];
    first = current = null;
    openPanel('About this tree');
    content.append(node('h2','Explore a family','person'),
        node('p','Spin the tree sideways or use the arrows beside the branch name. Names appear as their branches turn toward you. Pale dots mark relatives coming into view.'),
        node('p','Double-click a limb or double-tap a name to focus on that family. Use the family name to browse everyone in the branch, and Whole tree to return.'),
        node('p','Start at the roots. Each dot marks a person. Follow a branch upward to the next generation. Select the count under the title to grow the tree one generation at a time.'),
        node('p','Scroll or pinch toward a person or fork to move in among the branches. More names appear as they draw apart. Up close, turning goes around the part you moved to. Zoom out to see the whole tree again.'),
        node('p','Pick a name or dot to move in on that person’s immediate family. The leaves and the rest of the tree fade back, and the color of each name tells parents, siblings, spouse and children apart. The panel lists the same people under the same colors. Choose one to move to their family. With a mouse, point at a name to read the relation and dates, or at someone in the panel to find them in the tree. The back arrow returns to the view you left.'),
        node('p','In the panel, Ancestors lights the path from Michael Andreas to that person and Descendants sets their branch apart. Use Find connection to trace the path between any two people.'),
        node('p','Use the leaf button to switch between evening light and a blue tree at nightfall. Drag sideways to turn the tree. Use the turn or pan button to choose what dragging does. Hold Shift for the other mode. Use the arrow keys to move, + and − to zoom and Home to start over. With a name focused by Tab, + moves toward that person.'));
    section('Reading the lines');
    content.append(node('p','Amber traces Allegra’s branch. Each numbered level represents one generation. Lilac lines join spouses. The highlighted route between two people is mint green.'),
        node('p','The lists hold the relatives known from the chart and the records, and may be incomplete. Siblings share at least one recorded parent. A dashed outline, a hollow dot or a question mark means that the relationship is uncertain.'),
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

function start(data) {
    for (const [role,[,color]] of Object.entries(relation)) document.documentElement.style.setProperty('--'+role,color);
    tree = familyTree(data);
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
    const response = await fetch('./data/family.json');
    if (!response.ok) throw new Error('Chart unavailable');
    start(await response.json());
    $('status').hidden = true;
} catch (error) {
    $('status').textContent = 'The tree could not load. Reload the page to try again.';
    throw error;
}
$('search').onclick = ()=>navigate({type:'search'});
$('compare').onclick = ()=>navigate({type:'pair'});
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
