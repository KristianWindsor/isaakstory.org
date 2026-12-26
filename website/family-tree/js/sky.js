function randomSequence(seed) {
    return () => {
        seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
        return seed / 4294967296;
    };
}

// Paint the deep field once per resize. Only the nearby stars and the family
// move with the camera. The background never adds relationship lines.
export function sky(width, height, ratio) {
    const canvas = document.createElement('canvas');
    canvas.width = width*ratio;
    canvas.height = height*ratio;
    const ctx = canvas.getContext('2d');
    ctx.scale(ratio,ratio);
    const rand = randomSequence(53);
    ctx.fillStyle = '#060d16';
    ctx.fillRect(0,0,width,height);
    function cloud(x,y,r,color) {
        const glow = ctx.createRadialGradient(x,y,0,x,y,r);
        glow.addColorStop(0,color);
        glow.addColorStop(1,'transparent');
        ctx.fillStyle = glow;
        ctx.fillRect(x-r,y-r,r*2,r*2);
    }
    const size = Math.max(width,height);
    ctx.globalCompositeOperation = 'lighter';
    cloud(width*0.23,height*0.44,size*0.45,'#0c2532');
    cloud(width*0.89,height*0.59,size*0.43,'#0a2533');
    cloud(width*0.5,height*0.52,height*0.54,'#0e1018');
    for (let i=0;i<270;i++) {
        const x = rand(), y = 0.60+0.21*Math.sin(x*8+2)+(rand()+rand()-1)*0.37;
        cloud(x*width,y*height,(0.013+0.12*rand())*size, i%3 ? '#07333614' : '#1628481e');
    }
    for (let i=0;i<width*height/390;i++) {
        const x = rand()*width, y = rand()*height;
        const intensity = Math.pow(rand(),5);
        ctx.fillStyle = i%6 ? '#9ce1ed' : '#ecce99';
        ctx.globalAlpha = 0.12 + intensity*0.47;
        ctx.beginPath();
        ctx.arc(x,y,0.27+intensity*0.67,0,2*Math.PI);
        ctx.fill();
        if (intensity>0.94) cloud(x,y,5,'#83cbe644');
    }
    return canvas;
}

export function halo(color) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const g = ctx.createRadialGradient(64,64,0,64,64,64);
    for (const [stop,alpha] of [[0,'ff'],[0.09,'9a'],[0.2,'45'],[0.46,'15'],[1,'00']]) {
        g.addColorStop(stop,color+alpha);
    }
    ctx.fillStyle = g;
    ctx.fillRect(0,0,128,128);
    return canvas;
}
