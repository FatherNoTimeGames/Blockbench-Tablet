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

function plane(xs,ys,scale=[1,1]) {
    const vertices={},faces={};
    for(let y=0;y<ys.length;y++) for(let x=0;x<xs.length;x++) {
        const id=(i,j)=>i+','+j;
        vertices[id(x,y)]=[x,y,0];
        if(x && y) {
            const ring=[id(x-1,y-1),id(x,y-1),id(x,y),id(x-1,y)];
            const uv={};
            for(const v of ring) {
                const [i,j]=vertices[v];
                uv[v]=[xs[i]/scale[0],ys[j]/scale[1]];
            }
            faces[id(x,y)]={vertices:ring,uv,getSortedVertices:()=>ring};
        }
    }
    return {vertices,faces,getSeam:()=>null};
}
const pixel={grid:1,slide:true,scale:[2,4]};
const strip=plane([8,10,21,32],[32,40],pixel.scale);
const preview=layout.prepareRelax(strip,Object.keys(strip.faces),pixel);
const positions=chart=>chart.nodes.map(n=>n.uv.slice());
const before=positions(preview(0)[0]);
const after=preview(100)[0];
assert(after.report.final<after.report.initial);
assert.equal(after.report.moved,4);
for(const v of after.nodes) assert.deepEqual(v.uv,[8+8*v.p[0],32+8*v.p[1]]);
assert.deepEqual(positions(preview(0)[0]),before);
assert.equal(layout.prepareRelax(strip,Object.keys(strip.faces),{...pixel,slide:false})(100)[0].report.moved,0);
const partial=layout.prepareRelax(strip,['1,1','2,1'],pixel)(100)[0];
assert(partial.nodes.filter(n=>n.p[0]===2).every(n=>n.uv[0]===21));
const thin=plane([0,.2,.4],[0,.2]);
const tiny=layout.prepareRelax(thin,Object.keys(thin.faces),{...pixel,scale:[1,1]})(100)[0];
assert(tiny.report.skipped && tiny.nodes.every(v=>Math.abs(v.uv[0]-v.original[0])<1e-6));
const distorted=plane([0,4,8],[0,4,8]);
for(const f of Object.values(distorted.faces)) f.uv['1,1']=[5.7,3.2];
const relaxed=layout.prepareRelax(distorted,Object.keys(distorted.faces),{...pixel,scale:[1,1],slide:false})(100)[0];
assert.deepEqual(relaxed.nodes.find(n=>n.id==='1,1').uv,[4,4]);
console.log('Pixel relaxation, selection, strength, border and narrow UV checks passed');
const fractional=plane([0,1,5],[0,2.5]);
const half=layout.prepareRelax(fractional,Object.keys(fractional.faces),{...pixel,scale:[1,1],grid:.5})(100)[0];
assert(half.nodes.filter(v=>v.p[0]===1).every(v=>v.uv[0]===2.5));
const split=plane([0,2,4],[0,2]);
for(const uv of Object.values(split.faces['2,1'].uv)) uv[0]+=5;
assert.equal(layout.prepareRelax(split,Object.keys(split.faces),{...pixel,scale:[1,1]})(100).length,2);
const collapsed=plane([0,0,4],[0,2]);
assert.throws(()=>layout.prepareRelax(collapsed,Object.keys(collapsed.faces),pixel),/collapsed/);
console.log('Half pixels, existing UV splits and collapsed faces passed');
const tools=require('../android/uv-tools.js');
const grid=plane([0,3,8],[0,5,8]);
for(const f of Object.values(grid.faces)) if(f.uv['1,1']) f.uv['1,1']=[5,4];
const quads=layout.existing(grid,Object.keys(grid.faces),[1,1]);
tools.rectangle(quads[0],1);
for(const v of quads[0].nodes) assert.deepEqual(v.uv,v.p.slice(0,2).map(x=>x*4));
assert.equal(tools.density(quads),4);
grid.tablet_uv_pins=['1,1'];
const pinned=layout.prepareRelax(grid,Object.keys(grid.faces),{...pixel,scale:[1,1]})(100)[0];
assert.deepEqual(pinned.nodes.find(n=>n.id==='1,1').uv,[5,4]);
console.log('Rectangularize, density and pin checks passed');

