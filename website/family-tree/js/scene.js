import {clamp, layout, projection, initial, height as treeHeight, radius as crownRadius} from './layout.js';
import {sky, halo} from './sky.js';
import {years} from './family.js';


const turn = Math.PI*2;
const warm = '#ffda94', cold = '#98e1ed', pathColor = '#bbffdd';
const goldGlow = halo('#ffc36b'), blueGlow = halo('#60dafa'), pathGlow = halo('#67ffc6');

export function scene(tree, onSelect) {
    layout(tree);
    const element = document.querySelector('#scene');
    const canvas = element.querySelector('canvas');
    const ctx = canvas.getContext('2d', {alpha:false});
    const labels = element.querySelector('#labels');
    const fork = document.querySelector('#fork');
    const controls = ['.brand','nav','.legend','.controls','#hint'].map(s=>document.querySelector(s));
    labels.replaceChildren();
    const camera = {...initial};
    const events = new AbortController();
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let width, height, ratio, background, unit, spread, cx, cy, mobile;
    let lastGeneration = tree.generations;
    let animation, frame, selected, hover, route, active = new Set(), focus = new Set();
    let labelBoxes = [], visible = [], rotating = false;

    function viewport() {
        const panel = document.querySelector('#panel');
        const bounds = panel.getBoundingClientRect();
        const right = mobile || !bounds.width ? width : bounds.left;
        const top = height<510 ? 51 : mobile ? 94 : 88;
        const bottom = mobile && bounds.height ? bounds.top : height - (height<510 ? (mobile ? 104 : 52) : mobile ? 160 : 151);
        cx = right/2;
        cy = (top+bottom)/2;
        return {right,bottom,top,cx,cy,unit,spread};
    }

    function resize() {
        width = element.clientWidth;
        height = element.clientHeight;
        mobile = matchMedia('(max-width: 700px)').matches;
        ratio = Math.min(2, globalThis.devicePixelRatio || 1);
        canvas.width = Math.ceil(width*ratio);
        canvas.height = Math.ceil(height*ratio);
        const available = height - (height<510 ? (mobile ? 155 : 103) : mobile ? 254 : 239);
        unit = Math.max(0.19,(available-(height<510 ? 45 : 69))/treeHeight);
        spread = clamp((width-(mobile ? 28 : 96))/(2*crownRadius*unit),0.15,2.1);
        background = sky(width,height,ratio);
        if (route) fitRoute(false);
        request();
    }

    function glow(image,x,y,r) {
        ctx.drawImage(image,x-r,y-r,r*2,r*2);
    }

    function circle(x,y,r,fill) {
        ctx.beginPath();
        ctx.arc(x,y,r,0,turn);
        if (fill) ctx.fill();
        else ctx.stroke();
    }

    function star(x,y,size) {
        ctx.beginPath();
        ctx.moveTo(x,y-size);
        for (let i=0;i<4;i++) {
            const t = Math.PI*i/2;
            ctx.quadraticCurveTo(x+Math.sin(t+0.785)*size*0.18,y-Math.cos(t+0.785)*size*0.18,
                x+Math.cos(t)*size,y+Math.sin(t)*size);
        }
        ctx.fill();
    }

    const colors = ['#87d9fa','#8de8da','#92c9ff','#c1aff9','#b1d8ff'];
    function drawNode(p) {
        const {x,y,perspective,depth} = p.screen;
        const main = p.direct || p.candidate;
        const hot = active.has(p), lit = focus.has(p);
        const near = p === hover || p === selected;
        const zoom = camera.zoom;
        const size = main ? clamp(12*unit,8,15)*(p.candidate ? 0.8 : 1)*(route && mobile ? 0.67 : 1)
            : clamp((p.mass>1 ? 2.6+Math.log(p.mass)*0.65 : p.partner ? 1.35 : 1.95)*perspective*Math.sqrt(unit*zoom),1.25,8);
        const bright = main || hot || near;
        const ink = hot ? pathColor : main ? warm : p.partner ? '#e5bfff' : colors[p.branch] || cold;
        const light = hot ? pathGlow : main ? goldGlow : blueGlow;
        ctx.globalAlpha = bright ? 1 : lit ? 0.99 : route ? 0.14 : selected ? 0.35 :
            clamp(0.75+depth/950+zoom*0.045-(p.partner && zoom<1.5 ? 0.32 : 0),0.30,1);
        glow(light,x,y,main ? 62 : near ? 40 : size*7.5);
        ctx.fillStyle = ink;
        ctx.strokeStyle = ink;
        if (main) {
            ctx.lineWidth = 0.9;
            ctx.globalAlpha = 0.56;
            circle(x,y,size+4,false);
            ctx.globalAlpha = 1;
            ctx.fillStyle = '#17202a';
            circle(x,y,size,true);
            circle(x,y,size,false);
            glow(light,x,y,size*1.5);
            ctx.fillStyle = '#fff2cc';
            star(x,y,size*0.86);
        } else {
            if (p.mass>1 || p.partner || hot || near) {
                ctx.fillStyle = '#091b2c';
                ctx.lineWidth = hot || near ? 2 : 1;
                circle(x,y,size+0.8,true);
                circle(x,y,size+0.8,false);
                ctx.fillStyle = ink;
            }
            if (p.mass>4 || hot) star(x,y,size);
            else circle(x,y,hot ? Math.max(4,size) : p.partner ? size*0.52 : size*0.85,true);
        }
        if (near || hot) {
            ctx.lineWidth = 1.3;
            circle(x,y,Math.max(9,size+(route && mobile ? 3 : 7)),false);
        }
    }

    // A lit bough is wide at the fork and tapers toward the tip. Project
    // its complete 3D spine, then offset along the screen-space normals.
    function branchPath(points, base, tip, filled, offset=0) {
        const pointsLeft = [], pointsRight = [];
        ctx.beginPath();
        for (let i=0; i<points.length; i++) {
            const p = points[i], prev = points[i-1] || p, next = points[i+1] || p;
            const dx = next.x-prev.x, dy = next.y-prev.y;
            const r = (base+(tip-base)*i/(points.length-1))/Math.max(0.001,Math.hypot(dx,dy));
            const x = p.x + dy*r*offset, y = p.y-dx*r*offset;
            if (!filled) ctx.lineTo(x,y);
            else {
                pointsLeft.push([x-dy*r,y+dx*r]);
                pointsRight.push([x+dy*r,y-dx*r]);
            }
        }
        if (filled) {
            for (const [x,y] of pointsLeft) ctx.lineTo(x,y);
            for (const [x,y] of pointsRight.reverse()) ctx.lineTo(x,y);
            ctx.closePath();
            ctx.fill();
        } else ctx.stroke();
    }

    function drawBranch(branch, lens) {
        const {points,weight,partner,main,stem,uncertain,gap,edges} = branch;
        const hot = route && edges.some(e=>route.edges.has(e));
        const lit = edges.some(e=>e.a===selected || e.b===selected || e.a===hover || e.b===hover);
        if (branch.alternative && !main && !lit && !hot) return;
        const path = points.map(lens.project);
        if (path.every(p=>p.x<-20) || path.every(p=>p.x>width+20) ||
            path.every(p=>p.y<-20) || path.every(p=>p.y>height+20)) return;
        const depth = (path[0].depth+path.at(-1).depth)/2;
        const color = hot ? pathColor : main ? warm : partner ? '#daaefa' :
            lit ? '#d8faff' : colors[branch.branch] || cold;
        const strength = hot || main ? 1 : lit ? 0.95 : route ? 0.08 : selected ? 0.16 :
            clamp(0.78+depth/1800+0.04*camera.zoom,0.32,0.92);
        const magnitude = Math.sqrt(unit*camera.zoom);
        const base = Math.max(hot ? 1.8 : main ? 1.65 : lit ? 1.1 : 0.48,
            Math.sqrt(weight)*0.51*magnitude);
        const tip = stem ? base*0.8 : Math.max(hot ? 1.35 : main ? 1 : 0.36,base*0.56);
        ctx.strokeStyle = ctx.fillStyle = color;
        ctx.globalAlpha = strength;
        if (uncertain && base>1.5) {
            ctx.globalAlpha = strength*0.19;
            branchPath(path,base*1.6,tip*1.6,true);
            ctx.globalAlpha = strength*0.28;
            branchPath(path,base,tip,true);
            ctx.globalAlpha = strength;
        }
        if (partner || gap || uncertain || base<0.82) {
            if (gap) ctx.setLineDash([1,6]);
            else if (uncertain) ctx.setLineDash([5,5]);
            ctx.lineWidth = partner && !hot && !lit ? 0.85 : Math.min(2*base,main || hot || weight>10 ? 2.8 : 1.5);
            branchPath(path,base,tip,false);
            ctx.setLineDash([]);
        } else {
            ctx.globalAlpha = strength*0.10;
            branchPath(path,base*2.9,tip*2.9,true);
            ctx.globalAlpha = strength*0.68;
            branchPath(path,base,tip,true);
            ctx.strokeStyle = main ? '#ffefbe' : '#d7faff';
            ctx.lineWidth = clamp(base*0.32,0.5,1.8);
            ctx.globalAlpha = strength*0.94;
            branchPath(path,base,tip,false,0.26);
        }
    }


    function label(p, view, used, reveal=false) {
        const {x,y,perspective} = p.screen;
        const main = p.direct || p.candidate;
        const second = p.generation===2 && !p.partner;
        const priority = p===selected || active.has(p);
        const detail = camera.zoom*perspective;
        const compact = width<810 || height<585;
        const narrow = width<370;
        const short = height<510;
        if (!main && !priority && !reveal && !focus.has(p)) {
            const threshold = second && !mobile && !short ? 0.75 :
                lastGeneration<tree.generations && p.generation===lastGeneration ? 0.75 :
                p.partners.some(q=>q.direct) ? 1.13 :
                p.parents.some(q=>q.direct) ? 1.32 : p.children.length ? 1.7 : 2.55;
            if (detail<threshold || route || (selected && detail<4)) return;
        }
        const shortName = second && !main && (camera.zoom<1.22 || lastGeneration===2) && !priority;
        const name = shortName ? p.name.replace(/ Isaak$/, '') : p.name;
        const year = shortName || (short && p.candidate && mobile) || (height<365 && !priority) ? '' : years(p);
        const size = short && p.candidate && width<820 ? 13 :
            main && !route ? (short || narrow ? 15 : compact ? 17 : clamp(19+unit*4,20,26)) : priority && !mobile ? 17 : 15;
        ctx.font = size+'px Georgia, serif';
        const w = Math.ceil(ctx.measureText(name).width)+12;
        const h = year ? size+(short ? 15 : 25) : size+(short ? 5 : 10);
        const gap = main ? (compact ? 17 : 31) : 12;
        const preferLeft = p.candidate ? p===tree.candidates[1] :
            p.direct ? p.generation%2===1 : x<cx;
        const side = left => [left ? x-w-gap : x+gap, y-h/2, left ? 'left' : 'right'];
        const choices = [side(preferLeft),side(!preferLeft),[x-w/2,y+gap,'below'],[x-w/2,y-h-gap,'above']];
        const floor = mobile ? (document.body.classList.contains('open') ? view.bottom-1 : height-70) : height-17;
        const ceiling = mobile ? (short ? 55 : 92) : 37;
        if (mobile && lastGeneration===2 && p.direct) choices.unshift([x-w/2,y-h-40,'above']);
        if (shortName) {
            choices.unshift(side(p.branch===0));
            if (mobile || lastGeneration===2) choices.unshift([clamp(x-w/2,4,view.right-w-4),y-h-12,'above']);
        }
        if (p.candidate && short && !route && camera.zoom < 1.25) {
            const middle = mobile ? cx : Math.min(cx,view.controlsLeft-(width<820 ? 148 : 170));
            choices.unshift([middle+(preferLeft ? -w-5 : 5),y+13,'below']);
        }
        if (p.candidate && !short && !route && camera.zoom < 1.25) {
            const offset = mobile ? width*0.19 : 65;
            choices.unshift([clamp(x-w/2+(preferLeft ? -offset : offset),3,width-w-3),y+(mobile ? 20 : 19),'below']);
        }
        const fits = ([l,t]) => l>=3 && l+w<=view.right-3 && t>=ceiling && t+h<=floor
            && !view.blocks.some(b=>b.width && l < b.right+4 && l+w+4>b.left && t<b.bottom+6 && t+h+6>b.top)
            && !labelBoxes.some(b=> l < b.l+b.w+5 && l+w+5>b.l && t<b.t+b.h+4 && t+h+4>b.t)
            && !visible.some(q=> q!==p && (q.direct || q.candidate || active.has(q) || q===selected)
                && Math.abs(q.screen.x-l-w/2)<w/2+10 && Math.abs(q.screen.y-t-h/2)<h/2+9);
        const place = choices.find(fits);
        if (!place) return;
        const [l,t,sideName] = place;
        let button = p.label;
        if (!button) {
            p.label = button = document.createElement('button');
            button.type = 'button';
            button.textContent = name;
            button.setAttribute('aria-label',p.name+' · Generation '+p.generation);
            button.dataset.person = p.id;
            if (years(p)) {
                const date = document.createElement('small');
                date.textContent = years(p);
                button.append(date);
            }
        }
        if (button.firstChild.nodeValue!==name) button.firstChild.nodeValue = name;
        if (button.firstElementChild) button.firstElementChild.hidden = !year;
        button.className = 'label '+sideName+(main ? ' line' : '')+(priority ? ' bright' : '')+(active.has(p) ? ' traced' : '');
        button.style.cssText = 'transform:translate('+Math.round(l)+'px,'+Math.round(t)+'px);font-size:'+size+'px;width:'+w+'px;height:'+h+'px';
        if (!button.parentNode) labels.append(button);
        labelBoxes.push({p,l,t,w,h});
        used.add(button);
    }

    function draw() {
        const view = viewport();
        view.blocks = controls.map(c=>c.getBoundingClientRect());
        view.controlsLeft = document.querySelector('.controls').getBoundingClientRect().left;
        if (document.querySelector('#generations').open) view.blocks.push(document.querySelector('.generationPicker').getBoundingClientRect());
        const lens = projection(camera,view);
        ctx.resetTransform();
        ctx.globalAlpha = 1;
        ctx.drawImage(background,0,0);
        ctx.scale(ratio,ratio);
        visible = [];
        const radius = Math.min(width,height)*0.48;
        for (const p of tree.people) {
            const s = p.screen = lens.project(p.pos);
            if (p.generation>lastGeneration) continue;
            if (s.x<-45 || s.x>width+45 || s.y<-45 || s.y>height+45) continue;
            visible.push(p);
            s.rank = p===selected ? 120 : active.has(p) ? 100 : p.direct || p.candidate ? 90 :
                (focus.has(p) ? 50 : 0) + (p.generation===2 && !p.partner ? 16 : 0) + (p.children.length ? 4 : 0)
                - Math.hypot(s.x-cx,s.y-cy)/radius + s.perspective;
        }
        ctx.lineCap = 'round';
        const ordered = tree.branches.slice().sort((a,b)=>a.parent.screen.depth-b.parent.screen.depth);
        for (const branch of ordered) {
            const level = branch.child?.generation ?? branch.level;
            if (level<=lastGeneration) drawBranch(branch,lens);
        }
        visible.sort((a,b)=>b.screen.rank-a.screen.rank);
        for (let i=visible.length-1;i>=0;i--) drawNode(visible[i]);
        labelBoxes = [];
        const used = new Set();
        for (const p of visible) {
            label(p,view,used);
            if (used.size>(mobile ? 18 : 43)) break;
        }
        // A hover must never displace the button under the pointer.
        if (hover && visible.includes(hover) && !used.has(hover.label)) label(hover,view,used,true);
        for (const old of Array.from(labels.children)) if (!used.has(old)) old.remove();
        const top = tree.candidates[0].screen.y;
        fork.hidden = !!route || !!selected || camera.zoom>1.16 || Math.abs(camera.yaw)>0.01 ||
            Math.abs(camera.pitch)>0.01 || height<510 || top>height-106 || top<110 || Math.abs(camera.x)>5;
        fork.style.top = (top+(mobile ? 66 : 72))+'px';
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
            camera.yaw %= turn;
            if (Math.abs(camera.yaw)>Math.PI) camera.yaw -= Math.sign(camera.yaw)*turn;
            animation = {start:performance.now(),duration:630,from:{...camera},to};
        }
        request();
    }
    function focusOn(p, animate=true) {
        selected = p;
        focus = new Set(p ? p.edges.map(e=>e.person) : []);
        active.clear();
        route = null;
        if (p) fly({...initial,...p.pos,zoom:mobile ? 3.1 : 2.54},animate);
        else request();
    }
    function fitRoute(animate=true) {
        const {top,bottom,right} = viewport();
        const x = Array.from(active,p=>p.pos.x);
        const y = Array.from(active,p=>p.pos.y);
        const middle = values => (Math.min(...values)+Math.max(...values))/2;
        const range = values => Math.max(...values)-Math.min(...values);
        const zoom = Math.min((right-95)/(range(x)*spread+1),(bottom-top-50)/(range(y)+1))*0.86/unit;
        fly({...initial,x:middle(x),y:middle(y),zoom:clamp(zoom,0.15,3.4)},animate);
    }
    function trace(people,edges, animate=true) {
        selected = null;
        focus.clear();
        active = new Set(people);
        route = {edges:new Set(edges)};
        fitRoute(animate);
    }
    function pick(x,y) {
        const box = labelBoxes.find(b=>x>=b.l && x<=b.l+b.w && y>=b.t && y<=b.t+b.h);
        if (box) return box.p;
        let limit = mobile ? 22 : 14, best = null;
        for (const p of visible) {
            const distance = Math.hypot(x-p.screen.x,y-p.screen.y) - (p.direct || p.candidate ? 7 : 0);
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
            camera.pitch = clamp(camera.pitch-dy*0.006,-1.42,1.42);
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
            drag(dx,dy,rotating || e.shiftKey || !!(e.buttons&2));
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
            drag(...dirs[e.key],rotating || e.shiftKey);
        }
    });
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
        limit(generation) {lastGeneration=generation; request();},
        rotate(value) {rotating=value; element.classList.toggle('rotating',value);},
        reset() {
            focusOn(null);
            // Reframe a short tree without rearranging any branches.
            if (lastGeneration<6) {
                const top = Math.min(...tree.people.filter(p=>p.generation<=lastGeneration).map(p=>p.pos.y));
                fly({...initial,y:top/2+(mobile ? 51 : 20)/unit,zoom:lastGeneration===1 ? 1.6 : 1});
            } else fly(initial);
        },
        destroy() {events.abort(); cancelAnimationFrame(frame);}
    };
}
