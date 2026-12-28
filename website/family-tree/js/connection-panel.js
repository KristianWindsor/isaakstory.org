import {years} from './family.js';
import {connectionHash, describeConnection, evidence} from './connections.js';

const el=(tag,text,style)=>Object.assign(document.createElement(tag),{textContent:text || '',className:style || ''});
const button=(text,style,onclick)=>Object.assign(el('button',text,style),{type:'button',onclick});
const identity=p=>[years(p),p.id.toUpperCase()].filter(Boolean).join(' · ');

function share(group,notice) {
    const url=new URL('/family-tree/'+connectionHash(group.people),location.origin).href;
    return async ()=>{
        try {
            await navigator.clipboard.writeText(url);
            notice.textContent='Link copied';
        } catch {
            const field=el('input');
            field.readOnly=true;
            field.value=url;
            field.setAttribute('aria-label','Connection link');
            notice.replaceChildren('Copy this link',field);
            field.select();
        }
    };
}

// Keep the entire explanation in reading order even when a limb is hidden
// behind another, or when the reader has zoomed into a single line.
export function connectionPanel(group,{line,chart,inspect,profile,point,remove,add,clear}) {
    const panel=el('div',null,'connection');
    const {title,detail}=describeConnection(group);
    const answer=el('h2',title,'person');
    answer.tabIndex=-1;
    panel.append(answer,el('p',detail));
    if (chart) panel.append(el('p','This link requests a chart. The same lines are shown here in the tree.','note'));

    const picks=el('ol',null,'endpoints'), sections=el('div',null,'routes');
    const notice=el('div',null,'notice');
    notice.setAttribute('role','status');
    const actions=el('div',null,'connectionActions');
    actions.append(button('Copy link','copy',share(group,notice)),button('+ Add person','',add),
        button('Fit all','',()=>inspect(null)));
    panel.append(picks,actions,notice,sections);
    sections.append(el('h3','Follow each line'),
        el('p','Each line starts at the person chosen in the public tree. Later generations may be private. Select a name below for its sources.','boundary'));
    if (group.couple) sections.append(el('p',group.couple.a.name+' and '+group.couple.b.name+' · Spouses · '+evidence(group.couple),'note'));

    function entry(p,caption,style) {
        const b=button('','step '+style,()=>profile(p));
        b.dataset.person=p.id;
        b.append(el('span',p.name),el('small',identity(p)));
        if (caption) b.append(el('span',caption,'caption'));
        b.onpointerenter=e=>{if (e.pointerType!=='touch') point(p);};
        b.onpointerleave=b.onblur=()=>point(null);
        b.onfocus=()=>point(p);
        return b;
    }
    for (const [i,path] of group.lines.entries()) {
        const {person,steps,limit}=path, n=i+1;
        const item=el('li');
        const pick=button('','pick',()=>inspect(path===line ? null : path));
        pick.setAttribute('aria-pressed',String(path===line));
        const label=el('span',person.name);
        label.append(el('small',identity(person)));
        if (limit) {
            const source=steps.slice(0,steps.indexOf(limit)).some(s=>s.edge.status!=='record') ? 'Chart' : 'Records';
            const stop=limit.from!==person ? source+' to '+limit.from.name :
                limit.role==='Partner' ? 'Through marriage' : 'Parentage uncertain';
            label.append(el('small',stop,'stop'));
        }
        pick.append(el('b',n),label);
        pick.title=path===line ? 'Show all lines' : 'Inspect line '+n;
        pick.setAttribute('aria-label',[pick.title,person.name,identity(person),label.querySelector('.stop')?.textContent].filter(Boolean).join(' · '));
        const drop=button('×','drop',()=>remove(person));
        drop.setAttribute('aria-label','Remove '+person.name+' '+person.id);
        item.append(pick,drop);
        picks.append(item);

        const part=el('section',null,path===line ? 'inspected' : '');
        const head=el('h3','Line '+n);
        head.append(button(path===line ? 'All lines' : 'Inspect line','',()=>inspect(path===line ? null : path)));
        part.append(head,entry(person,'','start'));
        if (!steps.length) {
            part.append(el('p',!path.routes[0] ? 'No route found.' : group.ancestors.includes(person) ?
                'The other lines lead here.' : 'The routes meet here on the chart.','boundary'));
        }
        for (const {person:p,edge,role,from,possible} of steps) {
            const relation=role==='Partner' ? 'Spouse' : role;
            const caption=[(possible ? 'Possible '+relation.toLowerCase() : relation)+' of '+from.name,evidence(edge)];
            if (role==='Parent' && from.parents.length===1 && !possible) caption.push('Only parent shown');
            const shared=group.members.get(edge);
            if (shared.length>1) caption.push(shared.length>5 ? 'Shared by '+shared.length+' lines' : 'Shared by lines '+shared.join(', '));
            const style=(possible ? 'possible' : edge.kind)+(shared.length>1 ? ' shared' : '');
            const step=entry(p,caption.join(' · '),style);
            step.dataset.from=from.id;
            part.append(step);
        }
        sections.append(part);
    }
    panel.append(button('Clear group and explore','action',clear));
    return panel;
}
