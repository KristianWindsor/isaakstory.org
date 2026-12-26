import {clamp, layout, projection} from './layout.js';
import {sky, halo} from './sky.js';
import {years} from './family.js';

const initial = {x:0, y:300, z:0, yaw:0, pitch:0, zoom:1};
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
    let animation, frame, selected, hover, route, active = new Set(), focus = new Set();
    let labelBoxes = [], visible = [], rotating = false;

    function viewport() {
        const panel = document.querySelector('#panel');
        const bounds = panel.getBoundingClientRect();
        const right = mobile || !bounds.width ? width : bounds.left;
        const top = height<510 ? 57 : mobile ? (bounds.height ? 98 : 136) : 90;
        const bottom = mobile && bounds.height ? bounds.top : height - (height<510 ? (mobile ? 80 : 61) : mobile ? 100 : 90);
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
        unit = height<510 ? Math.max(0.21,(height-183)/600) :
            clamp((height-(mobile ? 334 : 272))/600,0.285,1.6);
        spread = clamp(width/(1510*unit),0.41,1.33);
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

    function drawNode(p) {
        const {x,y,perspective,depth} = p.screen;
        const main = p.direct || p.candidate;
        const hot = active.has(p), lit = focus.has(p);
        const near = p === hover || p === selected;
        const radius = main ? clamp(15*unit,10,19)*(p.candidate ? 0.78 : 1)*(route && mobile ? 0.62 : 1)
            : clamp((p.children.length ? 3.3 : 1.9)*perspective*Math.sqrt(unit*camera.zoom),1.3,8);
        const bright = main || hot || near;
        const ink = hot ? pathColor : main ? warm : cold;
        const light = hot ? pathGlow : main ? goldGlow : blueGlow;
        ctx.globalAlpha = bright ? 1 : lit ? 0.94 : route ? 0.13 : selected ? 0.29
            : clamp((0.46+depth/1400+camera.zoom*0.042)*(p.children.length ? 1.22 : 1),0.14,0.88);
        if (main || near || hot || lit || radius>1.5) glow(light,x,y,main ? 65 : near ? 40 : radius*6);
        ctx.fillStyle = ink;
        ctx.strokeStyle = ink;
        if (main) {
            ctx.lineWidth = 1;
            ctx.globalAlpha = 0.48;
            circle(x,y,radius+4,false);
            ctx.globalAlpha = 1;
            ctx.fillStyle = '#17202a';
            circle(x,y,radius,true);
            circle(x,y,radius,false);
            glow(light,x,y,radius*1.28);
            ctx.fillStyle = '#fff2cc';
            star(x,y,radius*0.77);
        } else {
            ctx.fillStyle = bright || lit ? '#ecffff' : ink;
            circle(x,y,hot ? Math.max(5,radius) : radius,true);
            if (!p.private && p.children.length>2) {
                ctx.lineWidth = 0.7;
                circle(x,y,radius+3,false);
            }
        }
        if (near || hot) {
            ctx.lineWidth = 1.4;
            circle(x,y,Math.max(10,radius+(route && mobile ? 3 : 8)),false);
        }
    }

    function drawEdge(e) {
        const {a,b} = e;
        const p = a.screen, q = b.screen;
        if (Math.min(p.x,q.x)>width+60 || Math.max(p.x,q.x)<-60 ||
            Math.min(p.y,q.y)>height+60 || Math.max(p.y,q.y)<-60) return;
        const hot = route?.edges.has(e);
        const lit = (a===selected || b===selected || a===hover || b===hover);
        const direct = e.direct;
        const dx = q.x-p.x, dy = q.y-p.y;
        ctx.globalAlpha = hot || direct ? 0.97 : lit ? 0.87 : route ? 0.045 : selected ? 0.092 :
            clamp(0.185+(p.depth+q.depth)/4400 + Math.min(camera.zoom,5)*0.03,0.045,0.51);
        ctx.lineWidth = hot ? 2.6 : direct || lit ? 1.55 : 0.9;
        ctx.strokeStyle = hot ? pathColor : direct ? warm :
            e.kind === 'partner' ? '#c5afed' : lit ? '#bcf5ff' : '#72c4df';
        if (e.status === 'possible') ctx.setLineDash([4,5]);
        ctx.beginPath();
        ctx.moveTo(p.x,p.y);
        if (direct || e.kind === 'partner') ctx.lineTo(q.x,q.y);
        else if (Math.abs(dx)>Math.abs(dy)) {
            ctx.bezierCurveTo(p.x+dx*0.4,p.y+dy*0.08,q.x-dx*0.26,q.y-dy*0.02,q.x,q.y);
        } else {
            ctx.bezierCurveTo(p.x+dx*0.05,p.y+dy*0.5,q.x-dx*0.08,q.y-dy*0.33,q.x,q.y);
        }
        ctx.stroke();
        ctx.setLineDash([]);
    }

    function label(p, view, used, reveal=false) {
        const {x,y,perspective} = p.screen;
        const main = p.direct || p.candidate;
        const priority = p===selected || active.has(p);
        const detail = camera.zoom*perspective;
        const compact = width<810 || height<585;
        const narrow = width<370;
        const short = height<510;
        if (!main && !priority && !reveal && !focus.has(p)) {
            const threshold = p.private ? 6 : p.partners.some(q=>q.direct) ? 1.13 :
                p.parents.some(q=>q.direct) ? 1.32 : p.children.length ? 1.7 : 2.55;
            if (detail<threshold || route || (selected && detail<4)) return;
        }
        const year = height<365 && !priority ? '' : years(p);
        const size = main && !route ? (short || narrow ? 15 : compact ? 17 : clamp(19+unit*4,20,26)) : priority && !mobile ? 17 : 15;
        ctx.font = size+'px Georgia, serif';
        const w = Math.ceil(ctx.measureText(p.name).width)+12;
        const h = year ? size+(short ? 15 : 25) : size+(short ? 5 : 10);
        const gap = main ? (compact ? 17 : 31) : 12;
        const preferLeft = p.candidate ? p===tree.candidates[1] :
            p.direct ? p.generation%2===1 : x<cx;
        const side = left => [left ? x-w-gap : x+gap, y-h/2, left ? 'left' : 'right'];
        const choices = [side(preferLeft),side(!preferLeft),[x-w/2,y+gap,'below'],[x-w/2,y-h-gap,'above']];
        const floor = mobile ? view.bottom-1 : height-41;
        const ceiling = mobile ? (short ? 55 : 92) : 37;
        if (p.candidate && mobile && !short && camera.zoom < 1.25) {
            choices.unshift([clamp(x-w/2+(preferLeft ? -width*0.192 : width*0.192),3,width-w-3),y-h-14,'above']);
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
            button.textContent = p.name;
            button.dataset.person = p.id;
            if (years(p)) {
                const date = document.createElement('small');
                date.textContent = years(p);
                button.append(date);
            }
        }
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
        const lens = projection(camera,view);
        ctx.resetTransform();
        ctx.globalAlpha = 1;
        ctx.drawImage(background,0,0);
        ctx.scale(ratio,ratio);
        visible = [];
        const radius = Math.min(width,height)*0.48;
        for (const p of tree.people) {
            const s = p.screen = lens.project(p.pos);
            if (s.x<-45 || s.x>width+45 || s.y<-45 || s.y>height+45) continue;
            visible.push(p);
            s.rank = p===selected ? 120 : active.has(p) ? 100 : p.direct || p.candidate ? 90 :
                (focus.has(p) ? 50 : 0) + (p.private ? -8 : 0) + (p.children.length ? 4 : 0)
                - Math.hypot(s.x-cx,s.y-cy)/radius + s.perspective;
        }
        ctx.lineCap = 'round';
        const foreground = [];
        for (const edge of tree.edges) {
            if (edge.direct || edge.a===selected || edge.b===selected || route?.edges.has(edge)) foreground.push(edge);
            else drawEdge(edge);
        }
        foreground.forEach(drawEdge);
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
            Math.abs(camera.pitch)>0.01 || height<510 || Math.abs(top-(cy-300*unit))>6 || Math.abs(camera.x)>5;
        fork.style.top = (top-(mobile ? 77 : 56))+'px';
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
        camera.zoom = clamp(before*factor,0.15,16);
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
        const to = {...target,zoom:clamp(target.zoom*factor,0.15,16)};
        hover = null;
        if (reduceMotion.matches) zoom(factor);
        else {
            animation = {start:performance.now(),duration:240,from:{...camera},to,button:true};
            request();
        }
    }
    return {focusOn, trace, zoom:zoomButton, redraw:request,
        rotate(value) {rotating=value; element.classList.toggle('rotating',value);},
        reset() {focusOn(null); fly(initial);},
        destroy() {events.abort(); cancelAnimationFrame(frame);}
    };
}
