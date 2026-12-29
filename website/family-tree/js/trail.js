import {turn} from './layout.js';
import {halo} from './sky.js';

// The path from the root uses one physical branch per fork, including the
// portions shared by several siblings. Walk back down a spouse’s
// branch when the next stop is their parent.
export function routePoints(tree,steps) {
    return steps.flatMap(({edge,person})=>{
        const points=tree.branches
            .filter(b=>b.partner ? b.edges[0]===edge : b.edges.includes(edge))
            .flatMap(b=>b.points);
        return person===edge.a ? points.reverse() : points;
    });
}

// Keep the pulse on its own transparent layer. The renderer and the label
// layout sleep while the pulse travels. Stop after two passes.
export function energy(canvas) {
    const ctx=canvas.getContext('2d');
    const light=halo('#77fff2');
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let frame, start, points, total;
    function clear() {
        cancelAnimationFrame(frame);
        frame=null;
        ctx.clearRect(0,0,canvas.width,canvas.height);
    }
    function position(t) {
        const distance=t*total;
        let i=1;
        while (i<points.length-1 && points[i].d<distance) i++;
        const a=points[i-1], b=points[i];
        const k=(distance-a.d)/Math.max(0.001,b.d-a.d);
        return {x:a.x+k*(b.x-a.x),y:a.y+k*(b.y-a.y),visible:a.visible && b.visible};
    }
    function pulse(now) {
        ctx.clearRect(0,0,canvas.width,canvas.height);
        if (!total || now-start>=4800 || reduced.matches) return;
        const t=((now-start)%2400)/2050;
        if (t>=0 && t<1) {
            const head=position(t);
            if (!head.visible) {
                frame=requestAnimationFrame(pulse);
                return;
            }
            ctx.globalAlpha=Math.min(1,t*20,(1-t)*16);
            ctx.drawImage(light,head.x-24,head.y-24,48,48);
            ctx.fillStyle='#effffd';
            ctx.beginPath();
            ctx.arc(head.x,head.y,3,0,turn);
            ctx.fill();
            ctx.strokeStyle='#bcfff6';
            ctx.lineWidth=3;
            ctx.beginPath();
            ctx.moveTo(head.x,head.y);
            for (let j=1;j<=14;j++) {
                const tail=position(Math.max(0,t-j*0.005));
                if (!tail.visible) break;
                ctx.lineTo(tail.x,tail.y);
                ctx.globalAlpha*=0.85;
                ctx.stroke();
                ctx.beginPath();
                ctx.moveTo(tail.x,tail.y);
            }
        }
        frame=requestAnimationFrame(pulse);
    }
    return {
        clear,
        project(path,lens,ratio,litPoints) {
            ctx.setTransform(ratio,0,0,ratio,0,0);
            total=0;
            points=path.map(lens.project);
            for (const [i,p] of points.entries()) {
                p.visible=litPoints.has(path[i]);
                // A stretch out of sight can run far off screen up close.
                // Keep the pulse from spending its whole journey there.
                if (i) {
                    const step=Math.hypot(p.x-points[i-1].x,p.y-points[i-1].y);
                    total+=p.visible && points[i-1].visible ? step : Math.min(step,60);
                }
                p.d=total;
            }
        },
        play() {
            clear();
            if (reduced.matches) return;
            start=performance.now()+65;
            frame=requestAnimationFrame(pulse);
        }
    };
}