// Flared bumper with two annular bevels, outer lips and triangle fan caps.
const bumper=pillar(12,[[0,3],[.5,3],[.7,2.4],[3,2.4],[3.2,3],[3.7,3]]);
const smart={pixel:true,width:256,height:256,gap:2};
function verifyPixels(charts,{width,height,gap}) {
    const placed=[];
    for(const c of charts) {
        const x=c.nodes.map(v=>v.uv[0]),y=c.nodes.map(v=>v.uv[1]);
        assert([...x,...y].every(Number.isInteger));
        const left=Math.min(...x),top=Math.min(...y),right=Math.max(...x),bottom=Math.max(...y);
        assert(left>=gap && top>=gap && right<=width-gap && bottom<=height-gap);
        for(const other of placed) assert(right+gap<=other.left || bottom+gap<=other.top ||
            other.right+gap<=left || other.bottom+gap<=top);
        placed.push({left,top,right,bottom});
    }
}
const bands=solve(bumper,smart);
verifyPixels(bands,smart);
assert.equal(bands.length,7);
assert.equal(bands.filter(c=>c.grid).length,5);
for(const band of bands.filter(c=>c.grid)) {
    assert.equal(band.nodes.length,26);
    for(const f of band.faces) for(const k of [0,1]) assert.equal(new Set(f.corners.map(v=>v.uv[k])).size,2);
}
assert(Math.max(...bands.flatMap(c=>c.nodes.flatMap(n=>n.uv)))>245);
assert.throws(()=>solve(bumper,{...smart,width:8,height:8}),/padding|collapse/);
verifyPixels(solve(bevel,smart),smart);
console.log('Packed pixel strips, circular caps, gutters and tiny-region checks passed');

// A chamfered breastplate. Only part of the top rim exceeds the sharp
// angle threshold. Previously that left a folding chart on this shape.
function armor(levels) {
    const mesh=pillar(8,levels,false);
    const ring=[[-.55,1],[.55,1],[1,.55],[1,-.55],[.55,-1],[-.55,-1],[-1,-.55],[-1,.55]];
    levels.forEach(([y,w,d],j)=>ring.forEach(([x,z],i)=>{
        mesh.vertices[j+'_'+i]=[x*w/2,y,z*d/2];
    }));
    return mesh;
}
const chest=armor([[-2.45,4.15,3.2],[-1.42,5.9,4.1],[.95,7.25,4.65],[1.95,5.4,3.4]]);
const spine=armor([[-1.4,3.3,2.75],[-.5,3,2.6],[-.16,3.3,2.8],[.24,3.3,2.8],[1.65,4,3.2]]);
for(const mesh of [chest,spine]) {
    const before=JSON.stringify(mesh);
    for(const size of [128,256,512]) {
        const opts={...smart,width:size,height:size,gap:1};
        const charts=solve(mesh,opts);
        verifyPixels(charts,opts);
        assert.equal(charts.flatMap(c=>c.faces).length,Object.keys(mesh.faces).length);
        for(const c of charts) {
            assert(c.grid);
            assert.equal(c.faces.length,c.minimum[0]*c.minimum[1]);
        }
    }
    assert.equal(JSON.stringify(mesh),before);
    assert.equal(mesh.cuts.size,0);
}
// A uniform gentle slope stays continuous. A pronounced flare splits unless
// the user explicitly joins it. Divide still opens a straight band.
const flare=pillar(12,[[0,2],[1,2.8],[3,2.8]],false);
assert.equal(solve(flare,smart).length,2);
flare.getSeam=ids=>ids.every(k=>k.startsWith('1_'))?'join':null;
assert.equal(solve(flare,smart).length,1);
const shaft=pillar(12,[[0,2],[1,2.1],[3,2.1]],false);
assert.equal(solve(shaft,smart).length,1);
for(let i=0;i<12;i++) shaft.cuts.add(['1_'+i,'1_'+((i+1)%12)].sort().join(':'));
assert.equal(solve(shaft,smart).length,2);

// Several disconnected parts in one mesh. The caps belong with their
// own band, even though all the bands are longer than any of the caps.
const assembly={faces:{},vertices:{},getSeam:()=>null};
for(let i=0;i<8;i++) {
    const p=pillar(10,[[0,1],[2+i/8,1]]);
    for(const [k,[x,y,z]] of Object.entries(p.vertices)) assembly.vertices[i+':'+k]=[x+4*i,y,z];
    for(const [k,face] of Object.entries(p.faces)) {
        const vertices=face.vertices.map(id=>i+':'+id);
        assembly.faces[i+':'+k]={vertices,getSortedVertices:()=>vertices};
    }
}
const grouped=solve(assembly,smart);
verifyPixels(grouped,smart);
const parts=new Map();
for(const c of grouped) {
    const part=c.faces[0].key.split(':')[0];
    if(!parts.has(part)) parts.set(part,[]);
    parts.get(part).push(c);
}
const center=c=>[0,1].map(i=>{
    const x=c.nodes.map(v=>v.uv[i]);
    return (Math.min(...x)+Math.max(...x))/2;
});
let distance=0;
for(const list of parts.values()) {
    assert.equal(list.length,3);
    assert.equal(new Set(list.map(c=>c.part)).size,1);
    const band=list.find(c=>c.grid);
    const [x,y]=center(band);
    for(const cap of list.filter(c=>c!==band)) {
        const [u,v]=center(cap);
        distance+=Math.hypot(x-u,y-v);
    }
}
assert.equal(new Set(grouped.map(c=>c.part)).size,8);
// The ungrouped size order averages over 150 px on this fixture.
assert(distance/16 < 140);
console.log('Automatic armor seams, manual overrides and island grouping passed');
