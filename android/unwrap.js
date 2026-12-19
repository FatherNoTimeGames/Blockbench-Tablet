// Offline mesh UV solver. One corner per face vertex until an uncut edge welds it.
(() => {
    const sub = (a,b) => a.map((x,i) => x-b[i]);
    const dot = (a,b) => a.reduce((s,x,i) => s+x*b[i],0);
    const length = a => Math.hypot(...a);
    const cross = ([x,y],[u,v]) => x*v-y*u;
    function check(ok, message) {
        if (!ok) throw Error(message);
    }
    function bounds(points) {
        const low = points[0].slice(), high = low.slice();
        for (const p of points) p.forEach((x,i) => {
            low[i] = Math.min(low[i],x);
            high[i] = Math.max(high[i],x);
        });
        return {low, size:sub(high,low)};
    }

    function charts(mesh, keys, axis, back, scale, pixel=false) {
        const edges = new Map(), faces = [];
        const points = keys.flatMap(k => mesh.faces[k].vertices.map(v => mesh.vertices[v]));
        check(points.length, 'Select mesh faces to unwrap.');
        const box = bounds(points);
        const center = box.low.map((x,i) => x+box.size[i]/2);
        const a = (axis+1)%3, b = (axis+2)%3;
        const angle = p => Math.atan2(p[b]-center[b],p[a]-center[a]);
        const wrap = t => Math.atan2(Math.sin(t),Math.cos(t));
        let seam = back;
        if (axis >= 0) {
            // Snap the requested cut to a real longitudinal edge.
            const radius = p => Math.hypot(p[a]-center[a],p[b]-center[b]);
            const outer = points.reduce((x,y) => radius(x)>radius(y)?x:y);
            const candidates = points.filter(p => radius(p)>radius(outer)*0.95);
            check(candidates.length, 'Choose the axis along the shaft.');
            const score = p => Math.abs(wrap(angle(p)-back));
            seam = angle(candidates.reduce((x,y)=>score(x)<score(y)?x:y));
        }
        function root(n) {
            while (n.parent) {
                n.parent = n.parent.parent || n.parent;
                n = n.parent;
            }
            return n;
        }
        for (const key of keys) {
            const face = mesh.faces[key], ids = face.getSortedVertices();
            if (ids.length < 3) continue;
            const corners = ids.map(id => ({id, p:mesh.vertices[id]}));
            if(scale) for(const c of corners) {
                c.uv=face.uv[c.id].map((x,k)=>x*scale[k]);
                c.original=c.uv.slice();
            }
            const f = {key,corners,adj:[],border:[]};
            faces.push(f);
            if (axis >= 0) {
                const normal = face.getNormal(true)[axis];
                f.cap = Math.abs(normal)>0.99999 ? Math.sign(normal) : 0;
                const mid = center.map((_,i)=>corners.reduce((s,c)=>s+c.p[i],0)/corners.length);
                f.angle = wrap(angle(mid)-seam-Math.PI);
            }
            corners.forEach((c,i)=>{
                const next = corners[(i+1)%corners.length];
                const edge = [c.id,next.id].sort().join('_');
                if (!edges.has(edge)) edges.set(edge,[]);
                edges.get(edge).push({f,c,next,i});
            });
        }
        check(faces.length,'Select faces with at least three vertices.');
        const cuts=pixel && pixelCuts(mesh,faces,edges);
        for (const pair of edges.values()) {
            check(pair.length<=2,'An edge has more than two faces. Split it before unwrapping.');
            const [u,v] = pair;
            const autoCut = v && axis>=0 && (u.f.cap!==v.f.cap ||
                (!u.f.cap && Math.abs(u.f.angle-v.f.angle)>Math.PI));
            const mark = mesh.getSeam([u.c.id,u.next.id]);
            const split=scale && v && (length(sub(u.c.uv,v.next.uv))>1e-7 ||
                length(sub(u.next.uv,v.c.uv))>1e-7);
            if (!v || split || (cuts && cuts.has(pair)) || mark==='divide' || (autoCut && mark!=='join')) {
                for (const e of pair) {
                    e.c.boundary = e.next.boundary = true;
                    e.f.border[e.i]=true;
                }
                continue;
            }
            check(u.c.id===v.next.id,'Inconsistent face winding. Fix the normals or divide that edge.');
            for (const [x,y] of [[u.c,v.next],[u.next,v.c]]) {
                if (root(x)!==root(y)) root(x).parent=root(y);
            }
            u.f.adj.push(v.f);
            v.f.adj.push(u.f);
        }
        const result = [];
        for (const seed of faces) {
            if (seed.seen) continue;
            const group = [seed], nodes = new Set(), tris = [];
            seed.seen=true;
            for (const f of group) {
                for (const other of f.adj) {
                    if (!other.seen) { other.seen=true; group.push(other); }
                }
                f.corners = f.corners.map(c=>{
                    const r=root(c);
                    if (c.boundary) r.boundary=true;
                    nodes.add(r);
                    return r;
                });
                for (let i=2;i<f.corners.length;i++) tris.push([f.corners[0],f.corners[i-1],f.corners[i]]);
            }
            result.push({faces:group,nodes:[...nodes],tris});
        }
        if(pixel) {
            // Keep mesh adjacency across UV cuts for placement, even on a
            // single welded mesh. Only selected faces occur in this graph.
            const owner=new Map();
            for(const chart of result) {
                chart.neighbors=new Set();
                for(const f of chart.faces) owner.set(f,chart);
            }
            for(const pair of edges.values()) if(pair.length===2) {
                const [a,b]=pair.map(e=>owner.get(e.f));
                if(a!==b) { a.neighbors.add(b); b.neighbors.add(a); }
            }
        }
        return result;
    }

    // Least squares conformal mapping. Each triangle contributes two weighted
    // Cauchy-Riemann equations. Fix two boundary points to remove similarity freedom.
    function flatten(chart, axis) {
        const {nodes,tris}=chart;
        const border=nodes.filter(n=>n.boundary);
        check(border.length>=2,'Closed island. Use the Seam Tool to mark Divide edges, or choose Pillar.');
        const far = n => {
            let best=-1, point;
            for (const m of border) {
                const d=length(sub(m.p,n.p));
                if (d>best) { best=d; point=m; }
            }
            return point;
        };
        const start=far(border[0]), end=far(start);
        const span=length(sub(start.p,end.p));
        check(span>1e-9,'The seam needs two distinct points.');
        nodes.forEach((n,i)=>n.i=2*i);
        const rows=[];
        let area=0;
        for (const [u,v,w] of tris) {
            const edge=sub(v.p,u.p), d=sub(w.p,u.p);
            const l=length(edge), x=dot(edge,d)/l;
            const y=length(d.map((t,i)=>t-x*edge[i]/l));
            check(l>1e-10 && y>1e-10,'A triangle has zero area. Remove duplicate vertices.');
            area+=l*y/2;
            const k=1/Math.sqrt(l*y);
            const i=u.i,j=v.i,h=w.i;
            rows.push([i,(l-x)*k,j,x*k,h,-l*k,i+1,y*k,j+1,-y*k],
                      [i+1,(l-x)*k,j+1,x*k,h+1,-l*k,i,-y*k,j,y*k]);
        }
        const n=2*nodes.length, vec=()=>new Float64Array(n);
        const uv=vec(), diagonal=vec(), residual=vec(), dir=vec(), product=vec();
        uv[end.i]=span;
        const anchors=[start.i,start.i+1,end.i,end.i+1];
        for (const row of rows) for(let i=0;i<row.length;i+=2) diagonal[row[i]]+=row[i+1]**2;
        function multiply(input,out) {
            out.fill(0);
            for (const row of rows) {
                let s=0;
                for(let i=0;i<row.length;i+=2) s+=row[i+1]*input[row[i]];
                for(let i=0;i<row.length;i+=2) out[row[i]]+=s*row[i+1];
            }
            for(const i of anchors) out[i]=0;
        }
        multiply(uv,residual);
        for(let i=0;i<n;i++) dir[i]=(residual[i]*=-1)/diagonal[i];
        let error=dot(residual,dir);
        const tolerance=error*1e-19;
        for(let iter=0;iter<Math.min(n*2,1600) && error>tolerance;iter++) {
            multiply(dir,product);
            const alpha=error/dot(dir,product);
            let next=0;
            for(let i=0;i<n;i++) {
                uv[i]+=alpha*dir[i];
                residual[i]-=alpha*product[i];
                next+=residual[i]**2/diagonal[i];
            }
            for(let i=0;i<n;i++) dir[i]=residual[i]/diagonal[i]+(next/error)*dir[i];
            error=next;
        }
        check(error<=Math.max(tolerance*1e5,1e-15*span*span),'Solver stalled. Divide this island into smaller sections.');
        for(const v of nodes) v.uv=[uv[v.i],uv[v.i+1]];
        let flat=0;
        for(const [u,v,w] of tris) {
            const signed=cross(sub(v.uv,u.uv),sub(w.uv,u.uv))/2;
            check(signed>0,'An island folds over. Add a Divide seam and try again.');
            flat+=signed;
        }
        // Keep pillar height pointing up and normalize area across islands.
        let direction=[0,0];
        if (axis>=0) for(const f of chart.faces) {
            f.corners.forEach((u,i)=>{
                const v=f.corners[(i+1)%f.corners.length], dy=v.p[axis]-u.p[axis];
                for(let j=0;j<2;j++) direction[j]+=dy*(v.uv[j]-u.uv[j]);
            });
        }
        if(length(direction)<1e-8) {
            const [u,v]=chart.faces[0].corners, edge=sub(v.uv,u.uv);
            direction=[-edge[1],edge[0]];
        }
        const [x,y]=direction, k=Math.sqrt(area/flat)/length(direction);
        for(const v of nodes) v.uv=[cross(v.uv,direction)*k,-dot(v.uv,direction)*k];
        const {low,size}=bounds(nodes.map(v=>v.uv));
        for(const v of nodes) v.uv=sub(v.uv,low);
        chart.size=size;
        checkOverlap(tris);
    }

    // Sweep triangle bounds, then use separating axes to distinguish a shared
    // boundary from an interior overlap.
    function checkOverlap(tris) {
        const sorted=tris.map(t=>{
            const p=t.map(v=>v.uv), {low,size}=bounds(p);
            return {p,low,right:low[0]+size[0],bottom:low[1]+size[1]};
        }).sort((a,b)=>a.low[0]-b.low[0]);
        const separates=(a,b)=>a.some((u,i)=>{
            const edge=sub(a[(i+1)%3],u);
            return b.every(v=>cross(edge,sub(v,u))>=-1e-9*dot(edge,edge));
        });
        for(let i=0;i<sorted.length;i++) {
            const a=sorted[i];
            for(let j=i+1;j<sorted.length;j++) {
                const b=sorted[j];
                if(b.low[0]>=a.right) break;
                if(b.low[1]>=a.bottom || a.low[1]>=b.bottom) continue;
                check(separates(a.p,b.p)||separates(b.p,a.p),'Overlapping faces. Add a Divide seam and try again.');
            }
        }
    }

    function gridMarks(faces,nodes,k) {
        const cells=nodes.map(v=>v.cell[k]), min=Math.min(...cells), count=Math.max(...cells)-min;
        const weights=Array.from({length:count},()=>[0,0]);
        for(const f of faces) f.corners.forEach((v,i)=>{
            const w=f.corners[(i+1)%4];
            if(v.cell[k]===w.cell[k]) return;
            const slot=weights[Math.min(v.cell[k],w.cell[k])-min];
            slot[0]+=Math.hypot(...sub(v.p,w.p)); slot[1]++;
        });
        const lengths=weights.map(([sum,n])=>sum/n);
        const marks=new Map([[min,0]]);
        lengths.forEach((l,i)=>marks.set(min+i+1,marks.get(min+i)+l));
        return marks;
    }

    function triangleNormal([a,b,c]) {
        const [x,y,z]=sub(b.p,a.p), [u,v,w]=sub(c.p,a.p);
        return [y*w-z*v,z*u-x*w,x*v-y*u];
    }

    // At a regular quad vertex the two edges with no common face
    // continue an edge loop. Stop at poles, boundaries and triangle fans.
    function splitTransitions(edges,cuts) {
        const incident=new Map(), links=new Map();
        for(const pair of edges.values()) {
            links.set(pair,[]);
            for(const {id} of [pair[0].c,pair[0].next]) {
                if(!incident.has(id)) incident.set(id,[]);
                incident.get(id).push(pair);
            }
        }
        for(const star of incident.values()) {
            if(star.length!==4 || star.some(p=>p.length!==2 || p.some(e=>e.f.corners.length!==4))) continue;
            for(const edge of star) {
                const opposite=star.find(p=>!p.some(a=>edge.some(b=>a.f===b.f)));
                if(!opposite) continue;
                const sides=star.filter(p=>p!==edge && p!==opposite);
                links.get(edge).push({opposite,transition:cuts.has(sides[0])!==cuts.has(sides[1])});
            }
        }
        const visited=new Set();
        for(const start of links.keys()) {
            if(visited.has(start)) continue;
            const loop=[start];
            visited.add(start);
            let closed=true, transition=false, sharpest=1, shallowest=-1;
            for(const edge of loop) {
                const next=links.get(edge);
                if(next.length!==2 || edge.mark==='join') closed=false;
                if(edge.length===2) {
                    const cosine=dot(edge[0].f.normal,edge[1].f.normal);
                    sharpest=Math.min(sharpest,cosine);
                    shallowest=Math.max(shallowest,cosine);
                }
                for(const {opposite,transition:change} of next) {
                    transition ||= change;
                    if(visited.has(opposite)) continue;
                    visited.add(opposite);
                    loop.push(opposite);
                }
            }
            // Complete partial bevel cuts. At a change in the side seams,
            // require a real bend (>10 degrees) to avoid splitting flat rows.
            const bevel=shallowest<Math.cos(35*Math.PI/180) || loop.some(e=>cuts.has(e));
            if(closed && loop.length>=3 && (bevel || (transition && sharpest<Math.cos(Math.PI/18)))) {
                for(const edge of loop) cuts.add(edge);
            }
        }
    }

    // Lay neighboring quads on integer cells. A conflicting cell assignment
    // identifies the edge that closes a loop, e.g. the back of a bevel ring.
    function pixelCuts(mesh, faces, edges) {
        const cuts=new Set();
        for(const f of faces) {
            const n=triangleNormal(f.corners);
            check(length(n)>1e-10,'Remove zero-area faces before unwrapping.');
            f.normal=n.map(x=>x/length(n));
            f.links=[];
        }
        for(const pair of edges.values()) {
            if(pair.length!==2) continue;
            const [a,b]=pair;
            const mark=mesh.getSeam([a.c.id,a.next.id]);
            pair.mark=mark;
            if(mark==='divide') continue;
            const cosine=dot(a.f.normal,b.f.normal);
            const mismatch=a.f.corners.length!==b.f.corners.length;
            // Allow slightly wider bends along quad bands than on triangle fans.
            const threshold=mismatch ? 0.99999 : a.f.corners.length===4 ? 0.60 : 0.65;
            if(mark!=='join' && cosine<threshold) {
                cuts.add(pair);
            }
        }
        splitTransitions(edges,cuts);
        for(const pair of edges.values()) {
            const mark=pair.mark;
            if(pair.length!==2 || cuts.has(pair) || mark==='divide') continue;
            const [a,b]=pair;
            if(a.f.corners.length===4 && b.f.corners.length===4) {
                a.f.links.push({from:a,to:b,pair,mark});
                b.f.links.push({from:b,to:a,pair,mark});
            }
        }
        for(const seed of faces) {
            if(seed.cells || seed.corners.length!==4) continue;
            seed.cells=[[0,0],[1,0],[1,1],[0,1]];
            const queue=[seed];
            for(const f of queue) for(const {from,to,pair,mark} of f.links) {
                const start=f.cells[(from.i+1)%4], end=f.cells[from.i];
                if(to.f.cells) {
                    const matches=(i,p)=>!sub(to.f.cells[i%4],p).some(Boolean);
                    if(!matches(to.i,start) || !matches(to.i+1,end)) {
                        check(mark!=='join','A Join closes this grid. Mark a Divide edge along the strip.');
                        cuts.add(pair);
                    }
                    continue;
                }
                const [dx,dy]=sub(end,start);
                const shift=([x,y])=>[x-dy,y+dx];
                to.f.cells=[];
                [start,end,shift(end),shift(start)].forEach((p,i)=>to.f.cells[(to.i+i)%4]=p);
                queue.push(to.f);
            }
        }
        return cuts;
    }

    // Average actual edge lengths in each row/column, then normalize surface
    // area so a tapered band and a flat cap use the same texel density.
    function pixelChart(chart) {
        const {faces,nodes,tris}=chart;
        if(faces.some(f=>!f.cells)) return orientOutline(chart);
        for(const face of faces) face.corners.forEach((v,i)=>v.cell=face.cells[i]);
        if(new Set(nodes.map(v=>v.cell.join(','))).size!==nodes.length) return orientOutline(chart);
        for(const v of nodes) v.uv=[0,0];
        for(const k of [0,1]) {
            const marks=gridMarks(faces,nodes,k);
            for(const v of nodes) v.uv[k]=marks.get(v.cell[k]);
        }
        let surface=0, flat=0;
        for(const tri of tris) {
            const [a,b,c]=tri.map(v=>v.uv);
            surface+=length(triangleNormal(tri));
            flat+=cross(sub(b,a),sub(c,a));
        }
        check(flat>0 && surface>0,'Remove collapsed grid faces before unwrapping.');
        const ratio=Math.sqrt(surface/flat);
        for(const v of nodes) v.uv=[v.uv[0]*ratio,-v.uv[1]*ratio];
        const {low,size}=bounds(nodes.map(v=>v.uv));
        for(const v of nodes) v.uv=sub(v.uv,low);
        chart.size=size;
        chart.grid=true;
    }

    // Align a compact outline with the atlas axes. Limit the orientation search
    // on dense irregular islands to keep preview edits interactive.
    function orientOutline(chart) {
        flatten(chart,-1);
        const edges=[];
        for(const face of chart.faces) {
            face.corners.forEach((v,i)=>{
                if(face.border[i]) edges.push(sub(face.corners[(i+1)%face.corners.length].uv,v.uv));
            });
        }
        let area=chart.size[0]*chart.size[1];
        let best;
        const points=chart.nodes.map(v=>v.uv);
        for(let i=0;i<edges.length;i+=Math.ceil(edges.length/48)) {
            const edge=edges[i], d=length(edge);
            if(!d) continue;
            const rotated=points.map(p=>[dot(edge,p)/d,cross(edge,p)/d]);
            const {low,size}=bounds(rotated);
            if(size[0]*size[1]<area*(1-1e-8)) {
                best={rotated,low,size};
                area=size[0]*size[1];
            }
        }
        if(best) {
            chart.nodes.forEach((v,i)=>v.uv=sub(best.rotated[i],best.low));
            chart.size=best.size;
        }
    }

    // Keep distinct grid lines at least one pixel apart where space permits.
    function snapLines(chart,k,extent) {
        const lines=[...new Set(chart.nodes.map(v=>v.uv[k]))].sort((a,b)=>a-b);
        check(extent>=lines.length-1,'Pixel snapping would collapse a row. Enlarge the region or unwrap fewer faces.');
        let previous=-1;
        const result=new Map();
        lines.forEach((x,i)=>{
            const ideal=Math.round(x*extent/chart.size[k]);
            previous=Math.min(extent-(lines.length-1-i),Math.max(previous+1,ideal));
            result.set(x,previous);
        });
        return result;
    }

    // Maximal free rectangles. Subtract a placement from every intersecting
    // space, then drop contained spaces. Reserve padding on the trailing edges.
    function packPixels(islands,width,height,gap) {
        const w=width-2*gap, h=height-2*gap;
        check(w>0 && h>0,'Leave room for islands inside the padding.');
        for(const c of islands) {
            c.minimum=[0,1].map(k=>c.grid ? new Set(c.nodes.map(v=>v.cell[k])).size-1 : 1);
        }
        const area=islands.reduce((s,c)=>s+c.size[0]*c.size[1],0);
        const orders=[
            c=>Math.max(...c.size),
            c=>c.size[0]*c.size[1],
            c=>Math.min(...c.size)
        ];
        // Visit connected pieces together, largest first. Within each piece
        // prefer direct neighbors of already placed islands.
        const largest=islands.slice().sort((a,b)=>orders[0](b)-orders[0](a));
        const grouped=[];
        let part=0;
        for(const seed of largest) {
            if(seed.part!==undefined) continue;
            const queue=[seed];
            seed.part=part;
            for(const chart of queue) {
                grouped.push(chart);
                const neighbors=[...chart.neighbors].sort((a,b)=>orders[0](b)-orders[0](a));
                for(const c of neighbors) if(c.part===undefined) {
                    c.part=part;
                    queue.push(c);
                }
            }
            part++;
        }
        let best;
        function fit(sorted,scale,cluster=false) {
            const centers=cluster && new Map();
            let free=[{x:0,y:0,w:w+gap,h:h+gap}];
            const placements=[];
            for(const chart of sorted) {
                const [a,b]=chart.size.map((n,k)=>Math.max(chart.minimum[k],Math.round(n*scale)));
                let choice;
                let cx=0,cy=0,count=0;
                if(cluster) for(const neighbor of chart.neighbors) {
                    const p=centers.get(neighbor);
                    if(p) { cx+=p.cx; cy+=p.cy; count++; }
                }
                if(count) { cx/=count; cy/=count; }
                for(const space of free) for(const rotate of [false,true]) {
                    const rw=(rotate?b:a)+gap, rh=(rotate?a:b)+gap;
                    const dx=space.w-rw, dy=space.h-rh;
                    if(dx<0 || dy<0) continue;
                    let x=space.x,y=space.y;
                    let score=Math.min(dx,dy)+Math.max(dx,dy)/(width+height+1);
                    if(cluster && count) {
                        // Pick the closest corner without splitting free space down the middle.
                        if(cx>x+space.w/2) x+=dx;
                        if(cy>y+space.h/2) y+=dy;
                        score+=0.7*(Math.abs(x+rw/2-cx)+Math.abs(y+rh/2-cy));
                    }
                    if(!choice || score<choice.score) choice={x,y,rw,rh,rotate,score};
                }
                if(!choice) return;
                const {x,y,rw,rh,rotate}=choice;
                const placement={chart,a,b,rotate,x:x+gap,y:y+gap,cx:x+rw/2,cy:y+rh/2};
                placements.push(placement);
                if(cluster) centers.set(chart,placement);
                const next=[];
                for(const r of free) {
                    const right=r.x+r.w, bottom=r.y+r.h;
                    if(right<=x || bottom<=y || r.x>=x+rw || r.y>=y+rh) {
                        next.push(r);
                        continue;
                    }
                    if(r.x<x) next.push({...r,w:x-r.x});
                    if(r.y<y) next.push({...r,h:y-r.y});
                    if(right>x+rw) next.push({...r,x:x+rw,w:right-x-rw});
                    if(bottom>y+rh) next.push({...r,y:y+rh,h:bottom-y-rh});
                }
                free=next.filter((r,i)=>!next.some((s,j)=>i!==j &&
                    s.x<=r.x && s.y<=r.y && s.x+s.w>=r.x+r.w && s.y+s.h>=r.y+r.h &&
                    (j<i || s.w>r.w || s.h>r.h)));
            }
            return {placements,scale};
        }
        function separation({placements,scale}) {
            const placed=new Map();
            let distance=0;
            for(const p of placements) {
                for(const neighbor of p.chart.neighbors) {
                    const q=placed.get(neighbor);
                    if(q) distance+=Math.abs(p.cx-q.cx)+Math.abs(p.cy-q.cy);
                }
                placed.set(p.chart,p);
            }
            return distance/scale;
        }
        // Round packing dimensions first and test multiple sort orders. For
        // large selections use coarser searches to keep the preview responsive.
        for(const score of orders.slice(0,islands.length>200 ? 1 : 3)) {
            const sorted=islands.slice().sort((a,b)=>score(b)-score(a));
            let lo=0,hi=2*Math.sqrt(w*h/area);
            for(let i=0;i<20;i++) {
                const scale=(lo+hi)/2;
                const packed=fit(sorted,scale);
                if(packed) {
                    lo=scale;
                    if(!best || scale>best.scale) best=packed;
                } else hi=scale;
            }
        }
        check(best,'Increase the region size or decrease padding.');
        // Limit the cost in density. Keep the dense layout when grouping
        // would waste atlas space or put linked faces farther apart.
        const dense=best;
        let distance=separation(dense);
        if(distance>0) {
            for(const sorted of [grouped,largest]) {
                for(const ratio of [1,0.98,0.96]) {
                    const packed=fit(sorted,dense.scale*ratio,true);
                    if(!packed) continue;
                    const candidate=separation(packed);
                    if(candidate<distance) {
                        best=packed;
                        distance=candidate;
                    }
                    break;
                }
            }
        }
        function apply({placements}) {
            for(const {chart,a,b,rotate,x,y} of placements) {
                const columns=chart.grid && snapLines(chart,0,a);
                const rows=chart.grid && snapLines(chart,1,b);
                for(const v of chart.nodes) {
                    const u=chart.grid ? columns.get(v.uv[0]) : Math.round(v.uv[0]*a/chart.size[0]);
                    const t=chart.grid ? rows.get(v.uv[1]) : Math.round(v.uv[1]*b/chart.size[1]);
                    v.uv=rotate ? [x+b-t,y+u] : [x+u,y+t];
                }
                for(const tri of chart.tris) {
                    const [i,j,k]=tri.map(v=>v.uv);
                    check(cross(sub(j,i),sub(k,i))<0,'Pixel snapping would collapse a face. Enlarge the region or unwrap fewer faces.');
                }
                checkOverlap(chart.tris);
            }
        }
        if(best.scale===dense.scale) {
            apply(best);
        } else {
            // Smaller rounded caps can lose a triangle. Retry at full scale
            // from the unmodified chart coordinates if that happens.
            const original=islands.flatMap(c=>c.nodes.map(v=>[v,v.uv]));
            try { apply(best); }
            catch {
                for(const [v,uv] of original) v.uv=uv;
                apply(dense);
            }
        }
        return islands;
    }

    function layout(mesh,keys,{axis=-1,back=0,width,height,gap=1,pixel=false}) {
        check(keys.length<=4096,'Select up to 4096 faces per unwrap.');
        if(pixel) {
            check([width,height,gap].every(Number.isInteger) && gap>=0,'Use whole pixels for the region and padding.');
            const pieces=charts(mesh,keys,-1,back,null,true);
            for(const piece of pieces) pixelChart(piece);
            return packPixels(pieces,width,height,gap);
        }
        const islands=charts(mesh,keys,axis,back);
        for(const island of islands) flatten(island,axis);
        check(Number.isFinite(gap) && gap>=0,'Padding must be zero or greater.');
        // Try both shelf directions without rotating upright shaft islands.
        let best=0, positions;
        for(const across of [0,1]) {
            const down=1-across, size=[width,height];
            islands.sort((a,b)=>b.size[down]-a.size[down]);
            function fit(scale) {
                let x=gap,y=gap,row=0;
                for(const island of islands) {
                    const w=island.size[across]*scale, h=island.size[down]*scale;
                    if(x+w+gap>size[across]) { x=gap; y+=row+gap; row=0; }
                    if(x+w+gap>size[across] || y+h+gap>size[down]) return false;
                    island.at=across===0?[x,y]:[y,x];
                    row=Math.max(row,h);
                    x+=w+gap;
                }
                return true;
            }
            let lo=0,hi=Math.max(width,height)/Math.max(...islands[0].size);
            for(let i=0;i<36;i++) {
                const mid=(lo+hi)/2;
                if(fit(mid)) lo=mid; else hi=mid;
            }
            if(lo>best && fit(lo)) {
                best=lo;
                positions=new Map(islands.map(i=>[i,i.at]));
            }
        }
        check(best>0,'Increase the region size or decrease padding.');
        for(const island of islands) {
            island.at=positions.get(island);
            for(const v of island.nodes) v.uv=v.uv.map((x,i)=>x*best+island.at[i]);
        }
        return islands;
    }
    // Fit an existing island to its 3D edge lengths at the island's original
    // area density. Both quad diagonals participate to penalize shear.
    function relaxIsland(chart, options, fixed) {
        const {nodes,faces,tris}=chart;
        const {grid,slide}=options;
        const area=([a,b,c])=>cross(sub(b.uv,a.uv),sub(c.uv,a.uv));
        const signs=tris.map(area);
        const valid=()=>tris.every((t,i)=>area(t)/signs[i]>1e-5);
        check(signs.every(s=>s*signs[0]>0),'Folded or collapsed UVs. Select a clean island or unwrap first.');
        let surface=0;
        for(const [a,b,c] of tris) {
            const u=sub(b.p,a.p), v=sub(c.p,a.p);
            const square=dot(u,u)*dot(v,v)-dot(u,v)**2;
            check(square>0,'Remove zero-area triangles before relaxing.');
            surface+=Math.sqrt(square);
        }
        const density=Math.sqrt(signs.reduce((s,t)=>s+Math.abs(t),0)/surface);
        // A shared variable keeps a whole straight pixel row or column together.
        const groups=new Set(), springs=[];
        for(const node of nodes) {
            const pinned=node.pinned || fixed.get(node.id)?.some(p=>length(sub(node.uv,p))<1e-6);
            node.vars=node.uv.map((value,axis)=>{
                const g={value,axis,locked:pinned || (!slide && node.boundary),members:[node]};
                groups.add(g);
                return g;
            });
        }
        for(const f of faces) {
            const ring=f.corners;
            for(let i=0;i<ring.length;i++) {
                const a=ring[i], b=ring[(i+1)%ring.length];
                for(let k=0;k<2;k++) {
                    const g=a.vars[k], h=b.vars[k];
                    if(f.border[i] && Math.abs(a.uv[1-k]-b.uv[1-k])>1e-6) {
                        g.locked=h.locked=true;
                    }
                    if(grid && g!==h && Math.abs(g.value-h.value)<1e-6) {
                        const [keep,drop]=g.members.length>=h.members.length?[g,h]:[h,g];
                        keep.locked ||= drop.locked;
                        for(const m of drop.members) { m.vars[k]=keep; keep.members.push(m); }
                        groups.delete(drop);
                    }
                }
                for(let j=i+1;j<ring.length;j++) {
                    const c=ring[j];
                    springs.push({a,b:c,goal:density*length(sub(a.p,c.p))});
                }
            }
        }
        const free=[...groups].filter(g=>!g.locked);
        const write=()=>{
            for(const g of free) for(const m of g.members) m.uv[g.axis]=g.value;
        };
        const rms=()=>Math.sqrt(springs.reduce((s,e)=>s+(length(sub(e.a.uv,e.b.uv))-e.goal)**2,0)/springs.length);
        const initial=rms();
        for(const g of free) g.start=g.value;
        for(let iteration=0;iteration<80;iteration++) {
            for(const g of free) { g.delta=0; g.weight=0; }
            for(const {a,b,goal} of springs) {
                const factor=1-goal/Math.max(1e-12,Math.hypot(a.uv[0]-b.uv[0],a.uv[1]-b.uv[1]));
                for(let k=0;k<2;k++) {
                    const g=a.vars[k], h=b.vars[k];
                    if(g===h) continue;
                    const delta=(b.uv[k]-a.uv[k])*factor;
                    if(!g.locked) { g.delta+=delta; g.weight++; }
                    if(!h.locked) { h.delta-=delta; h.weight++; }
                }
            }
            let max=0;
            for(const g of free) {
                const diff=.48*g.delta/(g.weight||1);
                g.value+=diff;
                max=Math.max(max,Math.abs(diff));
            }
            write();
            if(!valid()) {
                for(const g of free) g.value-=.48*g.delta/(g.weight||1);
                write();
                break;
            }
            if(max<1e-6) break;
        }
        for(const g of free) g.target=g.value;
        return strength=>{
            for(const g of free) g.value=g.smooth=g.start+(g.target-g.start)*strength/100;
            write();
            if(!valid() || rms()>initial+1e-7) {
                for(const g of free) g.value=g.smooth=g.start;
                write();
            }
            let skipped=false;
            if(grid && strength>0) {
                const error=rms();
                for(const g of free) g.value=Math.round(g.value/grid)*grid;
                write();
                // Reject snapped layouts that fold or severely compress a thin detail.
                if(!valid() || tris.some((t,i)=>area(t)/signs[i]<0.1) || rms()>error+grid*.5) {
                    skipped=true;
                    for(const g of free) g.value=g.smooth;
                    write();
                }
            }
            const oriented=signs[0]<0 ? tris : tris.map(t=>[t[0],t[2],t[1]]);
            checkOverlap(oriented);
            const moved=nodes.filter(n=>length(sub(n.uv,n.original))>1e-6).length;
            chart.report={moved,skipped,initial,final:rms()};
        };
    }

    layout.gridMarks=gridMarks;
    layout.existing=(mesh,keys,scale)=>charts(mesh,keys,-1,0,scale);

    layout.prepareRelax=function(mesh,keys,options) {
        check(keys.length<=4096,'Select up to 4096 faces per relax.');
        const {scale}=options;
        const islands=charts(mesh,keys,-1,0,scale);
        const selected=new Set(keys), fixed=new Map();
        for(const [key,face] of Object.entries(mesh.faces)) {
            if(selected.has(key)) continue;
            for(const id of face.vertices) {
                if(!fixed.has(id)) fixed.set(id,[]);
                fixed.get(id).push(face.uv[id].map((x,k)=>x*scale[k]));
            }
        }
        const pins=new Set(mesh.tablet_uv_pins);
        for(const island of islands) for(const node of island.nodes) node.pinned=pins.has(node.id);
        const update=islands.map(chart=>relaxIsland(chart,options,fixed));
        return strength=>{
            for(const apply of update) apply(strength);
            return islands;
        };
    };

    if(typeof module!=='undefined') module.exports=layout;
    else window.tabletUnwrap=layout;
})();
