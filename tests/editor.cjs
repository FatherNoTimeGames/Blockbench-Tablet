const {chromium} = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const origin = 'https://appassets.androidplatform.net/editor/';
(async () => {
  const browser = await chromium.launch({
    executablePath:process.env.CHROME,
    args:['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']
  });
  try {
    const page = await browser.newPage({viewport:{width:1280,height:800},hasTouch:true,isMobile:true});
    await page.route('**/*', route => {
      const address = route.request().url();
      if (!address.startsWith(origin)) return route.abort();
      const asset = path.resolve(process.argv[2], new URL(address).pathname.slice('/editor/'.length));
      return fs.existsSync(asset) && fs.statSync(asset).isFile()
        ? route.fulfill({path:asset}) : route.fulfill({status:404});
    });

    await page.addInitScript(()=>{
      const interval = window.setInterval;
      window.setInterval = (fn,ms,...args)=>{
        if(ms===300000 && fn.name==='autosave') window.tick=fn;
        return interval(fn,ms,...args);
      };
      window.calls=[];
      window.TabletProjectStorage={
        showLastExit(){window.showReport=true;},
        saveModel(){},recentProjects:()=>'[]',
        saveProject:(name,data,binary)=>calls.push({name,data,binary})
      };
      window.finish=detail=>dispatchEvent(new CustomEvent('tablet-project-save',{detail}));
    });
    await page.goto(origin+'index.html');
    await page.waitForFunction(() => window.Blockbench?.setup_successful);

    await page.evaluate(()=>{
      newProject(Formats.free);
      Project.texture_width=Project.texture_height=64;
      const vertices={a:[0,0,0],b:[4,0,0],c:[8,0,0],d:[0,4,0],e:[4,4,0],f:[8,4,0]};
      const points={a:[4,4],b:[9,4],c:[20,4],d:[4,12],e:[13,12],f:[20,12]};
      const faces={};
      for(const key of ['abed','bcfe'])faces[key]={vertices:[...key],uv:Object.fromEntries([...key].map(v=>[v,points[v].slice()]))};
      window.m=new Mesh({name:'test',vertices,faces}).init();m.select();
      BarItems.selection_mode.set('face');
      m.getSelectedFaces(true).replace(['abed','bcfe']);
      m.getSelectedVertices(true).replace(['b','e']);
      Canvas.updateAll();
    });

    const rows=await page.evaluate(()=>{
      for(const uv of Object.values(m.faces.bcfe.uv)) uv[0]+=32;
      BarItems.tablet_straight_v.trigger();
      return [m.faces.abed.uv.b[0],m.faces.abed.uv.e[0],m.faces.bcfe.uv.b[0],m.faces.bcfe.uv.e[0]];
    });
    const first=await page.evaluate(async()=>{
      window.tex=new Texture({name:'stone.png'}).add(false);
      tex.canvas.width=tex.canvas.height=4;
      tex.ctx.fillRect(1,1,2,2);
      tex.saved=false;
      await tex.save();
      return [tex.saved,calls.length];
    });
    console.log({rows,first});
    assert.deepEqual(rows,[11,11,43,43]);
    assert.deepEqual(first,[false,1]);
    const png=await page.evaluate(async()=>{
      finish(false);
      if(tex.saved)throw Error('Cancel marked saved');
      await tex.save();
      finish(true);
      return {file:calls[1],saved:tex.saved,expected:tex.canvas.toDataURL().split(',')[1]};
    });
    assert.equal(png.saved,true);
    assert.deepEqual(png.file,{name:'stone.png',binary:true,data:png.expected});
    await page.evaluate(()=>{
      Blockbench.export({name:'packed',extensions:['zip'],content:new Uint8Array([0,255,1]),savetype:'zip'});
      Blockbench.export({name:'info',extensions:['json'],content:'{"title":"柱"}'});
    });
    await page.waitForFunction(()=>calls.length===3);
    const pair=await page.evaluate(()=>{finish(true);return calls.slice(2)});
    assert.deepEqual(pair,[{name:'packed.zip',binary:true,data:'AP8B'},{name:'info.json',binary:false,data:'{"title":"柱"}'}]);
    await page.waitForFunction(()=>window.tick);
    const restored=await page.evaluate(async()=>{
      finish(true);
      Project.name='Pillar';
      const bone=new Group({name:'root'}).init();
      const clip=new Animation({name:'turn',length:1}).add(false);
      clip.select();
      const track=clip.getBoneAnimator(bone);
      track.createKeyframe({x:0,y:0,z:0},0,'rotation',false,false);
      track.createKeyframe({x:0,y:90,z:0},1,'rotation',false,false);
      Project.saved=false;
      const id=Project.uuid;
      const timeouts=new Map();
      const set=window.setTimeout,clear=window.clearTimeout;
      window.setTimeout=(fn,ms,...args)=>{
        if(fn.name!=='attempt')return set(fn,ms,...args);
        timeouts.set(fn,ms);
        return fn;
      };
      window.clearTimeout=key=>timeouts.delete(key)||clear(key);
      Undo.initEdit({elements:[m]});
      tick();tick();
      window.setTimeout=set;
      window.clearTimeout=clear;
      if(timeouts.size!==1) throw Error('Duplicate retry');
      Undo.cancelEdit();
      Project.saved=false;
      const ready=new Promise(resolve=>window.addEventListener('tablet-autosaves',resolve,{once:true}));
      [...timeouts.keys()][0]();
      await ready;
      TabletFiles.restore(id);
      await new Promise((resolve,reject)=>{
        const timer=setInterval(()=>{
          if(Project.uuid!==id){clearInterval(timer);resolve()}
        },50);
        setTimeout(()=>{clearInterval(timer);reject(Error('Restore timeout'))},4000);
      });
      return [Project.name, Project.saved, Animation.all[0]?.name, Animation.all[0]?.getBoneAnimator(Group.all[0])?.rotation.length, Mesh.all.length,Texture.all.length];
    });
    console.log(restored);
    assert.deepEqual(restored,['Pillar',false,'turn',2,1,1]);
    await page.reload();
    await page.waitForFunction(() => window.Blockbench?.setup_successful);
    await checkMeshTools(page);
    await page.reload();
    await page.waitForFunction(() => window.Blockbench?.setup_successful);
    await checkPaint(page);
    console.log('PASS');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

async function checkMeshTools(page) {
    await page.evaluate(()=>{
      newProject(Formats.free);
      window.m=new Mesh({name:'split',vertices:{a:[-9,0,0],b:[-2,0,0],c:[-2,0,8],d:[-9,0,8],e:[2,0,0],f:[9,0,0],g:[9,1,8],h:[2,0,8]},faces:{one:{vertices:['a','b','c','d']},two:{vertices:['e','f','g','h']}}}).init();
      m.select();
      BarItems.selection_mode.set('face');
      m.getSelectedFaces(true).replace(['one','two']);
      Canvas.updateAll();
      BarItems.tablet_flatten.trigger();
      Dialog.open.setFormValues({axis:'y'});
      Dialog.open.confirm();
      if(Object.values(m.vertices).some(p=>p[1]!==.125)) throw Error('flatten');
      Undo.undo();
      if(m.vertices.g[1]!==1)throw Error('undo');
      window.screenCoords=ids=>{
        let p=Preview.selected,r=p.canvas.getBoundingClientRect();
        let v=new THREE.Vector3();
        for(const id of ids) v.add(new THREE.Vector3().fromArray(m.vertices[id]));
        v.divideScalar(ids.length).applyMatrix4(m.mesh.matrixWorld).project(p.camera);
        let x=r.left+(1+v.x)*r.width/2,y=r.top+(1-v.y)*r.height/2;
        const hit=p.raycast(new PointerEvent('pointerdown',{clientX:x,clientY:y,pointerType:'pen'}));
        return [x,y,hit?.vertex,hit?.vertices,hit?.type]
      };
    });
    const client=await page.context().newCDPSession(page);
    const pen=(type,x,y)=>client.send('Input.dispatchMouseEvent',{type,pointerType:'pen',button:'left',buttons:type==='mouseReleased'?0:1,clickCount:1,x,y,force:.5});
    await checkSelectionAndSeams(page,pen);
    for (const kind of ['vertex','edge']){
      await page.evaluate(kind=>{
        BarItems.selection_mode.set(kind);
        m.getSelectedFaces(true).empty();
        m.getSelectedVertices(true).empty();
        m.getSelectedEdges(true).empty();
        Canvas.updateAll();updateSelection();
      },kind);
      await page.waitForTimeout(350);
      for(const ids of kind==='edge'?[['b','c'],['e','h']]:[['b'],['e']]){
        const point=await page.evaluate(ids=>screenCoords(ids),ids);
        assert.equal(point[4],kind==='edge'?'line':'vertex');
        await pen('mousePressed',point[0],point[1]);
        await pen('mouseReleased',point[0],point[1]);
        if(ids[0]==='b') await page.evaluate(kind=>{
          BarItems[kind==='edge'?'tablet_merge_edges':'tablet_merge_vertices'].trigger();
        },kind);
      }
      const result=await page.evaluate(()=>[Object.keys(m.vertices),m.faces.one.vertices,m.vertices.e, Object.keys(m.faces.one.uv)]);
      assert(!result[0].includes('b')&&result[1].includes('e')&&result[3].includes('e'));
      if(kind==='edge') assert(!result[0].includes('c')&&result[1].includes('h'));
      assert.deepEqual(result[2],[2,0,0]);
      await page.evaluate(()=>Undo.undo());
      assert.equal(await page.evaluate(()=>Object.keys(m.vertices).length),8);
    }
    for(const pointer of ['pen','touch','mouse']) {
      const [x,y]=await page.evaluate(pointer=>{
        Pressing.overrides.ctrl=pointer!=='mouse';
        const r=Preview.selected.canvas.getBoundingClientRect();
        return [r.left+30,r.top+40];
      },pointer);
      const drag=(type,x,y)=>pointer==='touch'
        ? client.send('Input.dispatchTouchEvent',{
            type:({mousePressed:'touchStart',mouseMoved:'touchMove',mouseReleased:'touchEnd'})[type],
            touchPoints:type==='mouseReleased'?[]:[{x,y,id:1}]
          })
        : client.send('Input.dispatchMouseEvent',{
            type,pointerType:pointer,modifiers:pointer==='mouse'?2:0,button:'left',
            buttons:type==='mouseReleased'?0:1,clickCount:1,x,y
          });
      await drag('mousePressed',x,y);
      await drag('mouseMoved',x+10,y+9);
      const active=await page.evaluate(()=>{
        const s=Preview.selected.selection;
        return s.box.isConnected && s.activated && s.box.offsetWidth>0;
      });
      assert(active,pointer+' should show the box on its first move');
      await drag('mouseReleased',x+10,y+9);
      assert(!await page.evaluate(()=>Preview.selected.selection.box.isConnected));
    }
}

async function checkPaint(page) {
  await page.evaluate(async()=>{
    BarItems.tablet_last_exit.trigger();
    if(!window.showReport) throw Error('Exit report action');
    newProject(Formats.free);
    Project.texture_width=Project.texture_height=32;
    const cube=new Cube({box_uv:false}).init().select();
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=32;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#00ff00';
    ctx.fillRect(0,0,32,32);
    ctx.fillStyle='#ff0000';
    ctx.fillRect(6,6,4,4);
    const tex=new Texture({name:'test.png',width:32,height:32});
    tex.fromDataURL(canvas.toDataURL()).add(false).select();
    await tex.img.decode();
    cube.applyTexture(tex,true);
    Modes.options.paint.select();
    BarItems.selection_tool.select();
    Prop.active_panel='uv';
    Canvas.updateAll();
    const denied=async()=>{throw Error('System clipboard unavailable')};
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{read:denied,write:denied}});
  });
  await page.waitForTimeout(400);
  const client=await page.context().newCDPSession(page);
  const frame=await page.locator('#uv_frame').boundingBox();
  const pen=(type,n)=>client.send('Input.dispatchMouseEvent',{
    type,pointerType:'pen',button:type==='mouseMoved'?'none':'left',
    buttons:type==='mouseReleased'?0:1,clickCount:1,
    x:frame.x+(n+.5)*frame.width/32,y:frame.y+(n+.5)*frame.height/32
  });
  async function drag(a,b) {
    await pen('mousePressed',a);
    await pen('mouseMoved',b);
    await pen('mouseReleased',b);
  }
  await drag(5,11);
  await page.evaluate(()=>{
    const event=new KeyboardEvent('keydown',{ctrlKey:true});
    BarItems.copy.trigger(event);
    BarItems.paste.trigger(event);
  });
  await page.waitForFunction(()=>Texture.selected.selected_layer?.in_limbo);
  const offset=()=>page.evaluate(()=>Texture.selected.selected_layer.offset.slice());
  const start=await offset();
  await drag(8,19);
  assert.deepEqual(await offset(),start.map(x=>x+11));
  await page.locator('.uv_layer_limbo_options button').last().click();
  const colors=await page.evaluate(()=>[7,18].map(i=>[...Texture.selected.ctx.getImageData(i,i,1,1).data]));
  assert.deepEqual(colors,[[255,0,0,255],[255,0,0,255]]);
  await page.evaluate(()=>{
    const tex=Texture.selected;
    tex.activateLayers(false);
    const layer=tex.layers[0];
    layer.setSize(257,129);
    const states=[layer.canvas.toDataURL()];
    const begin=Undo.index;
    for(let i=0;i<24;i++) {
      Undo.initEdit({layers:[layer],bitmap:true});
      layer.ctx.fillStyle='#5599cc';
      layer.ctx.fillRect(i*11,i*5,4,4);
      if(i===23) layer.ctx.clearRect(256,128,1,1);
      Undo.finishEdit('Test history');
      states.push(layer.canvas.toDataURL());
    }
    if(Undo.index!==begin+24) throw Error('Short paint history');
    for(let i=23;i>=0;i--) {
      Undo.undo();
      if(layer.canvas.toDataURL()!==states[i]) throw Error('Undo mismatch '+i);
    }
    for(let i=1;i<=24;i++) {
      Undo.redo();
      if(layer.canvas.toDataURL()!==states[i]) throw Error('Redo mismatch '+i);
    }
  });
}

async function checkSelectionAndSeams(page,pen) {
    const tap=async ids=>{
        const [x,y,,edge,type]=await page.evaluate(ids=>screenCoords(ids),ids);
        assert.equal(type,'line');
        assert.deepEqual(edge.sort(),ids.slice().sort());
        await pen('mousePressed',x,y);
        await pen('mouseReleased',x,y);
    };
    const edge=['b','c'], other=['e','h'];
    const mark=ids=>page.evaluate(ids=>m.getSeam(ids) || null,ids);
    const coords=()=>page.evaluate(()=>JSON.stringify([m.origin,m.vertices]));
    const original=await coords();
    const defaults=await page.evaluate(()=>['pixel_grid','painting_grid','double_click_switch_tools'].map(k=>settings[k].value));
    assert.deepEqual(defaults,[false,false,false]);
    await page.evaluate(()=>{
        BarItems.move_tool.select();
        Preview.selected.canvas.dispatchEvent(new MouseEvent('dblclick',{bubbles:true,detail:2}));
    });
    assert.equal(await page.evaluate(()=>Toolbox.selected.id),'move_tool');
    await page.locator('#tablet-dock [toolbar_item=tablet_select_tool]').click({timeout:3500});
    await page.evaluate(()=>{
        BarItems.selection_mode.change('edge');
        Canvas.updateAll();updateSelection();
    });
    await page.waitForTimeout(250);
    assert.deepEqual(await page.evaluate(()=>[Toolbox.selected.id,Transformer.visible]),['tablet_select_tool',false]);
    await tap(edge);
    assert.deepEqual(await page.evaluate(()=>m.getSelectedEdges().map(e=>e.slice().sort())),[edge]);
    const [x,y]=await page.evaluate(()=>screenCoords(['b','c']));
    await pen('mousePressed',x,y);
    await pen('mouseMoved',x+30,y+18);
    await pen('mouseReleased',x+30,y+18);
    assert.equal(await coords(),original);
    assert.deepEqual(await page.evaluate(()=>{
        BarItems.seam_tool.select();updateSelection();
        return [BarItems.select_seam.values,BarItems.select_seam.getNameFor('divide'),BarItems.select_seam.value];
    }),[['divide','join'],'Cut','divide']);
    await tap(edge);
    assert.equal(await mark(edge),'divide');
    await page.evaluate(()=>Undo.undo());
    assert.equal(await mark(edge),null);
    await page.evaluate(()=>Undo.redo());
    assert.equal(await mark(edge),'divide');
    await tap(edge);
    assert.equal(await mark(edge),'join');
    await tap(edge);
    assert.equal(await mark(edge),'divide');
    await page.locator('[toolbar_item=select_seam] .bb-select:visible').click({timeout:3000});
    await page.locator('li').filter({hasText:/^Join$/}).last().click({timeout:3000});
    assert.equal(await mark(edge),'divide');
    await tap(other);
    assert.equal(await mark(other),'join');
    await tap(other);
    assert.equal(await mark(other),'divide');
    await tap(other);
    assert.equal(await mark(other),'join');
    assert.equal(await page.evaluate(()=>BarItems.select_seam.value),'join');
    const menu=page.locator('.preview .tablet-options:visible').first();
    const cut=page.locator('li[menu_item=tablet_cut_seam]');
    const useMenu=async()=>{
        await menu.click({timeout:3000});
        assert.equal(await cut.locator('span').first().innerText(),'Cut Seam');
        await cut.click({timeout:3000});
    };
    // A loop can repeat its first edge, including in reverse order.
    const before=await page.evaluate(()=>{
        BarItems.tablet_select_tool.select();
        m.getSelectedEdges(true).replace([['a','b'],['b','c'],['c','d'],['d','a'],['b','a'],['e','h']]);
        m.getSelectedVertices(true).replace(['a','b','c','d','e','h']);
        updateSelection();
        return {...m.seams};
    });
    await useMenu();
    assert.deepEqual(await page.evaluate(()=>({...m.seams})),{
        a_b:'divide',b_c:'join',c_d:'divide',a_d:'divide',e_h:'divide'
    });
    await page.evaluate(()=>Undo.undo());
    assert.deepEqual(await page.evaluate(()=>({...m.seams})),before);
    await page.evaluate(()=>Undo.redo());
    await tap(other);
    await useMenu();
    assert.equal(await mark(other),'join');
    assert.equal(await mark(edge),'join');
    await page.evaluate(()=>BarItems.selection_mode.change('face'));
    await menu.click({timeout:3000});
    assert.equal(await cut.count(),0);
    await page.keyboard.press('Escape');
    assert.equal(await coords(),original);
    await page.evaluate(()=>{
        BarItems.move_tool.select();
        BarItems.selection_mode.change('object');
        updateSelection();
    });
    assert.equal(await page.evaluate(()=>Transformer.visible),true);
    console.log('PASS select-only, double click, seam modes, mixed loop, context menu and undo');
}
