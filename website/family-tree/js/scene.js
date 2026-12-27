import {clamp, layout, projection, initial, levelHeight, angleDelta, facing, nearness, reachAt, turn} from './layout.js';
import {approach, flight, hub, orbit, place, refocus, rein} from './camera.js';
import {halo} from './sky.js';
import {years, rootPath, short} from './family.js';
import {energy,routePoints} from './trail.js';
import {specimens} from './wood.js';
import {createModel, buildSurfaces} from './mesh.js';
import {sightlines} from './sight.js';
import {allowedView, branchDepth, connectionRoute, exposure, familyBranch, frame, illuminate, nearby, nearSide} from './branches.js';
import {paintModel} from './paint.js';
import {nameplates} from './labels.js';
import {closeFamily, gather, relation} from './kin.js';

// Lines, pins and guides for the evening sky and the dark one after nightfall.
const inks = {
    day: {main:'#ffc44d', near:'#fff6e0', path:'#a4ffe0', spouse:'#ecccff', edge:'#23170dd9', rim:'#2b1d10', leader:'#fff1d6',
        guide:'#fff3dc', halo:'#2a1f14b3', rule:'#fff3dc4d', active:'#a8ffe2', activeRule:'#a8ffe280', gold:halo('#ffcf62'), glow:halo('#fff3cf')},
    night: {main:'#ffce85', near:'#aee5ee', path:'#9fffe0', spouse:'#e1bdfa', edge:'#0a0e18aa', rim:'#081520', leader:'#aee5ee',
        guide:'#96bbd0', halo:'#060d16aa', rule:'#76c9ed3b', active:'#9fffe0', activeRule:'#8affda57', gold:halo('#ffc36b'), glow:halo('#60dafa')}
};
// The wind drops a few seconds after the visitor does, and the renderer rests.
const gust = 9000;

