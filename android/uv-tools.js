// UV editing works in bitmap pixels, including when the project UV size differs.
(() => {
    const fail = message => { throw Error(message); };
    const gridKey='tablet.uvGrid', densityKey='tablet.density';
    const grid=()=>Number(localStorage.getItem(gridKey)) || 0;
    const round=(x,step)=>step ? Math.round(x/step)*step : x;
    const sub=(a,b)=>a.map((v,k)=>v-b[k]);
    const det=(a,b)=>a[0]*b[1]-a[1]*b[0];
    const area=([a,b,c])=>det(sub(b,a),sub(c,a));
    const coords=(nodes,k)=>nodes.map(v=>v.uv[k]);
    const bounds=(nodes,k)=>[Math.min(...coords(nodes,k)),Math.max(...coords(nodes,k))];
    const scaleFor=t=>t?[t.width/t.getUVWidth(),t.display_height/t.getUVHeight()]:[1,1];

    function selection() {
        if(Mesh.selected.length!==1) fail('Select one mesh.');
        const mesh=Mesh.selected[0];
        const keys=BarItems.selection_mode.value==='object' ? Object.keys(mesh.faces) : mesh.getSelectedFaces();
        const faces=keys.filter(k=>mesh.faces[k]?.vertices.length>=3);
        if(!faces.length) fail('Select UV faces or switch to Object mode.');
        if(faces.length>4096) fail('Select up to 4096 faces.');
        const tex=mesh.faces[faces[0]].getTexture() || null;
        if(faces.some(k=>(mesh.faces[k].getTexture()||null)!==tex)) fail('Select faces sharing one texture.');
        const scale=scaleFor(tex);
        const islands=window.tabletUnwrap.existing(mesh,faces,scale);
        const size=tex?[tex.width,tex.display_height]:[Project.texture_width,Project.texture_height];
        return {mesh,islands,scale,size};
    }

    function commit({mesh,islands,scale,size},title) {
        let changed=false;
        for(const island of islands) {
            for(const v of island.nodes) {
                if(v.uv.some((x,k)=>!Number.isFinite(x) || (UVEditor.isUVClamped() && (x< -1e-6 || x>size[k]+1e-6)))) {
                    fail('Outside the texture. Move the selection or reduce the density.');
                }
                if(Math.hypot(...sub(v.uv,v.original))>1e-7) changed=true;
            }
            for(const tri of island.tris) {
                const before=area(tri.map(v=>v.original)), after=area(tri.map(v=>v.uv));
                if(Math.abs(after)<1e-9 || before*after<0) fail('This would fold or collapse UVs. Try a different selection or grid.');
            }
        }
        if(!changed) return Blockbench.showQuickMessage('UVs already match');
        Undo.initEdit({elements:[mesh],uv_only:true});
        for(const island of islands) for(const f of island.faces) {
            for(const v of f.corners) mesh.faces[f.key].uv[v.id]=v.uv.map((x,k)=>x/scale[k]);
        }
        mesh.preview_controller.updateUV(mesh);
        UVEditor.loadData();
        Undo.finishEdit(title);
    }

    // Assign integer coordinates by walking across shared quad edges. Each
    // subsequent face lies on the other side of its neighbor's oriented edge.
    function rectangle(island,step) {
        const {faces,nodes}=island;
        if(faces.some(f=>f.corners.length!==4)) fail('Select a connected grid of quads without caps.');
        const first=faces[0].corners, [a,b,c]=first.map(v=>v.uv);
        const sign=Math.sign(area([a,b,c]));
        if(!sign) fail('Unwrap the selection first.');
        const d=sub(b,a);
        first[0].cell=[0,0];
        first[1].cell=Math.abs(d[0])>=Math.abs(d[1])?[Math.sign(d[0]),0]:[0,Math.sign(d[1])];
        for(const f of faces) {
            const ring=f.corners;
            const start=ring.findIndex((v,i)=>v.cell && ring[(i+1)%4].cell);
            if(start<0) fail('Select a continuous strip.');
            for(let j=0;j<4;j++) {
                const [p,q,r]=[0,1,2].map(i=>ring[(i+j+start)%4]);
                const [x,y]=sub(q.cell,p.cell);
                const next=[q.cell[0]-sign*y,q.cell[1]+sign*x];
                if(Math.abs(x)+Math.abs(y)!==1 || (r.cell && sub(r.cell,next).some(Boolean))) {
                    fail('This grid wraps or branches. Cut a seam first.');
                }
                r.cell=next;
            }
        }
        if(new Set(nodes.map(v=>v.cell.join(','))).size!==nodes.length) fail('Grid overlaps itself. Select a smaller strip.');
        for(const k of [0,1]) {
            const cells=nodes.map(v=>v.cell[k]), min=Math.min(...cells), count=Math.max(...cells)-min;
            const weights=Array.from({length:count},()=>[0,0]);
            for(const f of faces) f.corners.forEach((v,i)=>{
                const w=f.corners[(i+1)%4];
                if(v.cell[k]===w.cell[k]) return;
                const slot=weights[Math.min(v.cell[k],w.cell[k])-min];
                slot[0]+=Math.hypot(...sub(v.p,w.p)); slot[1]++;
            });
            const lengths=weights.map(([sum,n])=>sum/n), total=lengths.reduce((s,x)=>s+x,0);
            const [lo,hi]=bounds(nodes,k);
            const marks=[lo];
            for(const l of lengths) marks.push(marks.at(-1)+(hi-lo)*l/total);
            for(const v of nodes) v.uv[k]=round(marks[v.cell[k]-min],step);
        }
    }

    function density(islands) {
        let surface=0,texels=0;
        for(const chart of islands) for(const t of chart.tris) {
            const [a,b,c]=t.map(v=>v.p);
            const [x,y,z]=sub(b,a), [u,v,w]=sub(c,a);
            surface+=Math.hypot(y*w-z*v,z*u-x*w,x*v-y*u);
            texels+=Math.abs(area(t.map(n=>n.uv)));
        }
        if(!(surface>0 && texels>0)) fail('Unwrap the selection first.');
        return Math.sqrt(texels/surface);
    }
    if(typeof module!=='undefined') {module.exports={rectangle,density};return;}

    function chosen(mesh) {
        const ids=new Set([...mesh.getSelectedVertices(),...mesh.getSelectedEdges().flat()]);
        if(!ids.size) fail('Select mesh vertices or edges first.');
        return ids;
    }
    function straighten(k) {
        const edit=selection(), ids=chosen(edit.mesh);
        let aligned=false;
        for(const island of edit.islands) {
            const nodes=island.nodes.filter(v=>ids.has(v.id));
            if(nodes.length<2) continue;
            const value=round(coords(nodes,k).reduce((a,b)=>a+b,0)/nodes.length,grid());
            for(const v of nodes) v.uv[k]=value;
            aligned=true;
        }
        if(!aligned) fail('Select at least two UV vertices on the same island.');
        commit(edit,'Straighten UVs');
    }
    function pin(mode) {
        if(Mesh.selected.length!==1) fail('Select one mesh.');
        const mesh=Mesh.selected[0], pins=new Set(mesh.tablet_uv_pins);
        if(mode==='clear') pins.clear();
        else for(const id of chosen(mesh)) mode==='add'?pins.add(id):pins.delete(id);
        Undo.initEdit({elements:[mesh]});
        mesh.tablet_uv_pins=[...pins];
        Undo.finishEdit('Set Relax pins');
        UVEditor.loadData();
        Blockbench.showQuickMessage(pins.size+' vertices pinned for Relax');
    }
    function densityDialog() {
        const edit=selection(), current=density(edit.islands);
        const target=Number(localStorage.getItem(densityKey))||current;
        new Dialog('tablet_density_dialog',{
            title:'Texel Density',width:440,
            lines:['Current density · '+current.toFixed(3)+' pixels per model unit. Check atlas space after scaling.'],
            form:{
                mode:{type:'select',label:'Action',options:{match:'Match density',sample:'Remember selection as reference'},value:localStorage.getItem(densityKey)?'match':'sample'},
                target:{type:'number',label:'Pixels per unit',value:target,min:.00001,step:.01,condition:f=>f.mode==='match'}
            },
            onConfirm(form) {
                if(form.mode==='sample') {
                    localStorage.setItem(densityKey,current);
                    Blockbench.showQuickMessage('Reference saved · '+current.toFixed(3)+' px/unit');
                    return;
                }
                try {
                    if(!(form.target>0)) fail('Enter a positive density.');
                    const fresh=selection();
                    for(const chart of fresh.islands) {
                        const factor=form.target/density([chart]);
                        for(const k of [0,1]) {
                            const [lo,hi]=bounds(chart.nodes,k), center=(lo+hi)/2;
                            const extent=(hi-lo)*factor;
                            if(extent>fresh.size[k]+1e-6) fail('The island would exceed the texture. Lower the density.');
                            const pivot=Math.max(extent/2,Math.min(fresh.size[k]-extent/2,center));
                            for(const v of chart.nodes) v.uv[k]=pivot+(v.uv[k]-center)*factor;
                        }
                    }
                    commit(fresh,'Match texel density');
                } catch(e) {Blockbench.showQuickMessage(e.message);return false;}
            }
        }).show();
    }

    // Align drag increments to bitmap pixels. Snap the final coordinates
    // within the original undo transaction, avoiding degenerate faces.
    function finishDrag(elements,verticesOnly) {
        const step=grid();
        if(!step) return;
        const updates=[];
        for(const el of elements) {
            if(el.box_uv) continue;
            for(const key of UVEditor.getSelectedFaces(el)) {
                const face=el.faces[key];
                if(!face) continue;
                const scale=scaleFor(face.getTexture());
                const snap=(x,i)=>round(x*scale[i%2],step)/scale[i%2];
                if(el instanceof Mesh) {
                    const ids=face.getSortedVertices();
                    const next=ids.map(v=>verticesOnly && !el.getSelectedVertices().includes(v)?face.uv[v]:face.uv[v].map(snap));
                    for(let i=2;i<ids.length;i++) {
                        const tri=[0,i-1,i];
                        if(area(tri.map(j=>face.uv[ids[j]]))*area(tri.map(j=>next[j]))<=0) return;
                    }
                    updates.push(()=>ids.forEach((v,i)=>face.uv[v]=next[i]));
                } else if(el instanceof Cube) {
                    const uv=face.uv.map(snap);
                    if(uv[0]===uv[2] || uv[1]===uv[3]) return;
                    updates.push(()=>face.uv.replace(uv));
                }
            }
        }
        updates.forEach(apply=>apply());
        Canvas.updateView({elements,element_aspects:{uv:true}});
        UVEditor.loadData();
    }
    window.TabletUV={finishDrag,step:()=>grid(),scaleFor};
    window.addEventListener('load',()=>{
        new Property(Mesh,'array','tablet_uv_pins',{default:[]});
        const enabled=()=>Modes.edit && !!Mesh.selected.length;
        function register(id,name,icon,fn,condition=enabled) {
            const action=new Action('tablet_'+id,{name,icon,category:'uv',condition,click(){
                try {fn();} catch(e) {Blockbench.showQuickMessage(e.message);}
            }});
            MenuBar.addAction(action,'uv.2');
        }
        register('unpin_all','Clear Relax Pins','clear_all',()=>pin('clear'));
        register('unpin','Unpin for Relax','remove_circle_outline',()=>pin('remove'));
        register('pin','Pin for Relax','push_pin',()=>pin('add'));
        register('straight_v','Straighten Vertically','align_horizontal_center',()=>straighten(0));
        register('straight_h','Straighten Horizontally','align_vertical_center',()=>straighten(1));
        register('rectangle','Rectangularize UVs','grid_view',()=>{
            const edit=selection();
            for(const island of edit.islands) rectangle(island,grid());
            commit(edit,'Rectangularize UVs');
        });
        register('density','Texel Density','aspect_ratio',densityDialog);
        register('pixel_grid','Pixel Snapping','grid_on',()=>new Dialog('tablet_pixel_grid',{
            title:'Pixel Snapping',width:420,form:{step:{type:'select',label:'UV drag grid',
                options:{off:'Blockbench default',whole:'Whole pixels',half:'Half pixels'},
                value:grid()===1?'whole':grid()?'half':'off'}},
            onConfirm(f){localStorage.setItem(gridKey,{whole:1,half:.5,off:0}[f.step]);}
        }).show(),()=>Modes.edit);
    },{once:true});
})();
