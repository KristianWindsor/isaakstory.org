import {clamp} from './layout.js';

// Decide which names are up and where each one sits. A name keeps its spot
// beside its pin until something gets in the way. New names wait for a pause
// or a longer stretch of movement and need more room than the ones in place.
// Those two margins stop a tiny turn from switching anything back and forth.
const fadeTime=180;     // ms
const pause=140;        // ms without movement before the view counts as settled
const stretch=36;       // average px the pins move between reviews
const fast=0.6;         // px/ms, beyond which only landmarks arrive
const outrank=6;        // lead in rank needed to take the place of another name

// From the pin to the top left corner of a name. The first word is the
// side, which also sets the text alignment.
const spots={
    left:(w,h)=>[-w-11,-h/2],
    right:(w,h)=>[11,-h/2],
    above:(w,h)=>[-w/2,-h-11],
    below:(w,h)=>[-w/2,11],
    'left up':(w,h)=>[-w-11,-h*0.95],
    'right up':(w,h)=>[11,-h*0.95],
    'left down':(w,h)=>[-w-11,-h*0.05],
    'right down':(w,h)=>[11,-h*0.05],
    'left high':(w,h)=>[-w-11,-h*1.5-8],
    'right high':(w,h)=>[11,-h*1.5-8],
    'left low':(w,h)=>[-w-11,h/2+8],
    'right low':(w,h)=>[11,h/2+8]
};

function boxAt(plate,spot,view) {
    const {x,y}=plate.p.screen, {w,h}=plate.text;
    const [side,fitted]=spot.split(' ');
    const [dx,dy]=(spots[spot] || spots[side])(w,h);
    // A fitted name slides along its pin to stay on a narrow screen.
    return {l:fitted==='fitted' ? clamp(x+dx,8,view.right-w-8) : x+dx,t:y+dy,w,h};
}

// Gaps are positive for the space a new name needs and negative for the
// slight overlap of the empty padding that a name already up may keep.
const apart=(a,b,dx,dy)=>a.l>=b.l+b.w+dx || b.l>=a.l+a.w+dx || a.t>=b.t+b.h+dy || b.t>=a.t+a.h+dy;
const over=({x,y},b,gap)=>Math.abs(x-b.l-b.w/2)<b.w/2+gap && Math.abs(y-b.t-b.h/2)<b.h/2+gap;

