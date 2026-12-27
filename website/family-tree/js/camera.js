import {clamp,projection,reachAt,tiltAt,nearness,angleDelta} from './layout.js';

// Every movement takes a camera and returns the next one. The view gives the
// center and scale of the usable part of the screen.
export const closest=12, farthest=0.7;

// Face the depth of another point without changing the picture. The eye and
// its lens stay put, so choosing a new subject never makes the view jump.
export function refocus(camera,view,point) {
    const lens=projection(camera,view);
    const k=Math.max(1,lens.range(point))/lens.reach;
    const {eye}=lens;
    const next={...camera,x:eye.x+(camera.x-eye.x)*k,y:eye.y+(camera.y-eye.y)*k,z:eye.z+(camera.z-eye.z)*k,
        zoom:camera.zoom/k};
    next.stretch=lens.reach*k/reachAt(next.zoom);
    next.lean=(eye.y-camera.y)/lens.reach-tiltAt(next.zoom,next.y);
    return next;
}

// Slide the camera until a point at the depth it faces sits under a pixel.
export function place(camera,view,point,x,y) {
    const scale=view.unit*camera.zoom, c=Math.cos(camera.yaw), s=Math.sin(camera.yaw);
    const side=(x-view.cx)/(scale*(view.radial ?? 1));
    return {...camera,x:point.x-side*c,y:point.y+(y-view.cy)/scale,z:point.z+side*s};
}

// Walk toward or away from a point, keeping it under the same pixel. On the
// way back out the view drifts to the center of home, the whole tree or the
// family in focus, and arrives there as its zoom does.
export function approach(camera,view,{point,x,y},factor,home) {
    const start=refocus(camera,view,point);
    const zoom=clamp(start.zoom*factor,Math.min(start.zoom,farthest*home.zoom),Math.max(start.zoom,closest));
    const k=zoom/start.zoom, settle=Math.min(k,1/k);
    const next=place({...start,zoom,stretch:start.stretch**settle,lean:start.lean*settle},view,point,x,y);
    if (factor>=1) return next;
    const away=z=>Math.max(0,1-(home.zoom/z)**1.6);
    const before=away(start.zoom);
    // Below home nothing is left to hold on to. Gather in gradually from
    // there, even once the zoom has reached its limit.
    const past=!away(zoom), keep=Math.max(before && away(zoom)/before,factor**8);
    for (const key of ['x','y','z']) next[key]=home[key]+((past ? start : next)[key]-home[key])*keep;
    next.stretch**=keep;
    next.lean*=keep;
    return next;
}

// Swing around an upright line through a point, which keeps its place.
export function orbit(camera,point,angle) {
    const c=Math.cos(angle), s=Math.sin(angle), x=camera.x-point.x, z=camera.z-point.z;
    return {...camera,x:point.x+x*c+z*s,z:point.z+z*c-x*s,yaw:camera.yaw+angle};
}

// Turning the whole tree is about its trunk. Close to a subject it is about
// that subject, with a blend of the two in between.
export function hub(camera,view,home,subject) {
    const near=nearness(projection(camera,view).reach,reachAt(home.zoom));
    return {x:home.x+(subject.x-home.x)*near,z:home.z+(subject.z-home.z)*near};
}

// Keep part of the tree in reach while panning, but never pull back a view
// that some other movement has already taken further out.
export function rein(camera,previous) {
    const c=Math.cos(camera.yaw), s=Math.sin(camera.yaw);
    const across=p=>p.x*c-p.z*s, side=across(camera);
    const limit=Math.max(820,Math.abs(across(previous)));
    const shift=clamp(side,-limit,limit)-side;
    return {...camera,x:camera.x+shift*c,z:camera.z-shift*s,
        y:clamp(camera.y,Math.min(0,previous.y),Math.max(980,previous.y))};
}

// Fly between two views. A long way across the tree goes around the outside:
// step back, turn, then move in.
export function flight(from,to,view) {
    const radial=view.radial ?? 1;
    const turned=Math.abs(angleDelta(to.yaw,from.yaw));
    const far=Math.hypot((to.x-from.x)*radial,to.y-from.y,(to.z-from.z)*radial);
    const middle=Math.log(from.zoom*to.zoom)/2;
    const size=Math.min(view.right,view.bottom-view.top);
    const room=Math.min(size/(far*view.unit+1),turned>0.6 ? 1.3 : Infinity);
    const back=Math.max(0,middle-Math.log(Math.max(0.3,room)));
    const mix=(a,b,t)=>a+(b-a)*t;
    const ease=t=>t*t*(3-2*t);
    return t=>{
        if (t>=1) return {...to};
        const u=ease(t), next={};
        for (const key of ['x','y','z','lean']) next[key]=mix(from[key],to[key],u);
        next.yaw=mix(from.yaw,to.yaw,ease(Math.min(1,t*1.22)));
        next.zoom=Math.exp(mix(Math.log(from.zoom),Math.log(to.zoom),u)-back*4*u*(1-u));
        next.stretch=Math.exp(mix(Math.log(from.stretch),Math.log(to.stretch),u));
        return next;
    };
}
