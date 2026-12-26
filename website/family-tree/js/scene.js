import {clamp, layout, projection, initial, levelHeight, eyeHeight, angleDelta, facing, turn} from './layout.js';
import {sky, halo} from './sky.js';
import {years, rootPath} from './family.js';
import {energy,routePoints} from './trail.js';
import {specimens} from './wood.js';
import {createModel, buildSurfaces} from './mesh.js';
import {sightlines} from './sight.js';
import {allowedView, branchDepth, exposure, familyBranch, frame, illuminate} from './branches.js';
import {paintModel} from './paint.js';

const warm = '#ffce85', cold = '#aee5ee', pathColor = '#9fffe0';
const goldGlow = halo('#ffc36b'), blueGlow = halo('#60dafa');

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
    const renderer=createModel(wood,surfaces,tones) || paintModel(wood,model,tones);
    const labels = element.querySelector('#labels');
    const controls = ['.brand','nav','.legend','.controls','#hint','#branchBar'].map(s=>document.querySelector(s));
    const camera = {...initial};
    const events = new AbortController();
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let width, height, ratio, unit, radial, cx, cy, mobile;
    let lastGeneration = tree.generations, neon = true;
    let animation, frameId, momentum, scope, savedCamera;
    let selected, hover, route, active = new Set(), focus = new Set();
    let labelBoxes = [], visible = [], rotating = true;

    function viewport() {
        const bounds = document.querySelector('#panel').getBoundingClientRect();
        const right = mobile || !bounds.width ? width : bounds.left;
        const headerBottom = controls[0].getBoundingClientRect().bottom;
        const top = bounds.width ? Math.max(height<510 ? 55 : 94,headerBottom+9)
            : height<510 ? 55 : mobile ? 94 : 83;
        const bottom = mobile && bounds.height ? bounds.top : height - (height<520 ? 68 : mobile ? 152 : 110);
        cx = right/2;
        cy = (top+bottom)/2;
        return {right,bottom,top,cx,cy,unit,radial,mobile,...allowedView(tree,lastGeneration,scope)};
    }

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
        radial = clamp((width-24)/base*0.75,0.57,1.16);
        unit = Math.max(0.14,Math.min(base/1210,(width-14)/(1790*radial)));
        const space = document.querySelector('#space');
        space.width=canvas.width;
        space.height=canvas.height;
        space.getContext('2d').drawImage(sky(width,height,ratio),0,0);
        renderer.resize(width,height,ratio);
        if (route) fitRoute(false);
        else if (scope) frameBranch(false);
        request();
    }

    // Draw only the annotations on top of the wood. The geometry, orbital
    // camera and projected positions remain identical with or without labels.
    function annotate(branch,lens,view,litPoints) {
        const {edges,partner,main,uncertain,gap} = branch;
        const hot = route && edges.some(e=>route.edges.has(e));
        const lit = edges.some(e=>e.a===selected || e.b===selected || e.a===hover || e.b===hover);
        if (!hot && !lit && !main && !uncertain && !gap && !partner) return;
        if (partner && !lit && !hot && camera.zoom<1.35) return;
        const bearing=tree.sectors[branch.sector].yaw;
        if (!scope && Math.cos(camera.yaw-bearing)<0 && !hot) return;
        ctx.globalAlpha = hot || lit ? 1 : route || selected ? 0.15 : main ? 0.87 : 0.65;
        ctx.beginPath();
        let connected=false;
        for (const pos of branch.points) {
            const endpoint=pos===branch.parent.pos ? branch.parent :
                pos===branch.child?.pos ? branch.child : null;
            const front=scope || pos===tree.root.pos || pos.z*Math.cos(camera.yaw)+pos.x*Math.sin(camera.yaw)>0;
            if (!front || !sight.visible(lens.eye,pos,view,endpoint,branch)) {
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
        ctx.strokeStyle = '#0a0e18aa';
        ctx.lineWidth = hot ? 5 : 2.6;
        ctx.stroke();
        ctx.lineWidth = hot ? 2.5 : lit ? 1.7 : main ? 1.3 : 0.9;
        ctx.strokeStyle = hot ? pathColor : partner ? '#e1bdfa' : main ? warm : cold;
        ctx.stroke();
        ctx.setLineDash([]);
    }

    function dot(p,marked) {
        const {x,y,perspective} = p.screen;
        const hot = active.has(p);
        const lit = p===hover || p===selected || hot;
        const ink = hot ? pathColor : p.direct ? warm : p.partner ? '#e1bdfa' : tree.sectors[p.branch].color;
        const near = focus.has(p);
        const visible = marked || lit || near;
        const r = visible ? 3.1 : clamp(1.7*perspective*Math.sqrt(camera.zoom),1.1,3);
        ctx.globalAlpha = lit || near ? 1 : route || selected ? 0.19 : visible ? 1 :
            clamp((camera.zoom-0.18)*0.56*perspective,0.26,0.87);
        ctx.globalAlpha*=p.screen.pin;
        if (visible) ctx.drawImage(p.direct ? goldGlow : blueGlow,x-13,y-13,26,26);
        ctx.fillStyle = ink;
        ctx.strokeStyle = '#081520';
        ctx.lineWidth = 1.15;
        ctx.beginPath();
        ctx.arc(x,y,r,0,turn);
        ctx.fill();
        ctx.stroke();
        if (lit) {
            ctx.strokeStyle = ink;
            ctx.beginPath();
            ctx.arc(x,y,7.5,0,turn);
            ctx.stroke();
        }
    }

    function label(p,view,used,reveal=false) {
        const {x,y,perspective} = p.screen;
        if (p.screen.label<0.08) return;
        const priority = p===selected || active.has(p);
        const relative = focus.has(p);
        const smallBranch = scope && scope.members.size<=9;
        const detail = camera.zoom*perspective;
        if (!priority && !relative && !reveal) {
            if (route || (selected && detail<4)) return;
            const early=p===tree.root || tree.sectors[p.branch].person.mass<=4;
            const threshold = early || (p.generation<=2 && !p.partner) || p.direct || p.mass>=9 || p.generation===tree.generations ? 0.44 :
                p.generation===lastGeneration && lastGeneration<tree.generations ? 0.65 :
                p.partner ? 1.52 : p.mass>1 ? 1.26 : 2.15;
            if (!scope && detail<threshold) return;
        }
        const size = mobile || height<510 ? 14 : 15;
        const compact = (camera.zoom<1.5 || lastGeneration===2) && !priority && !relative && !reveal;
        const name = compact && p.generation>1 ? p.name.replace(/ Isaak(?= Jr\.| Sr\.|$)/,'') : p.name;
        const repeated=visible.some(q=>q!==p && q.screen.label>0.4 && q.name===p.name);
        const subtitle = (compact && !repeated) || height<460 || (route && mobile) ? '' : years(p);
        ctx.font = size+'px Georgia, serif';
        const w = Math.ceil(Math.max(ctx.measureText(name).width,subtitle.length*6.35))+14;
        const h = size+(subtitle ? 24 : 10);
        const left = x<cx;
        const side = (l,dy=0)=>[l ? x-w-11 : x+11, y-h/2+dy,l ? 'left' : 'right'];
        const choices = [side(left),side(!left),[x-w/2,y-h-11,'above'],[x-w/2,y+11,'below']];
        if (lastGeneration===2 && p.generation===2 && !p.partner) {
            choices.unshift([clamp(x-w/2,6,view.right-w-6), y-h-12,'above']);
        }
        if (priority || relative || smallBranch || reveal || p.mass>8 || p.generation===2) {
            for (const dy of [-h-8,h+8]) choices.push(side(left,dy),side(!left,dy));
        }
        if (priority || relative || smallBranch) {
            const centered=clamp(x-w/2,8,view.right-w-8);
            choices.push([centered,y+11,'below'],[centered,y-h-11,'above']);
        }
        const floor = mobile && !document.querySelector('#panel').hidden ? view.bottom-2 : height-10;
        const fits = ([l,t],protectFamily) => l>=5 && l+w<=view.right-5 && t>=9 && t+h<=floor
            && !view.blocks.some(b=>b.width && l<b.right+5 && l+w+5>b.left && t<b.bottom+6 && t+h+6>b.top)
            && !labelBoxes.some(b=>l<b.l+b.w+5 && l+w+5>b.l && t<b.t+b.h+4 && t+h+4>b.t)
            && !visible.some(q=>q!==p && (q===selected || active.has(q) || used.has(q.label) || (!q.partner && q.generation===2 && !route)
                || (protectFamily && (smallBranch || focus.has(q)) && q.screen.label>0.4))
                && Math.abs(q.screen.x-l-w/2)<w/2+6 && Math.abs(q.screen.y-t-h/2)<h/2+6);
        // Avoid covering a relative's pin, but keep the selected path legible on small screens.
        const place=choices.find(box=>fits(box,true)) || (priority && choices.find(box=>fits(box,false)));
        if (!place) return;
        const [l,t,sideName]=place;
        let button=p.label;
        if (!button) {
            p.label=button=document.createElement('button');
            button.type='button';
            button.dataset.person=p.id;
            button.setAttribute('aria-label',p.name+' · Generation '+p.generation);
            button.append(document.createTextNode(name),document.createElement('small'));
        }
        if (button.firstChild.nodeValue!==name) button.firstChild.nodeValue=name;
        const line=button.lastChild;
        if (line.textContent!==subtitle) line.textContent=subtitle;
        line.hidden=!subtitle;
        button.className='label '+sideName+(p.direct ? ' line' : '')+(priority ? ' bright' : '')+(active.has(p) ? ' traced' : '');
        button.style.cssText='transform:translate('+Math.round(l)+'px,'+Math.round(t)+'px);font-size:'+size+'px;width:'+w+'px;height:'+h+'px';
        button.style.opacity=p.screen.label;
        if (!button.parentNode) labels.append(button);
        labelBoxes.push({p,l,t,w,h});
        used.add(button);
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
            const y=anchors.length ? anchors.reduce((sum,p)=>sum+p.screen.y,0)/anchors.length :
                lens.project({x:0,y:levelHeight(i),z:0}).y;
            if (y<view.top || y>view.bottom) continue;
            const right=view.blocks.some(b=>b.width && b.left<edge && y>=b.top-5 && y<=b.bottom+5);
            if (right && view.blocks.some(b=>b.width && b.right>view.right-edge && y>=b.top-9 && y<=b.bottom+9)) continue;
            const x=right ? view.right-edge : 0;
            const bright=important.length>0;
            g.globalAlpha=1;
            g.fillStyle=bright ? pathColor : '#96bbd0';
            g.fillText((mobile ? 'G' : 'GEN  ')+i,x+(right ? 0 : inset),y);
            g.beginPath();
            g.setLineDash([2,6]);
            g.strokeStyle=bright ? '#8affda57' : '#76c9ed3b';
            g.moveTo(right ? inset : edge,y);
            g.lineTo(view.right-(right ? edge+8 : inset),y);
            g.stroke();
            g.setLineDash([]);
            view.blocks.push({left:x,top:y-10,right:x+edge,bottom:y+10,width:edge});
        }
    }

    function draw() {
        const view=viewport();
        const lens=projection(camera,view);
        const sector=tree.sectors[facing(tree,camera.yaw)];
        onTurn(sector,scope);
        view.blocks=controls.map(c=>c.getBoundingClientRect());
        if (document.querySelector('#generations').open) view.blocks.push(document.querySelector('.generationPicker').getBoundingClientRect());
        illuminate(tree,lens,view,scope,route,focus,neon,tones);
        renderer.draw(lens,width,height,lastGeneration,neon);
        ctx.setTransform(ratio,0,0,ratio,0,0);
        ctx.clearRect(0,0,width,height);
        visible=[];
        const local=scope && !route && branchDepth(scope,lens);
        for (const p of tree.people) {
            if (p.generation>lastGeneration || (scope && !scope.members.has(p))) continue;
            const s=p.screen=lens.project(p.pos);
            if (s.x<0 || s.x>view.right || s.y<0 || s.y>height) continue;
            const zone=local ? local(p) : exposure(tree,p,camera.yaw);
            // No exceptions for a search result, hovered label, or direct
            // ancestor. Only these visible points can participate in picking.
            if (!zone.pin || !sight.visible(lens.eye,p.pos,view,p)) continue;
            s.pin=zone.pin;
            s.label=zone.label;
            visible.push(p);
            const household = selected && (selected.children.includes(p) || selected.partners.includes(p));
            s.rank = p===selected ? 120 : active.has(p) ? (p===tree.root ? 110 : 100) : household ? 90 : focus.has(p) ? 80 :
                (p===tree.root ? 21 : p.generation===2 && !p.partner ? 11 : p.direct ? 9 : 0)
                + Math.log(p.mass+1)*2 + zone.label*5 + s.depth/160 - Math.hypot(s.x-cx,s.y-cy)/200;
        }
        tiers(lens,view);
        if (!visible.includes(hover)) hover=null;
        ctx.lineCap='round';
        const litPoints=new Set();
        for (const b of tree.branches) {
            if (b.level<=lastGeneration && view.allowed(b)) annotate(b,lens,view,litPoints);
        }
        if (route?.trail) trail.project(route.trail,lens,ratio,litPoints);
        visible.sort((a,b)=>b.screen.rank-a.screen.rank);
        labelBoxes=[];
        const used=new Set();
        const maxLabels = (mobile ? 9 : 15)*Math.min(1.7,scope ? Math.max(1,camera.zoom/1.65) : camera.zoom);
        for (const p of visible) {
            if (used.size>=maxLabels && !active.has(p)) break;
            label(p,view,used);
        }
        if (hover && !used.has(hover.label)) label(hover,view,used,true);
        for (const old of Array.from(labels.children)) if (!used.has(old)) old.remove();
        ctx.lineWidth=1;
        for (const {p,l,t,w,h} of labelBoxes) {
            ctx.globalAlpha=0.65*p.screen.label;
            ctx.strokeStyle=p.direct ? warm : cold;
            ctx.beginPath();
            ctx.moveTo(p.screen.x,p.screen.y);
            ctx.lineTo(clamp(p.screen.x,l,l+w),clamp(p.screen.y,t,t+h));
            ctx.stroke();
        }
        for (let i=visible.length-1;i>=0;i--) dot(visible[i],used.has(visible[i].label));
    }

    function request() {
        if (!frameId) frameId=requestAnimationFrame(tick);
    }
    function tick(now) {
        frameId=null;
        if (animation) {
            const {start,from,to,duration,arrive}=animation;
            const t=clamp((now-start)/duration,0,1);
            for (const key in camera) {
                // Turn the selected branch forward before moving in.
                const u=key==='yaw' ? Math.min(1,t*1.22) : t;
                camera[key]=from[key]+(to[key]-from[key])*u*u*(3-2*u);
            }
            if (t<1) request();
            else {
                animation=null;
                arrive?.();
            }
        } else if (momentum) {
            const dt=clamp(now-momentum.time,0,60);
            momentum.time=now;
            spin(momentum.speed*dt);
            momentum.speed*=Math.exp(-dt/185);
            if (Math.abs(momentum.speed)>0.00006 && !reduceMotion.matches) request();
            else momentum=null;
        }
        draw();
    }
    function stop() {
        animation=momentum=hover=null;
    }
    function fly(to,animate=true,arrive) {
        stop();
        if (!animate || reduceMotion.matches) {
            Object.assign(camera,to);
            arrive?.();
        } else {
            const delta=angleDelta(to.yaw,camera.yaw);
            camera.yaw=to.yaw-delta;
            animation={start:performance.now(),duration:540+Math.abs(delta)*140,from:{...camera},to,arrive};
        }
        request();
    }

    function clearSelection() {
        trail.clear();
        selected=route=null;
        if (animation) animation.arrive=null;
        active.clear();
        focus.clear();
    }

    function fitRoute(animate=true) {
        const people=[...active];
        const points=tree.branches.filter(b=>b.edges.some(e=>route.edges.has(e))).flatMap(b=>b.points);
        const targets=selected ? [selected,...focus,...people] : [people[0],people.at(-1),...people];
        const household=selected ? selected.edges.map(e=>e.person).filter(p=>!scope || scope.members.has(p)) : [];
        const target=frame(tree,viewport(),sight,people,[...new Set(targets)],points,camera.yaw,household,!selected);
        fly(target,animate,()=>{
            if (route?.trail) trail.play();
        });
    }

    function focusOn(p,animate=true) {
        clearSelection();
        if (!p) {
            request();
            return;
        }
        if (scope && !scope.members.has(p)) setScope(null);
        selected=p;
        focus=new Set(p.edges.map(e=>e.person));
        for (const parent of p.parents) for (const sibling of parent.children) focus.add(sibling);
        focus.delete(p);
        const steps=rootPath(tree,p);
        active=new Set([tree.root,...steps.map(step=>step.person)]);
        if (scope) {
            active=new Set([...active].filter(q=>scope.members.has(q)));
            focus=new Set([...focus].filter(q=>scope.members.has(q)));
        }
        if (!steps.length) {
            const group=[p,...p.children];
            fly(frame(tree,viewport(),sight,group,group,[],camera.yaw),animate);
            return;
        }
        route={edges:new Set(steps.map(s=>s.edge)),trail:routePoints(tree,steps)};
        fitRoute(animate);
    }
    function trace(people,edges,animate=true) {
        clearSelection();
        if (scope && people.some(p=>!scope.members.has(p))) setScope(null);
        active=new Set(people);
        route={edges:new Set(edges)};
        fitRoute(animate);
    }

    function setScope(next) {
        if (next && !scope) savedCamera={...initial,yaw:camera.yaw};
        scope=next;
        onTurn(tree.sectors[facing(tree,camera.yaw)],scope);
    }
    function frameBranch(animate=true) {
        const people=[...scope.members].filter(p=>p.generation<=lastGeneration);
        const points=[scope.root.pos,...people.map(p=>p.pos)];
        const target=frame(tree,viewport(),sight,people,[scope.root,...scope.root.limbs],points,camera.yaw);
        fly(target,animate);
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
        fly(savedCamera || initial);
    }
    function adjacent(direction) {
        clearSelection();
        const i=facing(tree,animation?.to.yaw ?? camera.yaw);
        const sector=tree.sectors[(i+direction+tree.sectors.length)%tree.sectors.length];
        fly({...initial,yaw:sector.yaw});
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
        const view=viewport();
        const lens=projection(camera,view);
        const point={x:(x-lens.ox)/lens.scale, y:eyeHeight-(y-lens.oy)/lens.scale,z:0};
        const c=Math.cos(camera.yaw),s=Math.sin(camera.yaw);
        const hit=sight.first(lens.eye,{x:point.x*c/radial,y:point.y,z:-point.x*s/radial},view,true);
        const b=hit?.owner;
        if (!b) return null;
        const p=b.child || b.parent;
        if (scope && !scope.members.has(p)) return null;
        const zone=scope ? branchDepth(scope,lens)(p) : exposure(tree,p,camera.yaw);
        return zone.pin>0.1 ? p : null;
    }
    function zoom(factor,x=cx,y=cy) {
        stop();
        const before=camera.zoom;
        camera.zoom=clamp(before*factor,0.15,48);
        const change=camera.zoom/before-1;
        projection(camera,viewport()).move((x-cx)*change,(y-cy)*change);
        request();
    }
    function spin(delta) {
        const before=scope && projection(camera,viewport());
        camera.yaw+=delta;
        if (scope) {
            const after=projection(camera,viewport());
            const a=before.project(scope.center), b=after.project(scope.center);
            after.move(b.x-a.x,b.y-a.y);
        }
    }
    function drag(dx,dy,orbit) {
        stop();
        if (orbit) spin(-dx*0.006);
        else projection(camera,viewport()).move(-dx,-dy);
        request();
    }

    const pointers = new Map();
    let tap, lastTap, speed=0;
    const listen = (where,type,fn) => where.addEventListener(type,fn,{signal:events.signal,passive:false});
    const distance = () => {
        const [a,b] = pointers.values();
        return Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY));
    };
    listen(document,'pointerdown',e=>{
        if (lastTap && !element.contains(e.target)) {
            clearTimeout(lastTap.timer);
            lastTap=null;
        }
    });
    listen(element,'pointerdown',e=>{
        stop();
        speed=0;
        element.setPointerCapture(e.pointerId);
        pointers.set(e.pointerId,e);
        if (pointers.size>1) {clearTimeout(lastTap?.timer);lastTap=null;}
        tap = pointers.size===1 ? e : null;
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
        const dx = e.clientX-old.clientX, dy = e.clientY-old.clientY;
        if (pointers.size===2) {
            const before = distance();
            pointers.set(e.pointerId,e);
            const [a,b] = pointers.values();
            zoom(distance()/before,(a.clientX+b.clientX)/2,(a.clientY+b.clientY)/2);
            drag(dx/2,dy/2,false);
        } else {
            pointers.set(e.pointerId,e);
            const spin=rotating !== !!(e.shiftKey || (e.buttons&2));
            const dt=Math.max(8,e.timeStamp-old.timeStamp);
            speed=spin ? 0.45*speed-0.55*dx*0.006/dt : 0;
            drag(dx,dy,spin);
        }
    });
    function finish(e) {
        const old=pointers.get(e.pointerId);
        pointers.delete(e.pointerId);
        if (!pointers.size) element.classList.remove('moving');
        if (tap && e.type==='pointerup') {
            const x=e.clientX, y=e.clientY;
            const p=pick(x,y);
            if (lastTap && Math.hypot(lastTap.x-x,lastTap.y-y)<20) {
                clearTimeout(lastTap.timer);
                const owner=p || pickBranch(x,y);
                lastTap=null;
                if (owner) onBranch(owner);
            } else {
                clearTimeout(lastTap?.timer);
                lastTap={x,y,timer:setTimeout(()=>{
                    lastTap=null;
                    if (p && visible.includes(p)) onSelect(p);
                },260)};
            }
        } else if (!pointers.size && old && e.type==='pointerup' && e.timeStamp-old.timeStamp<75 &&
                   Math.abs(speed)>0.0005 && !reduceMotion.matches) {
            momentum={speed:clamp(speed,-0.006,0.006),time:performance.now()};
            request();
        }
        tap=null;
    }
    listen(element,'pointerup',finish);
    listen(element,'pointercancel',finish);
    listen(element,'pointerleave',()=>{hover = null; request();});
    listen(element,'contextmenu',e=>e.preventDefault());
    listen(labels,'click',e=>{
        const button = e.target.closest('button');
        if (e.detail===0 && button) onSelect(tree.byId.get(button.dataset.person));
    });
    listen(element,'wheel',e=>{
        e.preventDefault();
        zoom(Math.exp(-clamp(e.deltaY*(e.deltaMode ? 0.04 : e.ctrlKey ? 0.009 : 0.002),-0.43,0.43)),e.clientX,e.clientY);
    });
    listen(document,'keydown',e=>{
        if (e.target.closest('#panel') || e.ctrlKey || e.altKey || e.metaKey) return;
        const dirs = {ArrowLeft:[50,0],ArrowRight:[-50,0],ArrowUp:[0,50],ArrowDown:[0,-50]};
        if (dirs[e.key]) {
            e.preventDefault();
            drag(...dirs[e.key],!!dirs[e.key][0] && rotating !== e.shiftKey);
        }
    });
    listen(wood,'webglcontextrestored',request);
    listen(globalThis,'resize',resize);
    resize();

    function zoomButton(factor) {
        const target = animation?.button ? animation.to : camera;
        momentum=null;
        const to = {...target,zoom:clamp(target.zoom*factor,0.15,48)};
        hover = null;
        if (reduceMotion.matches) zoom(factor);
        else {
            animation = {start:performance.now(),duration:240,from:{...camera},to,button:true};
            request();
        }
    }
    return {focusOn, trace, zoom:zoomButton, redraw:request, isolate, whole, adjacent,
        currentBranch() {return tree.sectors[facing(tree,camera.yaw)].person;},
        skin(value) {neon=value; request();},
        limit(generation) {lastGeneration=generation; request();},
        rotate(value) {rotating=value; element.classList.toggle('rotating',value);},
        reset() {
            clearSelection();
            if (scope) setScope(null);
            // Reframe a short tree without rearranging any branches.
            if (lastGeneration<6) {
                const top = Math.max(...tree.people.filter(p=>p.generation<=lastGeneration).map(p=>p.pos.y));
                fly({...initial,lift:top/2-eyeHeight,zoom:Math.min(2.45,930/(top+230))});
            } else fly(initial);
        },
        destroy() {trail.clear(); clearTimeout(lastTap?.timer); events.abort(); cancelAnimationFrame(frameId);}
    };
}