export function scene(tree, onSelect, onBranch, onTurn) {
    layout(tree);
    const element = document.querySelector('#scene');
    const canvas = document.querySelector('#pins');
    const ctx = canvas.getContext('2d');
    const wood = document.querySelector('#wood');
    const guides = document.querySelector('#guides');
    const pulseLayer = document.querySelector('#energy');
    const trail = energy(pulseLayer);
    const model = specimens(tree);
    const surfaces=buildSurfaces(model,tree.generations);
    const sight=sightlines(surfaces);
    const tones=new Uint8Array(4*(tree.branches.length+1));
    // The page preloads the sky by the same rule.
    const small=matchMedia('(max-width: 700px), (pointer: coarse)').matches;
    const renderer=createModel(wood,surfaces,tones,small,()=>request()) || paintModel(wood,model,tones,small,()=>request());
    const labels = element.querySelector('#labels');
    const key = document.querySelector('.legend');
    const controls = ['.brand','nav','.legend','.controls','#hint','#branchBar'].map(s=>document.querySelector(s));
    const camera = {...initial};
    const events = new AbortController();
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let width, height, ratio, unit, radial, crownWidth, cx, cy, mobile;
    let lastGeneration = tree.generations, neon = false, ink = inks.day;
    let breeze, calm = 0;
    let animation, frameId, scope, savedCamera, clock;
    // What the reader is looking at, and the motion still to play out. Wheel
    // steps, buttons and keys add to the motion. A drag moves the view itself.
    let subject, grip, pivot, gesture, momentum, speed = 0;
    const rest = {zoom:0, turn:0, x:0, y:0}, motion = {...rest};
    // The haze, clearing and center of the view follow a little behind.
    let look, shift = {x:0,y:0}, middle;
    // What the tree is showing: a person, a path or nothing in particular.
    let showing;
    let selected, hover, pressed, route, active = new Set(), focus = new Set();
    // The immediate family on show, how far the rest has faded behind it, and
    // the relative that the panel is pointing out.
    let kin, veil = 0, pointed, cramped;
    let labelBoxes = [], visible = [], rotating = true, detailed = false, pause, unblocked;
    let picking = false, picks = 0;

    function viewport() {
        const bounds = document.querySelector('#panel').getBoundingClientRect();
        const side=mobile && bounds.left>0 && bounds.width>0;
        const right = !bounds.width || mobile && !side ? width : bounds.left;
        const headerBottom = controls[0].getBoundingClientRect().bottom;
        const top = bounds.width ? Math.max(height<510 ? 55 : 94,headerBottom+9)
            : height<510 ? 55 : mobile ? 94 : 83;
        const bottom = side ? height-10 : mobile && bounds.height ? bounds.top : height - (height<520 ? 68 : mobile ? 152 : 110);
        return {right,bottom,top,cx:right/2,cy:(top+bottom)/2,unit,radial,mobile,...allowedView(tree,lastGeneration,scope),
            solid:(kin || route?.limbs) && (b=>!b || (kin || route).limbs.has(b))};
    }

    // Where names may not go.
    function furnish(view) {
        cramped=mobile || height<510 || view.right<620;
        view.blocks=controls.map(c=>c.getBoundingClientRect());
        view.floor=mobile && !document.querySelector('#panel').hidden ? view.bottom-2 : height-10;
        return view;
    }

    // Frame the family in focus again whenever the space for it changes.
    function settle(view) {
        const space=[view.right,view.top,view.bottom,width,height,lastGeneration].join();
        if (scope.space===space) return;
        const people=[...scope.members].filter(p=>p.generation<=lastGeneration);
        scope.space=space;
        scope.home=frame(tree,view,sight,people,[scope.root,...scope.root.limbs],
            [scope.root.pos,...people.map(p=>p.pos)],camera.yaw);
    }

    // Where backing out leads: the family in focus or the whole tree.
    function home() {
        if (scope?.home) return scope.home;
        if (lastGeneration===tree.generations) return initial;
        // Reframe a short tree without rearranging any branches.
        const top=Math.max(...tree.people.filter(p=>p.generation<=lastGeneration).map(p=>p.pos.y));
        return {...initial,y:top/2,zoom:Math.min(2.45,930/(top+230))};
    }

    // The view as drawn. When a panel changes the usable space, the tree
    // glides to its new center instead of jumping there.
    function staged() {
        const view=viewport();
        if (middle && (middle.cx!==view.cx || middle.cy!==view.cy)) {
            grip=null;
            motion.zoom=0;
            if (!reduceMotion.matches) {
                shift.x+=middle.cx-view.cx;
                shift.y+=middle.cy-view.cy;
            }
        }
        middle={cx:view.cx,cy:view.cy};
        if (scope) settle(view);
        // Pointer positions are read against the center on screen right now.
        view.cx=cx=view.cx+shift.x;
        view.cy=cy=view.cy+shift.y;
        const {reach}=projection(camera,view), near=nearness(reach,reachAt(home().zoom));
        if (!look || reduceMotion.matches) look={reach,near};
        if (reduceMotion.matches) veil=kin || route?.limbs ? 1 : 0;
        // Never lag so far behind a quick move that the subject itself fades.
        look.reach=clamp(look.reach,reach*0.7,reach*1.25);
        return {...view,look};
    }
    function follow(dt) {
        if (!look) return;
        const {reach}=projection(camera,{cx,cy,unit,radial}), near=nearness(reach,reachAt(home().zoom));
        const u=1-Math.exp(-dt/110);
        look.reach*=(reach/look.reach)**u;
        look.near+=(near-look.near)*u;
        const goal=kin || route?.limbs ? 1 : 0;
        veil=Math.abs(goal-veil)<0.01 ? goal : veil+(goal-veil)*(1-Math.exp(-dt/160));
        if (veil!==goal) request();
        shift.x*=1-u;
        shift.y*=1-u;
        if (Math.hypot(shift.x,shift.y)<0.3) shift={x:0,y:0};
        if (Math.abs(look.near-near)+Math.abs(Math.log(look.reach/reach))<0.002) look={reach,near};
        else request();
        if (shift.x || shift.y) request();
    }

    // Connections need only a few limbs. Use the extra width on a short
    // phone screen to separate pins at the same height.
    const connectionWidth=()=>mobile ? clamp(990/height,1.16,1.65) : 1.16;
    function resize() {
        width = element.clientWidth;
        height = element.clientHeight;
        mobile = matchMedia('(max-width: 700px)').matches;
        ratio = Math.min(2,globalThis.devicePixelRatio || 1);
        for (const layer of [canvas,guides,pulseLayer]) {
            layer.width=Math.ceil(width*ratio);
            layer.height=Math.ceil(height*ratio);
        }
        const base = height-(height<520 ? 125 : mobile ? 246 : 193);
        // Narrow the whole crown in both horizontal axes on a tall screen.
        // Its cross section stays round through a complete orbit.
        crownWidth = clamp((width-24)/base*0.75,0.57,1.16);
        unit = Math.max(0.14,Math.min(base/1210,(width-14)/(1790*crownWidth)));
        radial = route?.limbs ? connectionWidth() : crownWidth;
        renderer.resize(width,height,ratio);
        middle=null;
        shift={x:0,y:0};
        grip=gesture=null;
        motion.zoom=0;
        if (route) fitRoute(false);
        else if (kin) fitFamily(false);
        else if (scope) frameBranch(false);
        request();
    }

    // Draw only the annotations on top of the wood. The geometry, orbital
    // camera and projected positions remain identical with or without labels.
    function annotate(branch,lens,view,litPoints) {
        const {edges,partner,main,uncertain,gap} = branch;
        const part=route?.limbs?.get(branch);
        if (route?.limbs && !part) return;
        const hot = route && edges.some(e=>route.edges.has(e));
        const role = kin?.limbs.get(branch), joins = role && role!=='base';
        const lit = joins || !kin && edges.some(e=>e.a===selected || e.b===selected || e.a===hover || e.b===hover);
        if (!hot && !lit && !main && !uncertain && !gap && !partner) return;
        if (partner && !lit && !hot && lens.power<1.35) return;
        if (!hot && !scope && !lens.near && Math.cos(lens.outlook-tree.sectors[branch.sector].yaw)<0) return;
        ctx.globalAlpha = part?.muted ? 0.35 : hot || lit ? 1 : role==='base' ? 0.55 : route || kin ? 0.15 : main ? 0.87 : 0.65;
        ctx.beginPath();
        let connected=false;
        for (const pos of part?.points || branch.points) {
            const endpoint=pos===branch.parent.pos ? branch.parent :
                pos===branch.child?.pos ? branch.child : null;
            const front=part || scope || role || pos===tree.root.pos || nearSide(lens,pos);
            // Keep a comparison or marriage visible through the wood.
            const open=part || role && partner;
            if (!front || lens.range(pos)<=lens.clear.wood[1] || !open && !sight.visible(lens,pos,view,endpoint,branch)) {
                connected=false;
                continue;
            }
            if (hot) litPoints.add(pos);
            const p=lens.project(pos);
            if (connected) ctx.lineTo(p.x,p.y);
            else ctx.moveTo(p.x,p.y);
            connected=true;
        }
        if (gap) ctx.setLineDash([1,6]);
        else if (uncertain) ctx.setLineDash([4,5]);
        const thick=part && (part.shared || partner);
        ctx.strokeStyle = ink.edge;
        ctx.lineWidth = thick ? 8 : hot || role==='self' ? 5 : joins ? 4 : 2.6;
        ctx.stroke();
        ctx.lineWidth = thick ? 5 : hot || role==='self' ? 2.5 : joins ? 2 : lit ? 1.7 : main ? 1.3 : 0.9;
        ctx.strokeStyle = part && partner ? ink.spouse : hot ? ink.path : joins ? relation[partner ? 'partner' : role][1] : partner ? ink.spouse : main ? ink.main : ink.near;
        ctx.stroke();
        if (part && partner) {
            ctx.lineWidth=1.5;
            ctx.strokeStyle=ink.rim;
            ctx.stroke();
        }
        ctx.setLineDash([]);
    }

    function dot(p,marked,power) {
        const {x,y} = p.screen;
        const size = camera.zoom*p.screen.perspective/power;
        const hot = active.has(p);
        const lit = p===hover || p===selected || hot;
        const role = kin?.role(p), sector = tree.sectors[p.branch];
        const fill = hot ? ink.path : role ? relation[role][1] : p.direct ? ink.main : p.partner ? ink.spouse : neon ? sector.color : sector.earth;
        const near = focus.has(p);
        const visible = marked || lit || near;
        const r = role ? 4 : visible ? 3.1 : clamp(1.7*size*Math.sqrt(power),1.1,3);
        ctx.globalAlpha = lit || near ? 1 : route || selected ? 0.19 : visible ? 1 :
            clamp((power-0.18)*0.56*size,0.26,0.87);
        ctx.globalAlpha*=p.screen.pin*(p.screen.behind ? 0.5 : 1);
        if (visible && (!role || p===selected)) ctx.drawImage(p.direct ? ink.gold : ink.glow,x-13,y-13,26,26);
        // An uncertain relative gets a hollow pin.
        const hollow = kin?.possible(p);
        ctx.fillStyle = hollow ? ink.rim : fill;
        ctx.strokeStyle = hollow ? fill : ink.rim;
        ctx.lineWidth = hollow ? 1.6 : 1.15;
        ctx.beginPath();
        ctx.arc(x,y,r,0,turn);
        ctx.fill();
        ctx.stroke();
        if (p.screen.behind) {
            ctx.strokeStyle = fill;
            ctx.setLineDash([2,2.5]);
            ctx.beginPath();
            ctx.arc(x,y,r+2.5,0,turn);
            ctx.stroke();
            ctx.setLineDash([]);
        }
        if (lit) {
            ctx.strokeStyle = neon ? fill : ink.rim;
            ctx.beginPath();
            ctx.arc(x,y,7.5,0,turn);
            ctx.stroke();
        }
        // Keep the link to the numbered list even when a name won't fit.
        const number=route?.numbers?.get(p);
        if (number && !marked) {
            ctx.globalAlpha=1;
            ctx.fillStyle='#135043';
            ctx.strokeStyle=ink.path;
            ctx.beginPath();
            ctx.arc(x,y,number<100 ? 9 : 12,0,turn);
            ctx.fill();
            ctx.stroke();
            ctx.font='bold 11px system-ui,sans-serif';
            ctx.fillStyle='white';
            ctx.fillText(number,x-ctx.measureText(number).width/2,y+4);
        }
    }

    // Ring the relative that the panel is pointing out. Someone out of sight
    // gets a dashed ring where they stand or at the nearest edge. Without room
    // for a name in place, one appears on top for as long as it lasts.
    const callout=element.appendChild(document.createElement('div'));
    callout.className='callout';
    callout.setAttribute('aria-hidden','true');
    function beacon(view) {
        callout.hidden=!pointed || names.up(pointed);
        if (!pointed) return;
        const {x,y,range}=pointed.screen;
        const px=clamp(range>1 ? x : view.cx,18,view.right-18), py=clamp(range>1 ? y : view.bottom,view.top+18,view.bottom-14);
        ctx.globalAlpha=1;
        ctx.beginPath();
        ctx.arc(px,py,12,0,turn);
        // White alone would be lost against a bright cloud.
        ctx.lineWidth=5;
        ctx.strokeStyle=ink.edge;
        ctx.stroke();
        ctx.lineWidth=2;
        ctx.strokeStyle='#fff';
        if (pointed.screen.behind!==false) ctx.setLineDash([3,4]);
        ctx.stroke();
        ctx.setLineDash([]);
        const {name,subtitle}=text(pointed);
        callout.textContent=[name,subtitle].filter(Boolean).join(' · ');
        callout.style.transform='translate('+(px<view.right/2 ? px+18+'px' : 'calc('+(px-18)+'px - 100%)')+','+(py-15)+'px)';
    }

    // Siblings are what the close view is for. Parents and siblings are named
    // before partners and children when there isn't room for everyone.
    const importance = {self:130,sibling:112,parent:118,partner:115,child:92,grandparent:92,grandchild:80};
    const prominence = {self:3,sibling:2,parent:2,partner:2,child:1,grandparent:1,grandchild:1};
    const standing = p => kin ? prominence[kin.role(p)] || 0 : p===selected || active.has(p) ? 2 : focus.has(p) ? 1 : 0;
    const landmark = p => !kin && (p.direct || (p.generation===2 && !p.partner));
    const names = nameplates({standing,landmark,admits,text,clear:p=>unblocked(p)});

    // Smaller families are named as the view moves in. A name already up
    // stays a little past the zoom where it would first appear.
    function admits(p,up) {
        if (p.screen.label<0.08) return false;
        if (standing(p)) return true;
        const detail=camera.zoom*p.screen.perspective*(up ? 1.18 : 1);
        if (route || kin) return false;
        if (scope) return true;
        const early=p===tree.root || tree.sectors[p.branch].person.mass<=4;
        const threshold = early || (p.generation<=2 && !p.partner) || p.direct || p.mass>=9 || p.generation===tree.generations ? 0.44 :
            p.generation===lastGeneration && lastGeneration<tree.generations ? 0.65 :
            p.partner ? 1.52 : p.mass>1 ? 1.26 : 2.15;
        return detail>=threshold;
    }

    // Tell namesakes apart by their dates, or by family when there are none.
    function origin(p) {
        const [parent]=p.parents, [grandparent]=p.grandparents, [spouse]=p.partners;
        return parent ? (p.link==='possible' ? 'Possible child of ' : 'Child of ')+short(parent) :
            grandparent ? 'Grandchild of '+short(grandparent) : spouse ? 'Spouse of '+short(spouse) : '';
    }
    // The relation to the selected person. A question mark flags a doubtful one,
    // as it does for a date.
    function tie(p) {
        const [word]=relation[kin?.role(p)] || [''];
        return word && word+(kin.possible(p) ? '?' : '');
    }
    function described(p) {
        const [word]=relation[kin?.role(p)] || [''];
        const number=route?.numbers?.get(p);
        return [number && 'Line '+number,p.name,years(p) || origin(p),p.id.toUpperCase(),
            word && (kin.possible(p) ? 'Possible '+word.toLowerCase() : word)+' of '+selected.name,
            'Generation '+p.generation].filter(Boolean).join(' · ');
    }
    function text(p,dated) {
        const kind=tie(p);
        if (kind) {
            // The names alone, to keep the picture calm. Their color gives the
            // relation, as in the panel. Pointing at one spells it out.
            const full=p===hover || p===pointed || (p.label && p.label===document.activeElement && p.label.matches(':focus-visible'));
            const size=mobile || height<510 ? 14 : 15;
            const name=short(p)+(kin.possible(p) && !full ? '?' : '');
            const subtitle=(full ? [kind,years(p)] : [dated && years(p)]).filter(Boolean).join(' · ');
            ctx.font='11px system-ui, sans-serif';
            const line=ctx.measureText(subtitle).width*1.03;
            ctx.font=size+'px Georgia, serif';
            return {name,subtitle,size,w:Math.ceil(Math.max(ctx.measureText(name).width,line))+(cramped ? 8 : 12),h:size+(subtitle ? 21 : 8),roomy:true,bare:true};
        }
        const near=standing(p)>0;
        const compact = (!detailed || lastGeneration===2) && !near && admits(p,true);
        const size = mobile || height<510 ? 14 : 15;
        const number=route?.numbers?.get(p);
        const name = (number ? number+' · ' : '')+((compact || route?.numbers && cramped) && p.generation>1 ? short(p) : p.name);
        const subtitle = dated ? years(p) || origin(p) : compact || height<460 || (route && mobile) || (kin && cramped) ? '' : years(p);
        ctx.font = size+'px Georgia, serif';
        const w = Math.ceil(Math.max(ctx.measureText(name).width,subtitle.length*6.35))+14;
        const h = size+(subtitle ? 24 : 10);
        const roomy = near || !compact || (scope && scope.members.size<=9) || p.mass>8 || p.generation===2;
        return {name,subtitle,size,w,h,roomy,through:p.direct || active.has(p),crown:lastGeneration===2 && p.generation===2 && !p.partner};
    }

    function plate({p,l,t,w,h,spot,text,alpha,up}) {
        let button=p.label;
        if (!button) {
            p.label=button=document.createElement('button');
            button.type='button';
            button.dataset.person=p.id;
            button.append(document.createTextNode(''),document.createElement('small'));
        }
        const [name,line]=button.childNodes;
        if (name.nodeValue!==text.name) name.nodeValue=text.name;
        if (line.textContent!==text.subtitle) line.textContent=text.subtitle;
        line.hidden=!text.subtitle;
        const label=described(p);
        if (button.getAttribute('aria-label')!==label) button.setAttribute('aria-label',label);
        button.className='label '+spot.split(' ')[0]+(p.direct ? ' line' : '')+(p===selected || active.has(p) ? ' bright' : '')+
            (route?.numbers?.has(p) ? ' endpoint' : '')+
            (active.has(p) ? ' traced' : '')+(kin?.role(p) ? ' '+kin.role(p) : '')+(text.bare ? ' bare' : '');
        button.style.cssText='transform:translate('+Math.round(l)+'px,'+Math.round(t)+'px);font-size:'+text.size+'px;width:'+w+'px;height:'+h+'px';
        button.style.opacity=p.screen.label*alpha;
        // A name on its way out no longer takes a tap or keyboard focus.
        button.inert=!up;
        if (!button.parentNode) {
            // Tab through the names from the root up, whatever order they arrive in.
            const order=tree.people.indexOf(p);
            const next=Array.from(labels.children).find(b=>{
                const q=tree.byId.get(b.dataset.person);
                return q.generation>p.generation || (q.generation===p.generation && tree.people.indexOf(q)>order);
            });
            labels.insertBefore(button,next || null);
        }
        return button;
    }

    function tiers(lens,view) {
        const g=guides.getContext('2d');
        g.setTransform(ratio,0,0,ratio,0,0);
        g.clearRect(0,0,width,height);

        const inset=mobile ? 7 : 22;
        const edge=mobile ? 39 : 84;
        g.font=(mobile ? '10px' : '11px')+' system-ui,sans-serif';
        g.textBaseline='middle';
        for (let i=1;i<=lastGeneration;i++) {
            const members=visible.filter(p=>p.generation===i && p.screen.label>0.1);
            const important=members.filter(p=>active.has(p));
            const anchors=important.length ? important : members;
            if (scope && !anchors.length) continue;
            // Among the branches one level spans many heights on screen. Mark
            // where it crosses the subject.
            const level=lens.project({x:camera.x,y:levelHeight(i),z:camera.z}).y;
            const y=anchors.length ? level*lens.near+(1-lens.near)*anchors.reduce((sum,p)=>sum+p.screen.y,0)/anchors.length : level;
            if (y<view.top || y>view.bottom) continue;
            const right=view.blocks.some(b=>b.width && b.left<edge && y>=b.top-5 && y<=b.bottom+5);
            if (right && view.blocks.some(b=>b.width && b.right>view.right-edge && y>=b.top-9 && y<=b.bottom+9)) continue;
            const x=right ? view.right-edge : 0;
            const bright=important.length>0;
            g.globalAlpha=1;
            g.fillStyle=bright ? ink.active : ink.guide;
            // Keep the number clear of any leaves behind it.
            g.strokeStyle=ink.halo;
            g.lineWidth=4;
            g.lineJoin='round';
            const title=(mobile ? 'G' : 'GEN  ')+i;
            g.strokeText(title,x+(right ? 0 : inset),y);
            g.fillText(title,x+(right ? 0 : inset),y);
            g.lineWidth=1;
            g.beginPath();
            g.setLineDash([2,6]);
            g.strokeStyle=bright ? ink.activeRule : ink.rule;
            // The rule stops at the crown and picks up again beyond it.
            const row=tree.people.filter(p=>p.generation===i && (!scope || scope.members.has(p))).map(p=>p.screen.x);
            const left=right ? inset : edge, end=view.right-(right ? edge+8 : inset);
            g.moveTo(left,y);
            g.lineTo(clamp(Math.min(...row)-34,left,end),y);
            g.moveTo(clamp(Math.max(...row)+34,left,end),y);
            g.lineTo(end,y);
            g.stroke();
            g.setLineDash([]);
            view.blocks.push({left:x,top:y-10,right:x+edge,bottom:y+10,width:edge});
        }
    }

    function draw(now) {
        const view=staged();
        const lens=projection(camera,view);
        const sector=tree.sectors[facing(tree,lens.outlook)];
        onTurn(sector,scope);
        furnish(view);
        // Names under the generation picker make way until it closes. Count the
        // closings so that opening it doesn't invite others into their places.
        const open=document.querySelector('#generations').open;
        if (picking && !open) picks++;
        picking=open;
        if (open) view.blocks.push(document.querySelector('.generationPicker').getBoundingClientRect());
        illuminate(tree,lens,view,scope,route,focus,neon,tones,kin,veil);
        renderer.draw(lens,width,height,lastGeneration,neon,veil);
        ctx.setTransform(ratio,0,0,ratio,0,0);
        ctx.clearRect(0,0,width,height);
        visible=[];
        const local=scope && !route && branchDepth(scope,lens);
        for (const p of tree.people) {
            const faded=p.screen?.label || 0;
            const s=p.screen=lens.project(p.pos);
            s.pin=0;
            s.label=faded;
            if (p.generation>lastGeneration || (scope && !scope.members.has(p))) continue;
            if (s.range<=1 || s.x<0 || s.x>view.right || s.y<0 || s.y>height) continue;
            // The immediate family and compared lines are named from any side.
            const role=kin?.role(p);
            const compared=route?.limbs && active.has(p);
            if (route?.limbs && !compared) continue;
            const zone=role || compared ? nearby(lens,p.pos) : local ? local(p) : exposure(tree,p,lens);
            s.label=zone.label;
            if (route?.detail && !route.detail.has(p)) s.label*=0.45;
            // No exceptions for a search result, hovered label, or direct
            // ancestor. Only these visible points can participate in picking.
            // A named pin yields once its whole marker is covered, so a leaf
            // brushing past the center doesn't make the name blink.
            const open=zone.pin && (sight.visible(lens,p.pos,view,p) || (names.up(p) && sight.around(lens,p,view)));
            // Show a pin behind its own wood with a dashed ring.
            s.behind=!open;
            if (!zone.pin || !(open || role || compared)) continue;
            s.pin=zone.pin;
            visible.push(p);
            const household = selected && (selected.children.includes(p) || selected.partners.includes(p));
            s.rank = compared ? 100+(route.numbers.has(p) ? 25 : 0)+(route.detail?.has(p) ? 40 : 0) :
                role ? importance[role]+s.depth/160 : p===selected ? 120 : active.has(p) ? (p===tree.root ? 110 : 100) : household ? 90 : focus.has(p) ? 80 :
                (p===tree.root ? 21 : p.generation===2 && !p.partner ? 11 : p.direct ? 9 : 0)
                + Math.log(p.mass+1)*2 + zone.label*5 + s.depth/160 - Math.hypot(s.x-cx,s.y-cy)/200;
        }
        tiers(lens,view);
        if (!visible.includes(hover)) hover=null;
        if (!visible.includes(pressed)) pressed=null;
        ctx.lineCap='round';
        const litPoints=new Set();
        for (const b of tree.branches) {
            if (b.level<=lastGeneration && view.allowed(b)) annotate(b,lens,view,litPoints);
        }
        for (const b of route?.extra || []) annotate(b,lens,view,litPoints);
        if (route?.trail) trail.project(route.trail,lens,ratio,litPoints);
        visible.sort((a,b)=>b.screen.rank-a.screen.rank);
        detailed=lens.power>=(detailed ? 1.38 : 1.5);
        unblocked=p=>sight.around(lens,p,view)>=3;
        // Never move a name out from under the pointer, a finger or the keyboard.
        const focused=labels.contains(document.activeElement) && tree.byId.get(document.activeElement.dataset.person);
        const {list,busy,wait}=names.arrange(visible,view,{now,still:reduceMotion.matches,
            limit:(mobile ? 9 : 15)*Math.min(1.7,scope ? Math.max(1,lens.power/1.65) : lens.power),
            held:new Set([pressed,hover,focused,pointed].filter(Boolean)),
            stage:[selected,kin,route,scope,lastGeneration,detailed,picks,view.right,view.top,view.bottom,width,height]});
        labelBoxes=list.filter(box=>box.up);
        if (focused && !names.up(focused)) element.focus({preventScroll:true});
        const used=new Set(list.map(plate));
        for (const old of Array.from(labels.children)) if (!used.has(old)) old.remove();
        ctx.lineWidth=1;
        for (const {p,l,t,w,h,alpha} of list) {
            ctx.globalAlpha=0.65*p.screen.label*alpha;
            ctx.strokeStyle=neon ? p.direct ? ink.main : ink.near : ink.leader;
            ctx.beginPath();
            ctx.moveTo(p.screen.x,p.screen.y);
            ctx.lineTo(clamp(p.screen.x,l,l+w),clamp(p.screen.y,t,t+h));
            ctx.stroke();
        }
        for (let i=visible.length-1;i>=0;i--) dot(visible[i],names.up(visible[i]),lens.power);
        beacon(view);
        clearTimeout(pause);
        if (busy) request();
        else if (wait!==null) pause=setTimeout(request,wait+5);
    }

    function request() {
        calm=performance.now()+gust;
        if (!frameId) frameId=requestAnimationFrame(tick);
    }
    // Between other frames, redraw only the scenery at about 30 fps.
    // Ease the weather clock to a stop with the grass.
    let seconds=0, strength=0, before=0;
    function blow(now) {
        breeze=null;
        if (reduceMotion.matches || !renderer.blow) return;
        const dt=clamp(now-before,0,60)/1000;
        const target=now<calm ? 1 : 0;
        if (now-before<30 && !frameId) {
            breeze=requestAnimationFrame(blow);
            return;
        }
        before=now;
        strength+=(target-strength)*Math.min(1,dt*(target ? 1.6 : 0.9));
        seconds+=dt*strength;
        if (!renderer.blow(seconds,strength)) return;
        if (strength<0.012 && !target) {
            renderer.blow(seconds,strength=0);
            renderer.refresh(now);
            return;
        }
        if (!frameId) renderer.refresh(now);
        breeze=requestAnimationFrame(blow);
    }
    function tick(now) {
        frameId=null;
        const dt=clamp(now-(clock ?? now-16),1,60);
        clock=now;
        if (animation) {
            const t=clamp((now-animation.start)/animation.duration,0,1);
            const {arrive}=animation;
            Object.assign(camera,animation.path(t));
            if (t<1) request();
            else {
                names.refresh();
                animation=null;
                arrive?.();
            }
        } else {
            advance(reduceMotion.matches ? 1 : 1-Math.exp(-dt/70));
            if (momentum) {
                Object.assign(camera,orbit(camera,pivot,momentum.speed*dt));
                momentum.speed*=Math.exp(-dt/185);
                if (Math.abs(momentum.speed)>0.00006 && !reduceMotion.matches) request();
                else momentum=null;
            }
        }
        follow(dt);
        draw(now);
        if (!breeze) breeze=requestAnimationFrame(blow);
        if (!frameId) clock=undefined;
    }
    // Play out a share of the motion that wheel steps, buttons and keys asked for.
    function advance(part) {
        const step={};
        for (const key in motion) {
            const small=key==='zoom' ? 0.002 : key==='turn' ? 0.0008 : 0.3;
            step[key]=Math.abs(motion[key])<small ? motion[key] : motion[key]*part;
            motion[key]-=step[key];
            if (motion[key]) request();
        }
        const view={cx,cy,unit,radial};
        if (step.zoom) {
            const k=Math.exp(step.zoom);
            // A button has no pointer to hold on to. Bring its subject inward.
            if (grip.inward && k>1) {
                grip.x=cx+(grip.x-cx)*k**-0.8;
                grip.y=cy+(grip.y-cy)*k**-0.8;
            }
            Object.assign(camera,approach(camera,view,grip,k,home()));
            // Drifting home moves the view off its anchor. Go on from there.
            if (k<1) grip.point=projection(camera,view).at(grip.x,grip.y);
        }
        if (step.turn) Object.assign(camera,orbit(camera,pivot,step.turn));
        if (step.x || step.y) {
            const lens=projection(camera,view);
            slide(lens.at(cx,cy),cx+step.x,cy+step.y);
        }
    }
    function slide(point,x,y) {
        const view={cx,cy,unit,radial};
        Object.assign(camera,rein(place(refocus(camera,view,point),view,point,x,y),camera));
    }
    function stop() {
        animation=momentum=hover=grip=pivot=gesture=null;
        speed=0;
        Object.assign(motion,rest);
    }
    function fly(to,animate=true,arrive) {
        stop();
        subject=null;
        if (!animate || reduceMotion.matches) {
            Object.assign(camera,to);
            names.refresh();
            arrive?.();
        } else {
            const delta=angleDelta(to.yaw,camera.yaw);
            camera.yaw=to.yaw-delta;
            const view=viewport();
            const span=Math.hypot((to.x-camera.x)*radial,to.y-camera.y,(to.z-camera.z)*radial);
            animation={start:performance.now(),duration:540+Math.abs(delta)*140+Math.min(360,span*0.6),
                path:flight({...camera},{...initial,...to},view),to,arrive};
        }
        request();
    }

    function clearSelection() {
        trail.clear();
        showing=selected=route=kin=pointed=null;
        radial=crownWidth;
        key.dataset.view='tree';
        if (animation) animation.arrive=null;
        active.clear();
        focus.clear();
    }

    function fitRoute(animate=true) {
        const people=[...(route.detail || active)];
        const points=route.limbs ? [...route.limbs].flatMap(([b,part])=>part.muted ? [] : part.points || b.points) :
            tree.branches.filter(b=>b.edges.some(e=>route.edges.has(e))).flatMap(b=>b.points);
        const targets=selected ? [selected,...focus,...people] : people;
        const household=selected ? selected.edges.map(e=>e.person).filter(p=>!scope || scope.members.has(p)) : [];
        const target=frame(tree,viewport(),sight,people,[...new Set(targets)],points,camera.yaw,household,!selected);
        fly(target,animate,()=>{
            if (route?.trail) trail.play();
        });
        subject=selected?.pos;
    }

    // Pick out what to show, without moving the camera.
    function light(what) {
        clearSelection();
        showing=what;
        if (!what) return;
        let people=what.group?.nodes;
        if (what.person) {
            const p=selected=what.person, family=closeFamily(tree,p);
            focus=new Set(family.people);
            focus.delete(p);
            people=family.people;
            if (what.line) {
                const steps=rootPath(tree,p);
                people=[p,...steps.map(step=>step.person)];
                active=new Set([tree.root,...people]);
                route={edges:new Set(steps.map(s=>s.edge)),trail:routePoints(tree,steps)};
            } else {
                kin=family;
                key.dataset.view='family';
            }
        } else {
            active=new Set(people);
            route=connectionRoute(tree,what.group,what.line);
            radial=connectionWidth();
            key.dataset.view='connection';
        }
        // Leave a branch in focus when the people to show reach beyond it.
        if (scope && people.some(q=>!scope.members.has(q))) setScope(null);
    }
    // Show one person among their immediate family, or on the line that leads
    // to them from the root.
    function focusOn(person,line=false) {
        light(person && {person,line});
        if (!person) request();
        else if (line) fitRoute();
        else fitFamily();
    }
    function fitFamily(animate=true) {
        hover=null;
        const view=furnish(viewport());
        const placed=(lens,people)=>{
            for (const p of people) {
                p.screen={...lens.project(p.pos),pin:1,label:1};
                p.screen.rank=importance[kin.role(p)]+p.screen.depth/160;
            }
            const trial=nameplates({standing,landmark,admits:()=>true,text,clear:()=>true});
            trial.arrange(people,view,{now:0,still:true,limit:99,held:new Set(),stage:[]});
            return new Set(people.filter(trial.up));
        };
        fly(gather(tree,view,sight,kin,camera.yaw,{size:p=>text(p),placed}),animate);
        subject=selected.pos;
    }
    // Everything needed to come back to the present view later.
    function snapshot() {
        return {camera:{...initial,...(animation ? animation.to : camera)},scope,showing};
    }
    function restore(was) {
        clearSelection();
        setScope(was.scope);
        light(was.showing);
        if (scope) settle(viewport());
        fly(was.camera,true,()=>{
            if (route?.trail) trail.play();
        });
        subject=selected?.pos;
    }
    // Pick out a relative from the panel, even one behind a limb or off screen.
    function point(p) {
        if (p===pointed) return;
        pointed=p;
        request();
    }
    function trace(group,line,animate=true) {
        light({group,line});
        if (!animate) veil=1;
        fitRoute(animate);
    }

    function setScope(next) {
        if (next && !scope) savedCamera={...home(),yaw:camera.yaw};
        scope=next;
        onTurn(currentSector(),scope);
    }
    function currentSector() {
        return tree.sectors[facing(tree,projection(camera,{cx,cy,unit,radial,look}).outlook)];
    }
    function frameBranch(animate=true) {
        scope.space=null;
        settle(viewport());
        fly(scope.home,animate);
    }
    function isolate(p) {
        const family=familyBranch(tree,p);
        if (!family) return;
        clearSelection();
        setScope(family);
        frameBranch();
    }
    function whole() {
        clearSelection();
        setScope(null);
        fly(savedCamera || home());
    }
    function adjacent(direction) {
        clearSelection();
        const i=animation ? facing(tree,animation.to.yaw) : tree.sectors.indexOf(currentSector());
        const sector=tree.sectors[(i+direction+tree.sectors.length)%tree.sectors.length];
        fly({...home(),yaw:sector.yaw});
    }

    function pick(x,y) {
        const box=labelBoxes.find(b=>x>=b.l && x<=b.l+b.w && y>=b.t && y<=b.t+b.h);
        if (box) return box.p;
        let limit=mobile ? 19 : 13, best=null;
        for (const p of visible) {
            if (p.screen.pin<0.1) continue;
            const distance=Math.hypot(x-p.screen.x,y-p.screen.y);
            if (distance<limit) {
                limit=distance;
                best=p;
            }
        }
        return best;
    }
    function pickBranch(x,y) {
        const view=staged();
        const lens=projection(camera,view);
        const b=sight.touch(lens,x,y,view)?.part.owner;
        if (!b) return null;
        const p=b.child || b.parent;
        if (scope && !scope.members.has(p)) return null;
        const zone=scope ? branchDepth(scope,lens)(p) : exposure(tree,p,lens);
        return zone.pin>0.1 ? p : null;
    }

    // What the reader means by pointing here: a person, the limb under the
    // pointer, or failing both the depth of the people around that spot.
    function aim(x,y) {
        const view=staged(), lens=projection(camera,view);
        const seen=visible.filter(p=>p.screen.pin>0.1).map(p=>({p,s:lens.project(p.pos)}))
            .map(({p,s})=>({p,range:s.range,gap:Math.hypot(s.x-x,s.y-y)}));
        const box=labelBoxes.find(b=>x>=b.l && x<=b.l+b.w && y>=b.t && y<=b.t+b.h);
        // Stay with the present subject unless someone else is clearly meant.
        for (const q of seen) if (q.p.pos===subject) q.gap-=40;
        const close=box ? seen.find(q=>q.p===box.p) :
            seen.reduce((a,b)=>b.gap<(a?.gap ?? 30) ? b : a,null);
        if (close) return {subject:close.p.pos,point:lens.at(x,y,close.range)};
        // Look through wood that has faded behind an immediate family.
        const hit=sight.touch(lens,x,y,{...view,allowed:view.solid || view.allowed});
        if (hit) {
            // A leaf stands for the person it grows from.
            const point=hit.part.leaf && hit.part.owner.child?.pos || hit.point;
            return {subject:point,point:lens.at(x,y,Math.max(lens.range(point),lens.reach*0.1))};
        }
        let sum=0, total=0;
        for (const {range,gap} of seen) {
            const weight=Math.exp(-((gap/120)**2));
            sum+=range*weight;
            total+=weight;
        }
        const point=lens.at(x,y,total>1e-3 ? sum/total : lens.reach);
        return {subject:point,point};
    }
    function shown(point) {
        const view=staged(), lens=projection(camera,view), s=lens.project(point);
        return s.range>lens.clear.wood[1] && s.x>view.right*0.06 && s.x<view.right*0.94 && s.y>view.top && s.y<view.bottom;
    }
    // With no one pointed at, attend to the present subject or whoever is near
    // the center. A keyboard follows the name it has focused. Pressing on a
    // name to start a drag focuses it too, but doesn't choose that person.
    function central(keyboard) {
        const focused=keyboard && labels.querySelector('.label:focus-visible');
        if (focused) return tree.byId.get(focused.dataset.person).pos;
        if (subject && shown(subject)) return subject;
        const view=staged(), lens=projection(camera,view);
        const cost=p=>{
            const s=lens.project(p.pos);
            return Math.hypot(s.x-cx,s.y-cy)/Math.min(view.right,view.bottom-view.top)+Math.abs(s.depth)/lens.focus;
        };
        const near=visible.filter(p=>p.screen.pin>0.1 && shown(p.pos)).sort((a,b)=>cost(a)-cost(b))[0];
        return near?.pos || lens.at(cx,cy);
    }
    // Settle on a center when a turn begins and keep it until the next one.
    function brace(keyboard) {
        subject=central(keyboard);
        const base=scope ? {...home(),x:scope.center.x,z:scope.center.z} : home();
        // Turn a family around its middle, so that nobody swings out of view.
        pivot=hub(camera,{cx,cy,unit,radial},base,kin && subject===selected.pos ? kin.center : subject);
    }

    // A drag in progress takes hold again after a wheel step or key press.
    function interrupt() {
        animation=momentum=gesture=null;
    }
    function zoom(amount,x,y) {
        interrupt();
        motion.x=motion.y=motion.turn=0;
        // One subject for as long as the pointer rests, however the branches
        // shift around it.
        if (!grip || grip.inward || Math.hypot(x-grip.x,y-grip.y)>14 || amount*grip.way<0) {
            const lens=projection(camera,staged());
            if (amount<0) grip={point:lens.at(x,y)};
            else {
                const target=aim(x,y);
                subject=target.subject;
                grip={point:target.point};
            }
            Object.assign(grip,{x,y,way:Math.sign(amount)});
            if (motion.zoom*amount<0) motion.zoom=0;
        }
        motion.zoom=clamp(motion.zoom+amount,-1,1);
        request();
    }
    function zoomButton(factor) {
        interrupt();
        motion.x=motion.y=motion.turn=0;
        hover=null;
        const amount=Math.log(factor);
        if (!grip?.inward || grip.way*amount<0 || !motion.zoom) {
            const lens=projection(camera,staged());
            if (amount>0) {
                subject=central(true);
                const s=lens.project(subject);
                grip={point:subject,x:s.x,y:s.y};
            } else grip={point:lens.at(cx,cy),x:cx,y:cy};
            Object.assign(grip,{inward:true,way:Math.sign(amount)});
            motion.zoom=0;
        }
        motion.zoom=clamp(motion.zoom+amount,-2,2);
        request();
    }

    const pointers = new Map();
    let tap, lastTap;
    const listen = (where,type,fn) => where.addEventListener(type,fn,{signal:events.signal,passive:false});
    const distance = () => {
        const [a,b] = pointers.values();
        return Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY));
    };
    const between = () => {
        const [a,b] = pointers.values();
        return {x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2};
    };
    // Settle the subject as the second finger lands. Moves arrive one finger
    // at a time, so waiting for one would misplace the middle.
    function pinch() {
        stop();
        const {x,y}=between(), target=aim(x,y);
        subject=target.subject;
        gesture={span:distance(),camera:{...camera},point:target.point};
    }
    listen(document,'pointerdown',e=>{
        if (lastTap && !element.contains(e.target)) {
            clearTimeout(lastTap.timer);
            lastTap=pressed=null;
        }
    });
    listen(element,'pointerdown',e=>{
        stop();
        element.setPointerCapture(e.pointerId);
        pointers.set(e.pointerId,e);
        if (pointers.size>1) {clearTimeout(lastTap?.timer);lastTap=null;}
        tap = pointers.size===1 ? e : null;
        if (pointers.size===2) pinch();
        // Settle on the person under the finger now, before anything moves.
        pressed = tap && pick(e.clientX,e.clientY);
        element.classList.add('moving');
    });
    listen(element,'pointermove',e=>{
        const old = pointers.get(e.pointerId);
        if (!old) {
            if (e.pointerType==='touch') return;
            const next = pick(e.clientX,e.clientY);
            if (next!==hover) {
                hover = next;
                element.classList.toggle('over',!!hover);
                request();
            }
            return;
        }
        if (tap && Math.hypot(e.clientX-tap.clientX,e.clientY-tap.clientY)<5) return;
        tap = null;
        clearTimeout(lastTap?.timer);
        lastTap=null;
        const dx = e.clientX-old.clientX;
        pointers.set(e.pointerId,e);
        if (pointers.size===2) {
            if (!gesture) pinch();
            // Work from the start of the pinch, so a shaky hand adds no drift.
            Object.assign(camera,approach(gesture.camera,{cx,cy,unit,radial},{point:gesture.point,...between()},
                distance()/gesture.span,home()));
        } else if (pointers.size===1) {
            const spin=rotating !== !!(e.shiftKey || (e.buttons&2));
            const dt=Math.max(8,e.timeStamp-old.timeStamp);
            if (gesture?.spin!==spin) {
                stop();
                gesture={spin};
                if (spin) brace();
                else {
                    // Take hold of whatever is under the pointer.
                    const lens=projection(camera,staged());
                    const range=lens.range(aim(old.clientX,old.clientY).point);
                    gesture.point=lens.at(old.clientX,old.clientY,clamp(range,lens.reach*0.55,lens.reach*1.7));
                    subject=null;
                }
            }
            speed=spin ? 0.45*speed-0.55*dx*0.006/dt : 0;
            if (spin) Object.assign(camera,orbit(camera,pivot,-dx*0.006));
            else slide(gesture.point,e.clientX,e.clientY);
        }
        request();
    });
    function finish(e) {
        const old=pointers.get(e.pointerId);
        pointers.delete(e.pointerId);
        gesture=null;
        if (!pointers.size) element.classList.remove('moving');
        if (tap && e.type==='pointerup') {
            const x=e.clientX, y=e.clientY;
            const p=pressed;
            if (lastTap && Math.hypot(lastTap.x-x,lastTap.y-y)<20) {
                clearTimeout(lastTap.timer);
                const owner=p || pickBranch(x,y);
                lastTap=null;
                if (owner) onBranch(owner);
            } else {
                clearTimeout(lastTap?.timer);
                lastTap={x,y,timer:setTimeout(()=>{
                    lastTap=null;
                    if (!pointers.size) pressed=null;
                    if (p && visible.includes(p)) onSelect(p);
                },260)};
                tap=null;
                return;
            }
        } else if (pivot && !pointers.size && old && e.type==='pointerup' && e.timeStamp-old.timeStamp<75 &&
                   Math.abs(speed)>0.0005 && !reduceMotion.matches) {
            momentum={speed:clamp(speed,-0.006,0.006)};
            request();
        }
        tap=null;
        if (!pointers.size) pressed=null;
        request();
    }
    listen(element,'pointerup',finish);
    listen(element,'pointercancel',finish);
    listen(element,'pointerleave',()=>{hover = null; request();});
    listen(labels,'focusin',request);
    listen(labels,'focusout',request);
    listen(element,'contextmenu',e=>e.preventDefault());
    listen(labels,'click',e=>{
        const button = e.target.closest('button');
        if (e.detail===0 && button) onSelect(tree.byId.get(button.dataset.person));
    });
    listen(element,'wheel',e=>{
        e.preventDefault();
        zoom(-clamp(e.deltaY*(e.deltaMode ? 0.04 : e.ctrlKey ? 0.009 : 0.002),-0.43,0.43),e.clientX,e.clientY);
    });
    listen(document,'keydown',e=>{
        if (e.target.closest('#panel') || e.ctrlKey || e.altKey || e.metaKey) return;
        const dirs = {ArrowLeft:[50,0],ArrowRight:[-50,0],ArrowUp:[0,50],ArrowDown:[0,-50]};
        if (dirs[e.key]) {
            e.preventDefault();
            interrupt();
            motion.zoom=0;
            grip=hover=null;
            const [x,y]=dirs[e.key];
            if (x && rotating !== e.shiftKey) {
                motion.x=motion.y=0;
                if (!motion.turn) brace(true);
                motion.turn=clamp(motion.turn-x*0.006,-0.9,0.9);
            } else {
                motion.turn=0;
                motion.x+=x;
                motion.y+=y;
                subject=null;
            }
            request();
        }
    });
    listen(wood,'webglcontextrestored',request);
    listen(reduceMotion,'change',()=>{
        if (reduceMotion.matches) renderer.blow?.(seconds,strength=0);
        request();
    });
    listen(globalThis,'resize',resize);
    resize();

    return {focusOn, trace, snapshot, restore, point, zoom:zoomButton, redraw:request, isolate, whole, adjacent,
        currentBranch() {return currentSector().person;},
        skin(value) {neon=value; ink=neon ? inks.night : inks.day; request();},
        limit(generation) {lastGeneration=generation; request();},
        rotate(value) {rotating=value; element.classList.toggle('rotating',value);},
        reset() {
            clearSelection();
            if (scope) setScope(null);
            fly(home());
        },
        destroy() {trail.clear(); clearTimeout(lastTap?.timer); events.abort(); clearTimeout(pause); cancelAnimationFrame(frameId); cancelAnimationFrame(breeze);}
    };
}
