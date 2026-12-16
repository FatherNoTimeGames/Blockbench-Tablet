// Scan through texel centers. Half-open intervals give neighboring triangles
// complementary ownership of pixels whose centers lie exactly on their edge.
function spans(points, y) {
    const intersections=[];
    for(let i=0;i<points.length;i++) {
        let a=points[i], b=points[(i+1)%points.length];
        if(a[1]>b[1]) [a,b]=[b,a];
        if(y+.5<a[1] || y+.5>=b[1]) continue;
        intersections.push(a[0]+(y+.5-a[1])*(b[0]-a[0])/(b[1]-a[1]));
    }
    intersections.sort((a,b)=>a-b);
    const result=[];
    for(let i=0;i+1<intersections.length;i+=2) {
        result.push([Math.ceil(intersections[i]-.5),Math.ceil(intersections[i+1]-.5)]);
    }
    return result;
}

function polygons(element,texture) {
    const sx=texture.width/texture.getUVWidth(), sy=texture.display_height/texture.getUVHeight();
    const polygons=[],edges=new Map();
    for(const [key,face] of Object.entries(element.faces)) {
        if(Painter.getTextureToEdit(face.getTexture())!==texture) continue;
        let ids,points;
        if(element instanceof Mesh) {
            ids=face.getSortedVertices();
            if(ids.length<3) continue;
            points=ids.map(id=>face.uv[id]);
        } else {
            const [x,y,r,b]=face.uv;
            points=[[x,y],[r,y],[r,b],[x,b]];
        }
        const poly={key,face,points:points.map(([x,y])=>[x*sx,y*sy]),links:[]};
        polygons.push(poly);
        if(!ids) continue;
        ids.forEach((id,i)=>{
            const pair=[id,ids[(i+1)%ids.length]].sort();
            const hash=JSON.stringify(pair);
            const other=edges.get(hash);
            if(other && pair.every(v=>face.uv[v].every((n,k)=>Math.abs(n-other.face.uv[v][k])<1e-7))) {
                poly.links.push(other);
                other.links.push(poly);
            }
            edges.set(hash,poly);
        });
    }
    return polygons;
}

function pick(texture,x,y,data) {
    const matches=[];
    for(const el of data?[data.element]:Outliner.elements) {
        if(el.locked || !(el instanceof Mesh || el instanceof Cube)) continue;
        for(const polygon of polygons(el,texture)) {
            if(data ? polygon.key===data.face :
                spans(polygon.points,y).some(([l,r])=>x>=l && x<r)) matches.push({el,polygon});
        }
    }
    if(matches.length!==1) {
        Blockbench.showQuickMessage(matches.length?'Overlapping UVs. Pick in the 3D view.':'Tap inside a textured island');
        return;
    }
    const {el,polygon}=matches[0];
    const connected=new Set([polygon]);
    for(const poly of connected) for(const neighbor of poly.links) connected.add(neighbor);
    const rows=new Map(),faces=new Map();
    const width=texture.width,height=texture.display_height;
    let path='';
    for(const {points,key,face} of connected) {
        faces.set(key,{face,uv:JSON.stringify(face.uv)});
        path+='M'+points.map(p=>p.join(',')).join('L')+'Z';
        const ys=points.map(p=>p[1]);
        const bottom=Math.min(height,Math.ceil(Math.max(...ys)));
        for(let py=Math.max(0,Math.floor(Math.min(...ys)));py<bottom;py++) {
            for(const [l,r] of spans(points,py)) {
                if(l>=r || l>=width || r<=0) continue;
                if(!rows.has(py)) rows.set(py,[]);
                rows.get(py).push([l,r]);
            }
        }
    }
    if(!rows.size) {
        Blockbench.showQuickMessage('No texel centers inside this island');
        return;
    }
    for(const [py,row] of rows) {
        const merged=[];
        for(const span of row.sort((a,b)=>a[0]-b[0])) {
            const last=merged.at(-1);
            if(last && span[0]<=last[1]) last[1]=Math.max(last[1],span[1]);
            else merged.push(span);
        }
        rows.set(py,merged);
    }
    return Object.freeze({
        el,texture,path,viewBox:'0 0 '+width+' '+height,
        valid() {
            if(el.locked || !Outliner.elements.includes(el) || width!==texture.width ||
                height!==texture.display_height) return false;
            for(const [key,{face,uv}] of faces) {
                if(el.faces[key]!==face || Painter.getTextureToEdit(face.getTexture())!==texture ||
                    JSON.stringify(face.uv)!==uv) return false;
            }
            return true;
        },
        includes(hit) {return hit.element===el && faces.has(hit.face);},
        contains(px,py) {
            return px>=0 && px<width && py>=0 && py<height &&
                rows.get(Math.floor(py))?.some(([l,r])=>px>=l && px<r);
        }
    });
}

export const IslandLock={
    active:false,
    target:null,
    reset() {this.active=false;this.target=null;},
    setup(mirror) {
        Vue.observable(this);
        const choose=()=>{
            mirror.reset();
            this.active=true;
            this.target=null;
            if(!['brush_tool','eraser'].includes(Toolbox.selected.id)) BarItems.brush_tool.select();
            Blockbench.showQuickMessage('Tap an island in the texture panel or 3D view');
        };
        const menu=new Menu('tablet_island_menu',[
            {name:'Pick Another Island',icon:'select_all',click:choose},
            {name:'Turn Off Island Lock',icon:'lock_open',click:()=>this.reset()}
        ]);
        new Action('tablet_island_lock',{
            name:'Island Lock',icon:'lock',category:'paint',
            condition:()=>Modes.paint && !Format.image_editor,
            click:event=>this.active?menu.open(event?.currentTarget||event):choose()
        });
        Blockbench.on('unselect_project',()=>this.reset());
        Blockbench.on('unselect_mode',({mode})=>{if(mode.id==='paint') this.reset();});
    },
    start(texture,x,y,data) {
        if(!this.active || Toolbox.selected.id==='color_picker') return;
        if(!['brush_tool','eraser'].includes(Toolbox.selected.id)) {
            Blockbench.showQuickMessage('Use Brush or Eraser, or turn off Island Lock');
            return false;
        }
        const offset=(texture.currentFrame||0)*texture.display_height;
        if(!this.target) {
            this.target=pick(texture,Math.floor(x),Math.floor(y)-offset,data)||null;
            if(this.target) Blockbench.showQuickMessage('Island locked · Brush and Eraser');
            return false;
        }
        const island=this.target;
        if(!island.valid()) {
            this.target=null;
            Blockbench.showQuickMessage('UVs changed. Pick the island again.');
            return false;
        }
        if(texture!==island.texture || (data && !island.includes(data)) ||
            !island.contains(x,y-offset)) return false;
        return {texture,includes:island.includes,allows:(px,py)=>island.contains(px,py-offset)};
    }
};
