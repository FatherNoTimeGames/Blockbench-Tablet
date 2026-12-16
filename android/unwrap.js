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

    function charts(mesh, keys, axis, back) {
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
            const f = {key,corners,adj:[]};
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
                edges.get(edge).push({f,c,next});
            });
        }
        check(faces.length,'Select faces with at least three vertices.');
        for (const pair of edges.values()) {
            check(pair.length<=2,'An edge has more than two faces. Split it before unwrapping.');
            const [u,v] = pair;
            const autoCut = v && axis>=0 && (u.f.cap!==v.f.cap ||
                (!u.f.cap && Math.abs(u.f.angle-v.f.angle)>Math.PI));
            const mark = mesh.getSeam([u.c.id,u.next.id]);
            if (!v || mark==='divide' || (autoCut && mark!=='join')) {
                for (const e of pair) e.c.boundary = e.next.boundary = true;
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

    function layout(mesh,keys,{axis=-1,back=0,width,height,gap=1}) {
        check(keys.length<=4096,'Select up to 4096 faces per unwrap.');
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
    if(typeof module!=='undefined') module.exports=layout;
    else window.tabletUnwrap=layout;
})();
