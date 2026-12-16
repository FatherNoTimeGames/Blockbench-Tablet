const assert = require('node:assert/strict');
const layout = require('../android/unwrap.js');

function pillar(sides, levels, caps=true) {
    const vertices={},faces={},cuts=new Set();
    const key=(j,i)=>j+'_'+(i%sides);
    const add=(ids,ny=0)=>{
        faces[Object.keys(faces).length]={vertices:ids,getSortedVertices:()=>ids,getNormal:()=>[0,ny,0]};
    };
    levels.forEach(([y,r],j)=>{
        for(let i=0;i<sides;i++) {
            const t=2*Math.PI*i/sides;
            vertices[key(j,i)]=[r*Math.sin(t),y,r*Math.cos(t)];
            if(j) add([key(j-1,i),key(j-1,i+1),key(j,i+1),key(j,i)]);
        }
    });
    if(caps) for(const j of [0,levels.length-1]) {
        vertices['cap'+j]=[0,levels[j][0],0];
        for(let i=0;i<sides;i++) {
            const ids=[key(j,i),key(j,i+1),'cap'+j];
            add(j?ids:ids.reverse(),j?1:-1);
        }
    }
    return {vertices,faces,cuts,getSeam:ids=>cuts.has(ids.sort().join(':'))?'divide':null};
}
const opts={width:256,height:128,gap:2,axis:1};
const solve=(mesh,options=opts)=>layout(mesh,Object.keys(mesh.faces),options);
for(const sides of [8,12,16,24]) {
    const mesh=pillar(sides,[[0,2],[4,2],[12,2]]);
    const result=solve(mesh);
    assert.equal(result.length,3);
    const shaft=result.find(i=>i.faces.length===sides*2);
    assert.equal(shaft.nodes.length,3*(sides+1));
    const [width,height]=shaft.size;
    assert(Math.abs(width-4*sides*Math.sin(Math.PI/sides))<1e-5);
    assert(Math.abs(height-12)<1e-5);
    for(const chart of result) for(const {uv:[u,v]} of chart.nodes) {
        assert(u>=2 && u<=254 && v>=2 && v<=126);
    }
    assert.throws(()=>solve(mesh,{...opts,axis:-1}),/Closed/);
}
const bevel=pillar(12,[[0,2.3],[0.4,2],[6,2],[6.4,2.3]]);
assert.equal(solve(bevel).length,3);
const rounded=pillar(12,[[0,1],[1,1.6],[2,1.8],[3,1.4],[4,1]],false);
for(let j=0;j<4;j++) rounded.cuts.add(j+'_0:'+(j+1)+'_0');
const organic=solve(rounded,{...opts,axis:-1});
assert.equal(organic.length,1);
assert.equal(organic[0].nodes.length,65);
console.log('Pillar, bevel, seam and closed mesh checks passed');

// A closed low-poly head proxy with a front projection at nose height.
// Cut the back meridian from crown to chin, keeping the face continuous.
const head=pillar(16,[[0,.35],[.35,.70],[.8,.82],[1.1,.90],[1.55,.98],[2,.85],[2.3,.53]]);
for (const v of Object.values(head.vertices)) {
    v[0]*=.85;
    if(v[2]>.8 && v[1]===1.1) v[2]+=.22*(1-Math.abs(v[0]));
}
for(let j=0;j<6;j++) head.cuts.add(j+'_8:'+(j+1)+'_8');
head.cuts.add('0_8:cap0');
head.cuts.add('6_8:cap6');
const face=solve(head,{...opts,axis:-1});
assert.equal(face.length,1);
console.log('Closed head with rear seam passed');
