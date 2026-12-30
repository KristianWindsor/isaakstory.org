import {eldest, household, short, years} from './family.js';
import {relation} from './kin.js';

// The immediate family at the top of a profile: three ways to look at the
// tree and everyone in the close view, including people behind a limb.
// It knows nothing of the scene or the rest of the panel.
const list=people=>people.map(short).join(', ').replace(/, ([^,]*)$/,' and $1');

export function familyCard(p,{mode,onChoose,onMode,onPoint}) {
    const el=(tag,text,className)=>Object.assign(document.createElement(tag),{textContent:text || '',className:className || ''});
    const card=el('section','','family');
    card.setAttribute('aria-label','Immediate family');
    const {grandparents,parents,siblings,partners,children,grandchildren}=household(p);

    const host=p.partners.find(q=>q.id===p.partner);
    const of=host && host.name.replace(/^Dr\. /,'').split(' ')[0]+'’s ';
    const modes=[['family','Family'],
        (parents.length || grandparents.length || host || p.via) &&
            ['line',host && !host.byMarriage ? of+'line' : p.byMarriage ? 'Isaak connection' : 'Ancestors'],
        (host || parents.length || grandparents.length || p.via) && (children.some(c=>!c.person.apart) || grandchildren.length) && ['branch',host ? of+'branch' : 'Descendants']].filter(Boolean);
    const views=el('div','','views');
    views.setAttribute('role','group');
    views.setAttribute('aria-label','Show in the tree');
    for (const [key,name] of modes) {
        const b=el('button',name);
        b.type='button';
        b.dataset.mode=key;
        b.setAttribute('aria-pressed',String(key===mode));
        b.onclick=()=>onMode(key);
        views.append(b);
    }
    if (modes.length>1) card.append(views);

    function relative({person,role,possible}) {
        const b=el('button','','relative'+(possible ? ' possible' : ''));
        b.type='button';
        b.dataset.person=person.id;
        const dates=years(person);
        b.append(el('span',person.name+(possible ? '?' : '')));
        if (dates) b.append(el('small',dates));
        const [word]=relation[role];
        b.setAttribute('aria-label',[person.name,dates,role==='self' ? 'Selected' :
            possible ? 'Possible '+word.toLowerCase() : word].filter(Boolean).join(', '));
        if (role==='self') b.setAttribute('aria-current','true');
        b.onclick=()=>onChoose(person,role==='sibling' ? b : null);
        if (role==='self') return b;
        b.onpointerenter=e=>{if (e.pointerType!=='touch') onPoint(person);};
        b.onpointerleave=()=>onPoint(null);
        b.onfocus=()=>{if (b.matches(':focus-visible')) onPoint(person);};
        b.onblur=()=>onPoint(null);
        return b;
    }
    function group(role,title,relatives,{count,note,container=card,render=relative}={}) {
        if (!relatives.length && !note) return;
        const fold=role==='sibling' && relatives.length;
        const row=el(fold ? 'details' : 'div','','group '+role), name=el('h3',title);
        if (count) {
            const unsure=relatives.filter(k=>k.possible).length;
            name.append(el('small',[count-unsure && count-unsure+' known',unsure && unsure+' possible'].filter(Boolean).join(', ')));
        }
        if (fold) {
            const summary=el('summary');
            summary.append(name);
            row.append(summary);
        } else row.append(name);
        row.append(...relatives.map(render));
        if (note) row.append(el('p',note));
        container.append(row);
    }
    // Say where the record is silent. It doesn't make anyone a half sibling.
    const missing='The other parent isn’t recorded here.';
    group('grandparent','Grandparents',grandparents,{note:grandparents.length && 'The parent between isn’t shown.'});
    group('parent',parents.length===1 ? 'Parent' : 'Parents',parents,{note:host && !parents.length && !grandparents.length ? 'Parents and siblings aren’t on this tree.' :
        parents.length===1 ? missing : ''});
    // The selected person keeps a place in birth order but isn't in the count.
    const all=new Set(p.parents.flatMap(q=>q.children));
    const row=eldest([...all].map(q=>siblings.find(s=>s.person===q) || {person:q,role:'self',possible:false}));
    const partial=parents.length>1 ? siblings.filter(s=>s.shared.length===1 && !s.possible) : [];
    const shared=parents.map(({person})=>[person,partial.filter(s=>s.shared[0]===person).map(s=>s.person)]).filter(([,people])=>people.length);
    group('sibling','Siblings',siblings.length ? row : [],{count:siblings.length,note:siblings.length ?
        shared.map(([parent,people])=>'Only '+short(parent)+' is recorded as a parent shared with '+list(people)+'.').join(' ') :
        parents.length ? 'None on this tree.' : ''});
    // A marriage alone doesn't say who a child's other parent was.
    const byPartner=new Map(partners.map(k=>[k.person,[]])), other=[];
    for (const child of children) {
        const spouse=child.person.parents.find(q=>byPartner.has(q));
        (byPartner.get(spouse) || other).push(child);
    }
    function couple(partner) {
        const pair=el('div','','couple'), together=byPartner.get(partner.person);
        if (together.length) {
            pair.setAttribute('role','group');
            pair.setAttribute('aria-label','Family with '+partner.person.name);
        }
        pair.append(relative(partner));
        group('child','Children',together,{count:together.length,container:pair});
        return pair;
    }
    group('partner',partners.length>1 ? 'Spouses' : 'Spouse',partners,{render:couple});
    group('child',other.length<children.length ? 'Other children' : 'Children',other,
        {count:other.length,note:other.length && other.every(k=>k.person.parents.length===1) && missing});
    group('grandchild','Grandchildren',grandchildren,{count:grandchildren.length,note:grandchildren.length && 'The parent between isn’t shown.'});
    return card;
}
