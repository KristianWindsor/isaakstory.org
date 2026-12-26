import {clamp, layout, projection, initial, levelHeight, turn} from './layout.js';
import {sky, halo} from './sky.js';
import {years, rootPath} from './family.js';
import {energy,routePoints} from './trail.js';
import {specimens} from './wood.js';
import {createModel} from './mesh.js';
import {paintModel} from './paint.js';

const warm = '#ffce85', cold = '#aee5ee', pathColor = '#9fffe0';
const goldGlow = halo('#ffc36b'), blueGlow = halo('#60dafa');

export function scene(tree, onSelect) {
    layout(tree);
    const element = document.querySelector('#scene');
    const canvas = document.querySelector('#pins');
    const ctx = canvas.getContext('2d');
    const wood = document.querySelector('#wood');
    const guides = document.querySelector('#guides');
    const pulseLayer = document.querySelector('#energy');
    const trail = energy(pulseLayer);
    const model = specimens(tree);
    const renderer = createModel(wood,model,tree.generations) || paintModel(wood,model);
    const labels = element.querySelector('#labels');
    const controls = ['.brand','nav','.legend','.controls','#hint'].map(s=>document.querySelector(s));
    const camera = {...initial};
    const events = new AbortController();
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let width, height, ratio, unit, radial, cx, cy, mobile;
    let lastGeneration = tree.generations, neon = true;
    let animation, frame, selected, hover, route, active = new Set(), focus = new Set();
    let labelBoxes = [], visible = [], rotating = true;

    function viewport() {
        const bounds = document.querySelector('#panel').getBoundingClientRect();
        const right = mobile || !bounds.width ? width : bounds.left;
        const headerBottom = controls[0].getBoundingClientRect().bottom;
        const top = bounds.width ? Math.max(height<510 ? 55 : 94,headerBottom+9)
            : height<510 ? 55 : mobile ? 94 : 83;
        const bottom = mobile && bounds.height ? bounds.top : height - (mobile ? 104 : height<510 ? 59 : 92);
        cx = right/2;
        cy = (top+bottom)/2;
        return {right,bottom,top,cx,cy,unit,radial};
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
        const base = height-(mobile ? 198 : height<510 ? 114 : 175);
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
        request();
    }

    // Draw only the annotations on top of the wood. The geometry, orbital
    // camera and projected positions remain identical with or without labels.
    function annotate(branch,lens) {
        const {edges,partner,main,uncertain,gap} = branch;
        const hot = route && edges.some(e=>route.edges.has(e));
        const lit = edges.some(e=>e.a===selected || e.b===selected || e.a===hover || e.b===hover);
        if (!hot && !lit && !main && !uncertain && !gap && !partner) return;
        if (partner && !lit && !hot && camera.zoom<1.35) return;
        const path = branch.points.map(lens.project);
        ctx.globalAlpha = hot || lit ? 1 : route || selected ? 0.15 : main ? 0.87 : 0.65;
        ctx.beginPath();
        for (const p of path) ctx.lineTo(p.x,p.y);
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
        const ink = hot ? pathColor : p.direct ? warm : p.partner ? '#e1bdfa' : cold;
        const near = focus.has(p);
        const visible = marked || lit || near;
        const r = visible ? 3.1 : clamp(1.7*perspective*Math.sqrt(camera.zoom),1.1,3);
        ctx.globalAlpha = lit || near ? 1 : route || selected ? 0.19 : visible ? 1 :
            clamp((camera.zoom-0.18)*0.56*perspective,0.26,0.87);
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
        const priority = p===selected || active.has(p);
        const relative = focus.has(p);
        const detail = camera.zoom*perspective;
        if (!priority && !relative && !reveal) {
            if (route || (selected && detail<4)) return;
            const threshold = (p.generation<=2 && !p.partner) || p.direct || p.mass>=9 || p.generation===tree.generations ? 0.44 :
                p.generation===lastGeneration && lastGeneration<tree.generations ? 0.65 :
                p.partner ? 1.52 : p.mass>1 ? 1.26 : 2.15;
            if (detail<threshold) return;
        }
        const size = mobile || height<510 ? 14 : 15;
        const compact = (camera.zoom<1.5 || lastGeneration===2) && !priority && !relative && !reveal;
        const name = compact && p.generation>1 ? p.name.replace(/ Isaak(?= Jr\.| Sr\.|$)/,'') : p.name;
        const tilted = Math.abs(camera.pitch)>0.12;
        const subtitle = tilted ? 'Gen '+p.generation :
            compact || height<460 || (route && mobile) ? '' : years(p);
        ctx.font = size+'px Georgia, serif';
        const w = Math.ceil(Math.max(ctx.measureText(name).width,subtitle.length*6.35))+14;
        const h = size+(subtitle ? 24 : 10);
        const left = x<cx;
        const side = (l,dy=0)=>[l ? x-w-11 : x+11, y-h/2+dy,l ? 'left' : 'right'];
        const choices = [side(left),side(!left),[x-w/2,y-h-11,'above'],[x-w/2,y+11,'below']];
        if (lastGeneration===2 && p.generation===2 && !p.partner) {
            choices.unshift([clamp(x-w/2,6,view.right-w-6), y-h-12,'above']);
        }
        if (priority || relative || reveal || p.mass>8 || p.generation===2) {
            for (const dy of [-h,h]) choices.push(side(left,dy),side(!left,dy));
        }
        if (priority && p===tree.root) {
            choices.push([clamp(x-w/2,8,view.right-w-8),y+11,'below']);
        }
        const floor = mobile && !document.querySelector('#panel').hidden ? view.bottom-2 : height-10;
        const fits = ([l,t]) => l>=5 && l+w<=view.right-5 && t>=9 && t+h<=floor
            && !view.blocks.some(b=>b.width && l<b.right+5 && l+w+5>b.left && t<b.bottom+6 && t+h+6>b.top)
            && !labelBoxes.some(b=>l<b.l+b.w+5 && l+w+5>b.l && t<b.t+b.h+4 && t+h+4>b.t)
            && !visible.some(q=>q!==p && (q===selected || active.has(q) || used.has(q.label) || (!q.partner && q.generation===2 && !route))
                && Math.abs(q.screen.x-l-w/2)<w/2+6 && Math.abs(q.screen.y-t-h/2)<h/2+6);
        const place=choices.find(fits);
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
        if (!button.parentNode) labels.append(button);
        labelBoxes.push({p,l,t,w,h});
        used.add(button);
    }

    function tiers(lens,view) {
        const g=guides.getContext('2d');
        g.setTransform(ratio,0,0,ratio,0,0);
        g.clearRect(0,0,width,height);
        if (Math.abs(camera.pitch)>0.12) return;
        const inset=mobile ? 7 : 22;
        const edge=mobile ? 39 : 84;
        g.font=(mobile ? '10px' : '11px')+' system-ui,sans-serif';
        g.textBaseline='middle';
        for (let i=1;i<=lastGeneration;i++) {
            const y=lens.project({x:camera.x,y:levelHeight(i),z:camera.z}).y;
            if (y<view.top || y>view.bottom) continue;
            const right=view.blocks.some(b=>b.width && b.left<edge && y>=b.top-5 && y<=b.bottom+5);
            if (right && view.blocks.some(b=>b.width && b.right>view.right-edge && y>=b.top-9 && y<=b.bottom+9)) continue;
            const x=right ? view.right-edge : 0;
            const bright=Array.from(active).some(p=>p.generation===i);
            g.globalAlpha=clamp(1-Math.abs(camera.pitch)*2.2,0,1);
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
        view.blocks=controls.map(c=>c.getBoundingClientRect());
        if (document.querySelector('#generations').open) view.blocks.push(document.querySelector('.generationPicker').getBoundingClientRect());
        const lens=projection(camera,view);
        wood.style.opacity=route ? (selected ? 0.60 : 0.35) : 1;
        renderer.draw(camera,lens,width,height,lastGeneration,neon);
        tiers(lens,view);
        if (route?.trail) trail.project(route.trail,lens,ratio);
        ctx.setTransform(ratio,0,0,ratio,0,0);
        ctx.clearRect(0,0,width,height);
        visible=[];
        for (const p of tree.people) {
            if (p.generation>lastGeneration) continue;
            const s=p.screen=lens.project(p.pos);
            if (s.x<-15 || s.x>view.right+15 || s.y<-15 || s.y>height+15) continue;
            visible.push(p);
            // Follow the bulk of each branch and show closer names first.
            // The lineage receives color, never a larger font or marker.
            s.rank = p===selected ? 120 : active.has(p) ? (p===tree.root ? 110 : 100) : focus.has(p) ? 80 :
                (p===tree.root ? 21 : p.generation===2 && !p.partner ? 11 : p.direct ? 11 : p.generation===tree.generations ? 9 : 0)
                + Math.log(p.mass+1)*2 + s.perspective*3 - Math.hypot(s.x-cx,s.y-cy)/200;
        }
        ctx.lineCap='round';
        for (const b of tree.branches) if (b.level<=lastGeneration) annotate(b,lens);
        visible.sort((a,b)=>b.screen.rank-a.screen.rank);
        labelBoxes=[];
        const used=new Set();
        const maxLabels = (mobile ? 11 : 18)*Math.min(2,camera.zoom);
        for (const p of visible) {
            if (used.size>=maxLabels && !active.has(p)) break;
            label(p,view,used);
        }
        if (hover && visible.includes(hover) && !used.has(hover.label)) label(hover,view,used,true);
        for (const old of Array.from(labels.children)) if (!used.has(old)) old.remove();
        ctx.globalAlpha=0.65;
        ctx.lineWidth=1;
        for (const {p,l,t,w,h} of labelBoxes) {
            ctx.strokeStyle=p.direct ? warm : cold;
            ctx.beginPath();
            ctx.moveTo(p.screen.x,p.screen.y);
            ctx.lineTo(clamp(p.screen.x,l,l+w),clamp(p.screen.y,t,t+h));
            ctx.stroke();
        }
        for (let i=visible.length-1;i>=0;i--) dot(visible[i],used.has(visible[i].label));
    }

    function request() {
        if (!frame) frame = requestAnimationFrame(tick);
    }
    function tick(now) {
        frame = null;
        if (animation) {
            const {start,from,to,duration} = animation;
            const t = clamp((now-start)/duration,0,1);
            const eased = t*t*(3-2*t);
            for (const key in camera) camera[key] = from[key]+(to[key]-from[key])*eased;
            // Pull back on long journeys before settling on the new branch.
            camera.zoom /= 1+Math.sin(Math.PI*eased)*Math.min(2,Math.hypot(to.x-from.x,to.y-from.y)/400);
            if (t<1) request();
            else animation = null;
        }
        draw();
    }
    function fly(to, animate=true) {
        hover = null;
        animation = null;
        if (!animate || reduceMotion.matches) Object.assign(camera,to);
        else {
            camera.yaw = to.yaw+(camera.yaw-to.yaw)%turn;
            if (Math.abs(camera.yaw-to.yaw)>Math.PI) camera.yaw -= Math.sign(camera.yaw-to.yaw)*turn;
            animation = {start:performance.now(),duration:630,from:{...camera},to};
        }
        request();
    }
    function focusOn(p, animate=true) {
        trail.clear();
        selected=p;
        active.clear();
        focus.clear();
        route=null;
        if (!p) {
            request();
            return;
        }
        const steps=rootPath(tree,p);
        active=new Set([tree.root,...steps.map(step=>step.person)]);
        if (!steps.length) {
            focus=new Set(p.children);
            fly({...initial,...p.pos,zoom:1.75},animate);
            return;
        }
        route={edges:new Set(steps.map(s=>s.edge)),trail:routePoints(tree,steps)};
        fitRoute(animate);
        trail.play();
    }
    function fitRoute(animate=true) {
        const view=viewport();
        const {top,bottom,right}=view;
        const points=Array.from(active,p=>p.pos);
        const path=tree.branches.filter(b=>b.edges.some(e=>route.edges.has(e))).flatMap(b=>b.points);
        let best, bestScore=-Infinity;
        // Pick an angle where the highlighted relatives separate. Include
        // the wood between them so bends never run outside the frame.
        for (let i=-8;i<8;i++) {
            const target={...initial,yaw:camera.yaw+i*turn/16,pitch:0};
            const lens=projection(target,view);
            const dots=points.map(lens.project);
            const bounds=dots.concat(path.map(lens.project));
            const xs=bounds.map(p=>p.x), ys=bounds.map(p=>p.y);
            const l=Math.min(...xs), r=Math.max(...xs), t=Math.min(...ys), b=Math.max(...ys);
            const verticalRoom=Math.max(25,bottom-top-72);
            // Leave a gutter beside the generation numbers on the left.
            const gutter=mobile ? 24 : 80;
            const zoom=clamp(Math.min((right-100-gutter)/(r-l+1),verticalRoom/(b-t+1)),0.06,4);
            let spacing=98;
            for (const a of dots) for (const b of dots) {
                if (a!==b) spacing=Math.min(spacing,Math.hypot(a.x-b.x,a.y-b.y)*zoom);
            }
            const score=spacing+zoom-1.5*Math.abs(i);
            if (score>bestScore) {
                lens.move((l+r)/2-cx-gutter/2,(t+b)/2-cy+6);
                bestScore=score;
                best={...target,zoom};
            }
        }
        fly(best,animate);
    }

    function trace(people,edges, animate=true) {
        trail.clear();
        selected = null;
        focus.clear();
        active = new Set(people);
        route = {edges:new Set(edges)};
        fitRoute(animate);
    }
    function pick(x,y) {
        const box = labelBoxes.find(b=>x>=b.l && x<=b.l+b.w && y>=b.t && y<=b.t+b.h);
        if (box) return box.p;
        let limit = mobile ? 19 : 13, best = null;
        for (const p of visible) {
            const distance = Math.hypot(x-p.screen.x,y-p.screen.y);
            if (distance<limit) {
                limit = distance;
                best = p;
            }
        }
        return best;
    }
    function zoom(factor,x=cx,y=cy) {
        animation = hover = null;
        const before = camera.zoom;
        camera.zoom = clamp(before*factor,0.15,48);
        const change = camera.zoom/before-1;
        projection(camera,viewport()).move((x-cx)*change,(y-cy)*change);
        request();
    }
    function drag(dx,dy,orbit) {
        animation = hover = null;
        if (orbit) {
            camera.yaw += dx*0.006;
            camera.pitch = clamp(camera.pitch-dy*0.004,-1.42,1.42);
        } else projection(camera,viewport()).move(-dx,-dy);
        request();
    }

    const pointers = new Map();
    let tap;
    const listen = (where,type,fn) => where.addEventListener(type,fn,{signal:events.signal,passive:false});
    const distance = () => {
        const [a,b] = pointers.values();
        return Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY));
    };
    listen(element,'pointerdown',e=>{
        element.setPointerCapture(e.pointerId);
        pointers.set(e.pointerId,e);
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
        const dx = e.clientX-old.clientX, dy = e.clientY-old.clientY;
        if (pointers.size===2) {
            const before = distance();
            pointers.set(e.pointerId,e);
            const [a,b] = pointers.values();
            zoom(distance()/before,(a.clientX+b.clientX)/2,(a.clientY+b.clientY)/2);
            drag(dx/2,dy/2,false);
        } else {
            pointers.set(e.pointerId,e);
            drag(dx,dy,rotating !== !!(e.shiftKey || (e.buttons&2)));
        }
    });
    function finish(e) {
        pointers.delete(e.pointerId);
        if (!pointers.size) element.classList.remove('moving');
        if (tap && e.type==='pointerup') {
            const p = pick(e.clientX,e.clientY);
            if (p) onSelect(p);
        }
        tap = null;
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
            drag(...dirs[e.key],rotating !== e.shiftKey);
        }
    });
    listen(wood,'webglcontextrestored',request);
    listen(globalThis,'resize',resize);
    resize();

    function zoomButton(factor) {
        const target = animation?.button ? animation.to : camera;
        const to = {...target,zoom:clamp(target.zoom*factor,0.15,48)};
        hover = null;
        if (reduceMotion.matches) zoom(factor);
        else {
            animation = {start:performance.now(),duration:240,from:{...camera},to,button:true};
            request();
        }
    }
    return {focusOn, trace, zoom:zoomButton, redraw:request,
        skin(value) {neon=value; request();},
        limit(generation) {lastGeneration=generation; request();},
        rotate(value) {rotating=value; element.classList.toggle('rotating',value);},
        reset() {
            focusOn(null);
            // Reframe a short tree without rearranging any branches.
            if (lastGeneration<6) {
                const top = Math.max(...tree.people.filter(p=>p.generation<=lastGeneration).map(p=>p.pos.y));
                fly({...initial,y:top/2,zoom:Math.min(2.45,930/(top+230))});
            } else fly(initial);
        },
        destroy() {trail.clear(); events.abort(); cancelAnimationFrame(frame);}
    };
}
