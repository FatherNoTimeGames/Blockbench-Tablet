(() => {
    const canvas = (w,h) => {
        const c=document.createElement('canvas');
        c.width=w; c.height=h;
        return c;
    };
    const tile=canvas(32,32), paint=tile.getContext('2d');
    paint.fillStyle='#cedce4'; paint.fillRect(0,0,32,32);
    paint.fillStyle='#466179'; paint.fillRect(0,0,16,16); paint.fillRect(16,16,16,16);

    function polygon(ctx,points) {
        ctx.beginPath();
        points.forEach(([x,y],i)=>i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
        ctx.closePath();
    }

    // A separate software preview keeps the real materials and selection untouched.
    function showChecker(canvas, islands, yaw, pitch, width, height) {
        const ctx=canvas.getContext('2d');
        ctx.clearRect(0,0,canvas.width,canvas.height);
        const nodes=islands.flatMap(chart=>chart.nodes);
        const center=[0,1,2].map(i=>{
            let min=Infinity,max=-Infinity;
            for(const v of nodes) { min=Math.min(min,v.p[i]); max=Math.max(max,v.p[i]); }
            return (min+max)/2;
        });
        let radius=0;
        for(const v of nodes) {
            const [x,y,z]=v.p.map((n,i)=>n-center[i]);
            const depth=z*Math.cos(yaw)-x*Math.sin(yaw);
            v.screen=[x*Math.cos(yaw)+z*Math.sin(yaw),depth*Math.sin(pitch)-y*Math.cos(pitch)];
            v.depth=depth*Math.cos(pitch)+y*Math.sin(pitch);
            radius=Math.max(radius,Math.hypot(x,y,z));
        }
        const scale=canvas.height*0.46/radius, step=512/Math.max(width,height);
        const triangles=islands.flatMap(i=>i.tris);
        const depth=t=>t[0].depth+t[1].depth+t[2].depth;
        triangles.sort((a,b)=>depth(a)-depth(b));
        const pattern=ctx.createPattern(tile,'repeat');
        ctx.save();
        ctx.translate(canvas.width/2,canvas.height/2);
        ctx.scale(scale,scale);
        for(const tri of triangles) {
            const [a,b,c]=tri.map(n=>n.screen);
            const uv=tri.map(v=>v.uv.map(n=>n*step));
            const [[u,v],[s,t],[p,q]]=uv;
            const det=(s-u)*(q-v)-(p-u)*(t-v);
            const col=a.map((x,i)=>((b[i]-x)*(q-v)-(c[i]-x)*(t-v))/det);
            const row=a.map((x,i)=>((c[i]-x)*(s-u)-(b[i]-x)*(p-u))/det);
            ctx.save();
            ctx.transform(...col,...row,a[0]-u*col[0]-v*row[0],a[1]-u*col[1]-v*row[1]);
            polygon(ctx,uv);
            ctx.fillStyle=pattern;
            ctx.fill();
            ctx.restore();
        }
        ctx.restore();
    }

    function openUnwrap() {
        if(Mesh.selected.length!==1) return Blockbench.showQuickMessage('Select one mesh to unwrap.');
        const mesh=Mesh.selected[0];
        const selected=mesh.getSelectedFaces().slice();
        const all=Object.keys(mesh.faces).filter(k=>mesh.faces[k].vertices.length>=3);
        const partial=BarItems.selection_mode.value==='face' && selected.length>0;
        const first=mesh.faces[partial?selected[0]:all[0]];
        if(!first) return Blockbench.showQuickMessage('Select a mesh with faces.');
        const tex=first.getTexture() || null;
        const w=tex?.width || Project.texture_width, h=tex?.display_height || Project.texture_height;
        const uvW=tex?.getUVWidth() || Project.texture_width, uvH=tex?.getUVHeight() || Project.texture_height;
        const view=canvas(440,400), map=canvas(440,400);
        const pair=document.createElement('div'), message=document.createElement('div');
        pair.style.cssText='display:flex;gap:8px;justify-content:center;margin:8px 0';
        for(const c of [map,view]) {
            c.style.cssText='width:46%;max-width:28vh;height:auto;background:#202530;touch-action:none';
            pair.append(c);
        }
        message.style.cssText='white-space:pre-line;min-height:3em;line-height:1.4';
        let yaw=.57,pitch=.28,drag,plan,previous;
        function draw() {
            if(!plan) return;
            const {islands,width,height,x,y}=plan;
            const ctx=map.getContext('2d');
            ctx.clearRect(0,0,map.width,map.height);
            const scale=Math.min(420/w,380/h);
            ctx.save();
            ctx.translate((map.width-w*scale)/2,(map.height-h*scale)/2);
            ctx.scale(scale,scale);
            ctx.lineWidth=1.5/scale;
            if(tex?.canvas) {
                ctx.globalAlpha=.48;
                ctx.imageSmoothingEnabled=false;
                ctx.drawImage(tex.canvas,0,0,w,h,0,0,w,h);
                ctx.globalAlpha=1;
            }
            ctx.strokeStyle='#8094aa';
            ctx.strokeRect(0,0,w,h);
            ctx.translate(x,y);
            ctx.strokeStyle='#fff';
            ctx.strokeRect(0,0,width,height);
            islands.forEach((chart,i)=>{
                ctx.fillStyle='hsla('+((185+i*107)%360)+',76%,56%,0.54)';
                for(const f of chart.faces) {
                    polygon(ctx,f.corners.map(v=>v.uv));
                    ctx.fill();ctx.stroke();
                }
            });
            ctx.restore();
            showChecker(view,islands,yaw,pitch,width,height);
        }
        view.onpointerdown=e=>{
            view.setPointerCapture(e.pointerId);
            drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch};
        };
        view.onpointermove=e=>{
            if(drag?.id!==e.pointerId || !plan) return;
            yaw=drag.yaw+(e.clientX-drag.x)*.018;
            pitch=Math.max(-1.56,Math.min(1.56,drag.pitch+(e.clientY-drag.y)*.018));
            showChecker(view,plan.islands,yaw,pitch,plan.width,plan.height);
        };
        view.onlostpointercapture=()=>drag=null;

        function preview(form) {
            plan=null;
            try {
                const keys=form.scope==='selected'?selected:all;
                if(keys.some(k=>(mesh.faces[k].getTexture()||null)!==tex)) {
                    throw Error('Select faces sharing one texture in Face mode.');
                }
                const [x,y]=form.offset, [width,height]=form.size;
                if(!(x>=0 && y>=0 && width>0 && height>0 && x+width<=w && y+height<=h)) {
                    throw Error('Keep the region inside '+w+' × '+h+' pixels.');
                }
                const axis=form.method==='pillar'?'xyz'.indexOf(form.axis):-1;
                const turn=['back','quarter','half','last'].indexOf(form.turn);
                const options={axis,back:Math.PI+turn*Math.PI/2,width,height,gap:form.gap};
                const signature=JSON.stringify([form.scope,options]);
                if(previous?.signature!==signature) {
                    previous={signature,islands:window.tabletUnwrap(mesh,keys,options)};
                }
                const islands=previous.islands;
                plan={islands,x,y,width,height};
                draw();
                message.style.color='';
                message.textContent=keys.length+' faces · '+islands.length+' UV island'+(islands.length===1?'':'s')+
                    ' · Drag the checker to rotate.\nOnly UVs move. Choose an unused region to avoid other UVs.';
            } catch(error) {
                plan=null;
                for(const c of [map,view]) c.getContext('2d').clearRect(0,0,c.width,c.height);
                message.style.color='#ffad87';
                message.textContent=error.message;
            }
        }
        const pillar=f=>f.method==='pillar';
        const vector={type:'vector',dimensions:2,min:0,step:1,force_step:true};
        const dialog=new Dialog('tablet_unwrap_dialog',{
            title:'Unwrap Mesh',width:550,form_first:true,
            form:{
                scope:{label:'Faces',type:'select',options:partial?{selected:'Selected faces',all:'Whole mesh'}:{all:'Whole mesh'},value:partial?'selected':'all'},
                method:{label:'Method',type:'select',options:{pillar:'Pillar · automatic cut and caps',seams:'Marked seams · conformal'},value:Toolbox.selected.id==='seam_tool'?'seams':'pillar'},
                axis:{label:'Pillar axis',type:'select',options:{y:'Y · upright',x:'X',z:'Z'},value:'y',condition:pillar},
                turn:{label:'Rotate cut',type:'select',options:{back:'0°',quarter:'90°',half:'180°',last:'270°'},value:'back',condition:pillar},
                offset:{...vector,label:'Top left (px)',value:[0,0]},
                size:{...vector,label:'Region size (px)',value:[w,h],min:1},
                gap:{label:'Padding (px)',type:'number',min:0,step:1,force_step:true,value:1}
            },
            lines:[pair,message],
            onOpen(){preview(this.getFormResult());},
            onFormChange:preview,
            onConfirm(form) {
                preview(form);
                if(!plan) return false;
                if (!Mesh.all.includes(mesh)) return false;
                Undo.initEdit({elements:[mesh],uv_only:true});
                for(const chart of plan.islands) for(const f of chart.faces) {
                    for(const v of f.corners) mesh.faces[f.key].uv[v.id]=[
                        (v.uv[0]+plan.x)*uvW/w,(v.uv[1]+plan.y)*uvH/h
                    ];
                }
                mesh.preview_controller.updateUV(mesh);
                UVEditor.loadData();
                Undo.finishEdit('Unwrap mesh');
            }
        });
        dialog.show();
    }
    window.addEventListener('load',()=>{
        const action=new Action('tablet_unwrap',{
            name:'Unwrap Mesh',icon:'map',category:'uv',
            condition:()=>Modes.edit && Mesh.selected.length>0,
            click:openUnwrap
        });
        MenuBar.addAction(action,'mesh.0');
        MenuBar.addAction(action,'uv.0');
    },{once:true});
})();