// rules describe people in the current scene:
//   standing(p)     3 for the person in the middle of a family view, 2 on the
//                   selected path, 1 in the close family, otherwise 0
//   landmark(p)     worth naming even while the tree spins past
//   admits(p,up)    whether p is named at this zoom, with some slack if already up
//   clear(p)        nothing solid close to the line of sight
//   text(p,dated)   {w,h,...} for the words to show, with more spots to try if
//                   roomy, above first if crown, beside if a marked path runs through
export function nameplates(rules) {
    const plates=new Map();
    let key, previous=new Map(), reviewed=new Map();
    let clock=0, movedAt=-Infinity, reviewedAt=-Infinity, speed=0, settled=false, fresh=true, busy=false;

    const drift=(people,from)=>{
        let sum=0, n=0;
        for (const p of people) {
            const q=from.get(p);
            if (!q) continue;
            sum+=Math.hypot(p.screen.x-q.x,p.screen.y-q.y);
            n++;
        }
        return n ? sum/n : 0;
    };
    const positions=people=>new Map(people.map(p=>[p,{x:p.screen.x,y:p.screen.y}]));

    function arrange(people,view,{now,limit,held,stage,still=false}) {
        const elapsed=clamp(now-clock,0,100);
        clock=now;
        const step=drift(people,previous);
        speed=elapsed ? 0.6*speed+0.4*step/elapsed : speed;
        if (step>0.02) {
            movedAt=now;
            settled=false;
        }
        previous=positions(people);
        const changed=stage.length!==key?.length || stage.some((value,i)=>value!==key[i]);
        key=stage;
        const resting=fresh || now-movedAt>=pause;

        const present=new Set(people);
        // A pin facing away has no name to hold on to, only a dot.
        held=new Set([...held].filter(p=>present.has(p) && p.screen.label>=0.08));
        const rank=plate=>held.has(plate.p) ? 1000 : plate.p.screen.rank;
        const pins=people.filter(p=>p.screen.pin>0.1);
        const up=()=>[...plates.values()].filter(plate=>plate.up);

        // Pins that a name must leave clear. A small pin without a name is
        // worth avoiding too, but it cannot push a name away in mid-turn.
        const firm=q=>plates.get(q)?.up || rules.standing(q)>0 || rules.landmark(q);
        const covered=(plate,box,gap)=>pins.filter(q=>q!==plate.p && !firm(q) && over(q.screen,box,gap)).length;
        function obstructed(plate,box,others,named,staying,family=true) {
            const gap=staying ? -3 : 5;
            const edge=staying ? 0 : 5;
            return box.l<edge || box.l+box.w>view.right-edge || box.t<4+edge || box.t+box.h>view.floor ||
                view.blocks.some(b=>b.width && !apart(box,{l:b.left,t:b.top,w:b.right-b.left,h:b.bottom-b.top},gap,gap)) ||
                others.some(other=>!apart(box,other.box,gap,staying ? gap : 4)) ||
                pins.some(q=>q!==plate.p && over(q.screen,box,staying ? -3 : 6) && (named.has(q) ||
                    rules.standing(q)>(rules.standing(plate.p)>2 && !family ? 2 : 1) || (family && (rules.standing(q) || rules.landmark(q)))));
        }
        function choices(plate) {
            const {crown}=plate.text;
            // Several relatives on a selected path can share one row on a phone.
            const roomy=plate.text.roomy || rules.standing(plate.p)>1;
            const sides=plate.p.screen.x<view.cx ? ['left','right'] : ['right','left'];
            const list=[...sides,'above','below',...sides.map(s=>s+' up'),...sides.map(s=>s+' down')];
            if (crown) list.unshift('above fitted');
            if (roomy || plate.up) list.push(...sides.map(s=>s+' high'),...sides.map(s=>s+' low'));
            if (roomy) list.push('below fitted','above fitted');
            // Return to a familiar spot first.
            return plate.known ? [plate.spot,...list.filter(s=>s!==plate.spot)] : list;
        }
        // The free spot that covers the fewest unrelated pins. Limbs run up and
        // down, so a name beside its pin leaves more of them showing.
        function search(plate,others,most=Infinity) {
            const upright=plate.text.through ? 1.5 : 0.5;
            const named=new Set(others.map(other=>other.p));
            let best=null, least=Infinity;
            for (const family of rules.standing(plate.p)>1 || held.has(plate.p) ? [true,false] : [true]) {
                for (const spot of choices(plate)) {
                    const box=boxAt(plate,spot,view);
                    if (obstructed(plate,box,others,named,false,family)) continue;
                    const count=covered(plate,box,3);
                    // A name already up takes the shortest way out of trouble. The
                    // selected path stays compact so that all of it can be named.
                    const cost=(rules.standing(plate.p)>1 ? 0 : count)+(/above|below/.test(spot) ? upright : / (high|low)/.test(spot) ? 0.6 : / /.test(spot) ? 0.3 : 0)-
                        (spot===plate.spot && plate.known ? 0.4 : 0)+
                        (plate.up ? Math.hypot(box.l-plate.box.l,box.t-plate.box.t)/60 : 0);
                    if (count<=most && cost<least) {
                        best={spot,box};
                        least=cost;
                    }
                }
                if (best) break;
            }
            return best;
        }
        function settle(plate,{spot,box}) {
            if (!plate.alpha || still) plate.slide=null;
            else if (spot!==plate.spot) {
                // Glide from wherever the name is now, even if it was fading.
                const {x,y}=slide(plate,now);
                plate.slide={x:plate.box.l+x-box.l,y:plate.box.t+y-box.t,since:now};
            }
            plate.up=plate.known=true;
            plate.spot=spot;
            plate.box=box;
        }

        // First keep every name that still works where it is. Only those that
        // no longer do have to move, so one collision stays local.
        const kept=[], loose=[];
        for (const plate of up()) {
            const {p}=plate;
            if (!present.has(p) || (!held.has(p) && !rules.admits(p,true))) plate.up=false;
            else plate.text=rules.text(p,plate.dated);
        }
        const named=new Set(up().map(plate=>plate.p));
        for (const plate of up().sort((a,b)=>rank(b)-rank(a))) {
            const box=boxAt(plate,plate.spot,view);
            if (obstructed(plate,box,kept,named,true)) loose.push(plate);
            else {
                plate.box=box;
                kept.push(plate);
            }
        }
        // Take a free spot, or one held by names that matter much less.
        function place(plate,most=Infinity) {
            const {p}=plate;
            // Others make way for a held name, but hovering over a dot moves nobody.
            const bid=plate.up ? rank(plate) : p.screen.rank;
            const loyal=other=>held.has(other.p) || bid<other.p.screen.rank+outrank;
            const buried=kept.filter(other=>over(p.screen,other.box,2));
            let found=buried.length ? null : search(plate,kept,most), losers=[];
            if (!found && !buried.some(loyal)) {
                found=search(plate,kept.filter(loyal),most);
                if (found) losers=kept.filter(other=>buried.includes(other) || !apart(found.box,other.box,5,4) ||
                    over(other.p.screen,found.box,6));
            }
            if (found && !plate.up && !losers.length && kept.length>=limit && !rules.standing(p) && !held.has(p)) {
                const least=kept.reduce((a,b)=>rank(b)<rank(a) ? b : a);
                if (loyal(least)) found=null;
                else losers=[least];
            }
            // On a crowded path, one neighbor steps aside for the next name.
            if (!found && rules.standing(p)>1) for (const other of kept) {
                const rest=kept.filter(q=>q!==other);
                const mine=!rest.some(q=>over(p.screen,q.box,2)) && search(plate,rest);
                const theirs=mine && !over(other.p.screen,mine.box,6) && search(other,[...rest,{p,box:mine.box}]);
                if (!theirs || over(p.screen,theirs.box,6)) continue;
                settle(other,theirs);
                found=mine;
                break;
            }
            if (!found) {
                plate.up=false;
                return false;
            }
            for (const other of losers) kept.splice(kept.indexOf(other),1);
            settle(plate,found);
            kept.push(plate);
            for (const other of losers) {
                if (kept.length<limit) place(other);
                else other.up=false;
            }
            return true;
        }
        for (const plate of loose) place(plate);
        while (kept.length>limit*1.2+1) {
            const least=kept.filter(q=>!held.has(q.p) && !rules.standing(q.p)).sort((a,b)=>rank(a)-rank(b))[0];
            if (!least) break;
            least.up=false;
            kept.splice(kept.indexOf(least),1);
        }

        function admit(p,most) {
            let plate=plates.get(p);
            if (!plate) plates.set(p,plate={p,alpha:0,up:false});
            const namesakes=kept.filter(other=>other.p.name===p.name);
            plate.dated=namesakes.length>0;
            plate.text=rules.text(p,plate.dated);
            if (!place(plate,most)) return false;
            for (const other of namesakes) if (!other.dated && other.up) date(other);
            return true;
        }
        // Add the dates to a name already up, if there is room for them.
        function date(plate) {
            const {text}=plate;
            const others=kept.filter(other=>other!==plate);
            plate.text=rules.text(plate.p,true);
            const box=boxAt(plate,plate.spot,view);
            const spot=obstructed(plate,box,others,new Set(others.map(other=>other.p)),true) ?
                search(plate,others) : {spot:plate.spot,box};
            if (spot) {
                plate.dated=true;
                settle(plate,spot);
            } else plate.text=text;
        }
        // Names already seen since the last flight go before others of similar rank.
        const claim=p=>p.screen.rank+(plates.get(p)?.known ? outrank : 0);
        // In mid-turn, people on the main lines and in the selected family can
        // return as soon as their pins are clear. Everyone else waits.
        function review(room,everyone=true) {
            let count=0;
            if (resting) {
                for (const plate of kept) {
                    const hidden=covered(plate,plate.box,-3);
                    const better=hidden && !held.has(plate.p) && search(plate,kept.filter(q=>q!==plate),hidden-1);
                    if (!better) continue;
                    settle(plate,better);
                    count++;
                }
            }
            const waiting=people.filter(p=>!plates.get(p)?.up && (held.has(p) || (rules.admits(p,false) &&
                p.screen.label>(rules.standing(p) ? 0.08 : 0.35) && (everyone || rules.standing(p) || rules.landmark(p)))))
                .sort((a,b)=>claim(b)-claim(a));
            for (const p of waiting) {
                if (count>=room) break;
                const wanted=rules.standing(p) || held.has(p);
                if (!wanted && !rules.clear(p)) continue;
                if (admit(p,wanted || rules.landmark(p) ? Infinity : 0)) count++;
            }
            return count;
        }
        if (fresh) {
            kept.length=0;
            for (const plate of plates.values()) plate.up=plate.known=plate.dated=false;
        }
        if (resting && !settled || changed || fresh) {
            // Repeat until nothing changes, so the next small nudge starts
            // from an arrangement that is already complete.
            for (let i=0;i<4 && review(Infinity);i++);
            settled=resting;
            fresh=false;
            reviewed=previous;
            reviewedAt=now;
        } else if (now-reviewedAt>fadeTime) {
            const far=drift(people,reviewed)>stretch;
            review(3,far && speed<fast);
            if (far) reviewed=previous;
            reviewedAt=now;
        } else {
            for (const p of held) if (!plates.get(p)?.up) admit(p,Infinity);
        }

        // The first frame after a rest starts a fade instead of jumping ahead.
        const fade=(busy ? elapsed : Math.min(elapsed,16))/fadeTime;
        busy=false;
        const list=[];
        for (const plate of plates.values()) {
            const goal=plate.up ? 1 : 0;
            plate.alpha=still ? goal : clamp(plate.alpha+(goal ? fade : -fade),0,1);
            if (!plate.up && !plate.alpha) continue;
            if (!plate.up) plate.box=boxAt(plate,plate.spot,view);
            const {x,y,moving}=slide(plate,now);
            busy ||= moving || plate.alpha!==goal;
            list.push({p:plate.p,l:plate.box.l+x,t:plate.box.t+y,w:plate.box.w,h:plate.box.h,
                spot:plate.spot,text:plate.text,alpha:plate.alpha,up:plate.up});
        }
        return {list,busy,wait:settled ? null : Math.max(0,pause-(now-movedAt))};
    }
    function slide(plate,now) {
        const {slide:from}=plate;
        const t=from ? clamp((now-from.since)/fadeTime,0,1) : 1;
        if (t===1) return {x:0,y:0,moving:false};
        const rest=1-t*t*(3-2*t);
        return {x:from.x*rest,y:from.y*rest,moving:true};
    }
    return {
        arrange,
        up:p=>!fresh && !!plates.get(p)?.up,
        // Start over at the end of a flight, so a view that a reader returns
        // to with a button always has its names in the same places.
        refresh() {fresh=true;}
    };
}
