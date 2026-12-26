import {familyTree, connection, kinship, searchFamily, withFamilyCopy, years} from './family.js';
import {scene} from './scene.js';

const $ = id => document.getElementById(id);
const panel = $('panel'), content = $('content');
const compact = matchMedia('(max-width: 700px)');
let original, tree, view, first, current, history = [], rotating = false;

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

function openPanel(title) {
    panel.hidden = false;
    document.body.classList.add('open');
    $('panelTitle').textContent = title;
    $('back').hidden = !history.length;
    content.replaceChildren();
    content.scrollTop = 0;
    $('close').focus({preventScroll:true});
    view.redraw();
}
function close() {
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
    const relation = p.alternative ? 'Possible fathers — '+p.parents.map(a=>a.name).join(' or ')
        : parent ? (p.link==='possible' ? 'Possible child of ' : 'Child of ')+parent.name
        : spouse ? 'Spouse of '+spouse.name : p.birthplace;
    return [years(p),relation,p.id.toUpperCase()].filter(Boolean).join(' · ');
}
function row(p, subtext, callback, className='') {
    const b = button('',callback,'row '+className);
    b.append(node('span',p.name),node('small',subtext));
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
    navigate({type:'person',p});
}
function navigate(next,back=false) {
    if (current && !back) history.push(current);
    current = next;
    first = null;
    if (next.type==='person') profile(next.p);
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
        const featured = [...tree.candidates,...tree.line,...tree.candidates[0].children,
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
        if (!matches.length) results.append(node('p','Try a shorter name, a different spelling or an entry number. Some names are private.'));
    }
    field.oninput = render;
    field.onkeydown = e=>{
        if (e.key==='Enter' && !e.isComposing) results.querySelector('button')?.click();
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
    allegra: ['1955-jack-allegra-mike-mcbirney','Allegra at the Luther League convention in Texas, 1955.'],
    jack: ['1955-jack-allegra-mike-mcbirney','Jack at the Luther League convention in Texas, 1955.']
};

function profile(p) {
    openPanel('Generation '+p.generation+'  ·  '+p.id.toUpperCase());
    view.focusOn(p);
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
    content.append(node('h2',p.name,'person'));
    for (const [title,date,place] of [['Born',p.born,p.birthplace],['Died',p.died,p.deathplace]]) {
        if (date || place) {
            const fact = node('div',null,'fact');
            fact.append(node('span',title),node('div',[date,place].filter(Boolean).join(' · ')));
            content.append(fact);
        }
    }
    if (p.private) {
        content.append(node('p','This entry may refer to a living person. The chart position is preserved without identifying details.'),
            button('Open a family copy',()=>{guide();content.scrollTop=content.scrollHeight;},'action'));
    }
    if (p.bio) content.append(node('p',p.bio));
    if (p.note) content.append(node('p',p.note,'note'));
    if (p.mark) content.append(node('p','The chart marks generation '+p.mark+'. Following the connecting lines gives generation '+p.generation+'.','note'));
    if (p.portrait) content.append(link('See the family photographs on NDGenWeb',p.portrait));
    content.append(button('Find connection to…',()=>navigate({type:'pair',p}),'action'));
    for (const [role,title] of [['Parent',p.alternative ? 'Possible fathers' : 'Parents'],['Partner','Spouses'],['Child','Children']]) {
        const relatives = p.edges.filter(s=>s.role===role);
        if (!relatives.length) continue;
        section(title);
        for (const {person,edge} of relatives) {
            let type = evidence(edge);
            if (p.alternative && role==='Parent') type = edge.kind==='alternative' ? 'Research candidate' : '1952 chart';
            content.append(row(person,[years(person),type].filter(Boolean).join(' · '),()=>choose(person),
                edge.status==='possible' ? 'possible' : ''));
        }
    }
    const siblings = new Set(p.parents.flatMap(q=>q.children));
    siblings.delete(p);
    if (siblings.size) {
        section('Siblings');
        for (const s of siblings) {
            const unsure = p.link==='possible' || s.link==='possible';
            content.append(row(s,unsure ? 'Possible sibling' : context(s),()=>choose(s)));
        }
    }
    section('Sources');
    if (/^c\d+[abst]?$/.test(p.id)) content.append(node('p','Richard A. Isaak, Isaak Familytree, March 8, 1952, with later annotations.'));
    for (const key of p.sources || []) {
        const {title,url} = tree.sources[key];
        content.append(url ? link(title,url) : node('p',title));
    }
    if (p.reading) {
        section('From your family copy');
        content.append(node('p',p.reading));
    }
}

function evidence(edge) {
    return edge.status==='possible' ? 'Uncertain' : edge.status==='record' ? 'Record supported' : 'Family chart';
}
function showPath(a,b,revisit=false) {
    if (!revisit) {
        history.push(current);
        current = {type:'path',a,b};
    }
    first = null;
    openPanel('Family connection');
    const steps = connection(a,b);
    content.append(node('h2',a.name+' → '+b.name,'person'));
    if (!steps) {
        content.append(node('p','No supported route joins these entries. It would require treating both candidates for the same father as parents together.','note'));
        view.trace([a,b],[]);
    } else {
        view.trace([a,...steps.map(s=>s.person)],steps.map(s=>s.edge));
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
        const previous = role==='Parent' ? edge.b : role==='Child' ? edge.a : edge.a===person ? edge.b : edge.a;
        content.append(row(person,direction+' of '+previous.name+' · '+evidence(edge),()=>choose(person),edge.status==='possible' ? 'possible' : ''));
    }
    if (!steps) content.append(row(b,context(b),()=>choose(b)));
    content.append(button('New connection',()=>navigate({type:'pair'}),'action'));
}

function guide() {
    history = [];
    first = current = null;
    openPanel('About this tree');
    content.append(node('h2','Following Allegra’s line','person'),
        node('p','Select a star to meet someone. Zoom closer for more names, or search for a person and follow their relatives. Find connection traces a route between two people.'),
        node('p','Drag to pan. Pinch or scroll to zoom. Turn on the orbit button and drag to rotate. On a keyboard, use the arrow keys, Shift to rotate, + and − to zoom and Home to start over.'));
    section('Reading the lines');
    content.append(node('p','Gold follows Allegra’s ancestry. Blue branches lead to other relatives. Lilac lines join spouses. The highlighted route between two people is mint green.'),
        node('p','Dashed lines mark uncertain links. Richard A. Isaak’s 1952 chart names Johann Michel as Karl’s father. Research favors Andreas. No known record settles the question.','note'),
        node('p','The chart and its handwritten additions supply the branches. A solid link can still rest on the chart alone. Profiles distinguish these links from those supported by other records. A question mark flags an uncertain reading or date.'),
        link('Read the source comparisons','https://github.com/KristianWindsor/isaakstory.org/blob/main/research/dossiers/topics/isaak-family-tree.md'));
    section('Family copy');
    content.append(node('p','Some names are private. If you have the original Markdown transcription, you can reveal entries in this tab. The file stays on your device. Reload to clear it.'));
    const file = node('input');
    file.type = 'file';
    file.accept = '.md,text/markdown';
    file.setAttribute('aria-label','Open family transcription');
    const feedback = node('p');
    feedback.setAttribute('role','alert');
    file.onchange = async ()=>{
        if (!file.files.length) return;
        try {
            const data = withFamilyCopy(original,await file.files[0].text());
            start(data,true);
            close();
        } catch (error) {feedback.textContent = error.message;}
    };
    content.append(file,feedback);
}

function setRotate(on) {
    rotating = on;
    view.rotate(on);
    $('rotate').setAttribute('aria-pressed',String(on));
    $('hint').textContent = on ? 'Drag to rotate · Tap orbit again to pan' : compact.matches ?
        'Pinch to zoom · Drag to pan' : 'Drag to pan   ·   Scroll to zoom   ·   Shift + drag to rotate';
}
function reset() {
    close();
    setRotate(false);
    view.reset();
}
function start(data,local=false) {
    view?.destroy();
    tree = familyTree(data);
    view = scene(tree,choose);
    const generations = Math.max(...tree.people.map(p=>p.generation));
    $('count').textContent = tree.people.length+' entries  ·  '+generations+' generations'+(local ? '  ·  Local copy' : '');
    setRotate(false);
}

try {
    const response = await fetch('./data/family.json');
    if (!response.ok) throw new Error('Chart unavailable');
    original = await response.json();
    start(original);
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
$('in').onclick = ()=>view.zoom(1.45);
$('out').onclick = ()=>view.zoom(1/1.45);
$('rotate').onclick = ()=>setRotate(!rotating);
$('reset').onclick = reset;
compact.addEventListener('change',()=>setRotate(rotating));
document.addEventListener('keydown',e=>{
    if (e.key==='Escape') {close();return;}
    if (e.target.tagName==='INPUT' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key==='/') {e.preventDefault();$('search').click();}
    if (e.key==='Home') reset();
    if (e.key==='+' || e.key==='=') $('in').click();
    if (e.key==='-') $('out').click();
});
