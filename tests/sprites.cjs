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
    page.setDefaultTimeout(8000);
    const errors=[];
    page.on('pageerror',e=>{ if(e.stack || e.message!=='Object') errors.push(e.stack || e.message); });
    const out=path.resolve(process.argv[3]||'build');
    fs.mkdirSync(out,{recursive:true});
    const screen=name=>page.screenshot({path:path.join(out,name+'.png')});
    const file=await page.evaluate(require('./sprite-model.cjs'));
    fs.writeFileSync(path.join(out,'Dune-Courier.bbmodel'),file);
    await page.waitForTimeout(350);
    await screen('Courier-Model');
    const trigger=()=>page.evaluate(()=>BarItems.tablet_bake_sprites.trigger());
    const ready=async()=>{
      await page.waitForFunction(()=>document.querySelector('#bs-bake:enabled') || document.querySelector('#bs-info.bs-error'));
      const msg=await page.locator('#bs-info').innerText();
      assert.match(msg,/PNG/);
    };
    const open=async()=>{await trigger(); await ready()};
    const set=async (values,valid=true)=>{
      await page.evaluate(values=>{
        const fields=document.querySelector('#bb-sprites fieldset').elements;
        for(const [name,value] of Object.entries(values)) {
          const f=fields[name];
          if (f.type==='checkbox') f.checked=value; else f.value=value;
          f.dispatchEvent(new Event('input',{bubbles:true}));
        }
      },values);
      if(valid) await ready();
      else await page.waitForSelector('#bs-info.bs-error');
    };
    const state=()=>page.evaluate(()=>JSON.stringify({
      project:Project.uuid, saved:Project.saved, undo:Undo.index, mode:Mode.selected.id,
      camera:Preview.selected.camera.matrixWorld.elements, target:Preview.selected.controls.target,
      selection:Outliner.selected.map(x=>x.uuid), time:Timeline.time, playing:Timeline.playing,
      clip:Animation.selected?.uuid, tool:Toolbox.selected.id,
      elements:Outliner.elements.map(e=>[e.visibility,e.mesh.matrixWorld.elements]),
      settings:[settings.shading.value,settings.antialiasing.value,Project.view_mode],
      surface:[Screencam.NoAAPreview.canvas.width,Screencam.NoAAPreview.canvas.height]
    }));
    const bake=async(name,success=true)=>{
      const before=await page.evaluate(()=>calls.length);
      const expected=await page.evaluate(()=>{
        const panel=document.querySelector('#bb-sprites');
        const f=panel.querySelector('fieldset').elements;
        const canvas=panel.querySelector('canvas');
        return {w:canvas.width,h:canvas.height,rows:Number(f.count.value),pad:Number(f.pad.value),solid:f.solid.checked};
      });
      const start=Date.now();
      await page.locator('#bs-bake').tap();
      await page.waitForFunction(n=>calls.length>n,before,{timeout:30000});
      const result=await page.evaluate(async ({success,expected})=>{
        const data=calls.at(-1);
        finish(success);
        const img=new Image();
        img.src='data:image/png;base64,'+data.data;
        await img.decode();
        const c=document.createElement('canvas');
        c.width=img.width;c.height=img.height;
        const ctx=c.getContext('2d');
        ctx.drawImage(img,0,0);
        const pixels=ctx.getImageData(0,0,c.width,c.height).data;
        if(!expected.solid) {
          for(let row=0; row<expected.rows; ++row) {
            let count=0;
            for(let y=0;y<expected.h;++y) for(let x=0;x<c.width;++x) {
              const offset=((row*expected.h+y)*c.width+x)*4;
              if(!pixels[offset+3]) continue;
              if(Math.min(x,y,c.width-1-x,expected.h-1-y)<expected.pad) throw Error('Clipped cell '+row);
              count++;
            }
            if(!count) throw Error('Empty cell '+row);
          }
        }
        return {...data,w:c.width,h:c.height,first:[...pixels.slice(0,4)],
          opaque:pixels.some((v,i)=>i%4===3&&v===255),semi:pixels.some((v,i)=>i%4===3&&v>0&&v<255)};
      },{success,expected});
      assert.deepEqual([result.w,result.h],[expected.w,expected.h*expected.rows]);
      assert(result.binary && result.opaque);
      assert.match(result.name,/\.png$/);
      fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(result.data,'base64'));
      console.log(name,result.w,result.h,Date.now()-start+'ms');
      return result;
    };
    const equip=async spear=>page.evaluate(spear=>{
      for(const g of Group.all.filter(g=>['Sword','Spear'].includes(g.name))) {
        g.visibility=(g.name==='Spear')===spear;
        for(const child of g.children) child.visibility=g.visibility;
      }
      Canvas.updateAll();
    },spear);
    const baseline=await state();
    await page.getByText('File',{exact:true}).first().tap();
    await page.locator('li[menu_item=export]').tap();
    await page.locator('li[menu_item=tablet_bake_sprites]').tap();
    await ready();
    await page.locator('[data-view="1"]').tap();
    await ready();
    await screen('Bake-Sprite-Sheet');
    await page.locator('#bs-next').tap();
    assert.match(await page.locator('#bs-view').innerText(),/90°/);
    await page.locator('#bs-prev').tap();
    await page.locator('[data-view="0"]').tap();
    await ready();
    const first=await bake('Courier-8');
    assert.deepEqual([first.w,first.h,first.first[3],first.semi],[128,1024,0,false]);
    assert.equal(await state(),baseline);
    await page.evaluate(()=>{Cube.all[0].select();Canvas.updateAll()});
    await open();
    const repeat=await bake('Selected',false);
    assert.equal(repeat.data===first.data,true,'selection or repeated bake changed pixels');
    await open();
    for(const preset of ['Eye level','Pixel isometric 2:1','True isometric','High angle','Top-down','Custom']) {
      await set({preset});
      if(preset==='Custom') await set({elevation:19.5,start:17.5});
      const name=preset.split(' ')[0];
      await bake(name);
      await open();
    }
    await set({preset:'Three-quarter',start:0,count:32,w:128,h:256});
    const before=await page.evaluate(()=>calls.length);
    await page.evaluate(()=>{
      document.querySelector('#bs-bake').click();
      requestAnimationFrame(()=>requestAnimationFrame(()=>document.querySelector('#bs-cancel').click()));
    });
    await page.waitForFunction(()=>document.querySelector('#bs-info').textContent.includes('Stopped'));
    assert.equal(await page.evaluate(()=>calls.length),before);
    await set({w:0},false);
    await set({w:128,pad:64},false);
    await set({pad:4,h:512},false);
    await set({w:64,h:64,elevation:95},false);
    await set({elevation:30});
    for(const count of [32,16,4,2,1]) {
      await set({count});
      const sheet=await bake('Count-'+count);
      assert.deepEqual([sheet.w,sheet.h],[64,64*count]);
      await open();
    }
    await set({w:256,h:192,solid:true,color:'#39455b',smooth:true,anchor:'center'});
    const solid=await bake('Solid');
    assert.deepEqual(solid.first,[57,69,91,255]);
    await open();
    await set({solid:false,anchor:'ground',count:8,w:128,h:128});
    const smooth=await bake('Smooth');
    assert(smooth.semi);
    await equip(false);
    await open();
    await set({smooth:false});
    await page.locator('[name=locked]').tap();
    await ready();
    const sword=await bake('Sword');
    await equip(true);
    await open();
    const spear=await bake('Spear');
    assert(spear.h>sword.h);
    await equip(false);
    await open();
    assert.equal((await bake('Auto')).data===sword.data,true);
    await equip(true);
    await open();
    await set({crop:'expand'});
    const large=await bake('Large');
    await equip(false);
    await open();
    const expanded=await bake('Expand');
    assert.deepEqual([expanded.w,expanded.h],[large.w,large.h]);
    await equip(true);
    await open();
    await page.locator('[name=locked]').tap();
    await ready();
    await page.locator('#bs-cancel').tap();
    await page.evaluate(()=>{
      Modes.options.animate.select();
      Animation.all[0].select();
      Timeline.setTime(.25);
      Animator.preview();
    });
    await page.waitForTimeout(220);
    const paused=await state();
    await open();
    const pose=await bake('Stride');
    assert.equal(await state(),paused);
    await open();
    await set({rest:true});
    const bind=await bake('Rest');
    assert.equal(await state(),paused);
    assert(pose.data!==bind.data,'current pose identical to rest pose');
    assert(bind.data===first.data,'rest pose differs from original');
    await page.evaluate(file=>{
      Codecs.project.load(JSON.parse(file),{name:'Dune-Courier.bbmodel',path:'Dune-Courier.bbmodel',no_file:true});
    },file);
    await page.waitForFunction(()=>!!Texture.all[0]?.img.naturalWidth);
    await page.waitForTimeout(200);
    await open();
    const reloaded=await bake('Reopened');
    assert(reloaded.data===first.data,'reopening the example changed the model');
    await open();
    const pen=await page.context().newCDPSession(page);
    const rect=await page.locator('[data-view="7"]').boundingBox();
    for(const type of ['mousePressed','mouseReleased']) {
      await pen.send('Input.dispatchMouseEvent',{type,pointerType:'pen',x:rect.x+rect.width/2,
        y:rect.y+rect.height/2,button:'left',buttons:type==='mousePressed'?1:0,clickCount:1,force:.5});
    }
    await ready();
    assert.equal(await page.locator('[name=start]').inputValue(),'315');
    await page.locator('#bs-zoom').tap();
    assert.equal(await page.locator('#bs-zoom').innerText(),'1×');
    await page.setViewportSize({width:480,height:800});
    await page.waitForTimeout(180);
    await screen('Compact');
    await page.setViewportSize({width:1280,height:800});
    await set({count:1,w:1024,h:1024,pad:20,smooth:true});
    await bake('Portrait');
    await open();
    await set({smooth:false,count:8,w:256,h:256,pad:6,start:0});
    await bake('High-Resolution');
    await open();
    await set({w:64,h:64,pad:2});
    await bake('Small');
    await open();
    await set({start:0,w:128,h:128,pad:4});
    await page.keyboard.press('Escape');
    await page.waitForSelector('#bb-sprites',{state:'detached'});
    const heap=async()=>{
      await pen.send('HeapProfiler.collectGarbage');
      const data=await pen.send('Runtime.getHeapUsage');
      return [data.usedSize,data.backingStorageSize];
    };
    const begin=await heap();
    for(let i=0;i<4;i++){
      await open();
      assert.equal((await bake('Repeat')).data===first.data,true);
      await page.evaluate(()=>calls.pop());
    }
    console.log('Heap and backing bytes',begin,await heap());
    // Generic props and non-humanoid silhouettes exercise off-center pivots and hidden geometry.
    for (const name of ['Cargo','Bird']) {
      await page.evaluate(name=>{
        newProject(Formats.free);
        Project.name=name;
        function box(x,y,z,w,h,d,color,tilt=0) {
          return new Cube({origin:[x,y,z],rotation:[tilt,0,0],color,
            from:[x-w/2,y-h/2,z-d/2],to:[x+w/2,y+h/2,z+d/2]}).init();
        }
        if(name==='Cargo'){
          box(0,4,0,12,8,7,3);
          box(0,8,0,13,1,8,1);
          for(const x of [-4,4])box(x,4,0,1,8.5,7.6,6);
          box(0,6,-3.8,2,3,1,4);
        } else {
          box(0,4,0,4,4,7,6);
          box(0,7,-2,3,3,3,1);
          box(0,6.7,-4,2,1,2,4);
          box(0,5,4,2,1,4,7,-24);
          for(const x of [-1,1]){
            box(x*2,4,0,1,2,5,2);
            box(x,1,0,.6,2,.6,4);
            box(x,.25,-.55,.8,.5,1.65,4);
            box(x*1.5,7,-2.6,.24,.6,.6,0);
          }
        }
        box(400,100,500,100,100,100,3).visibility=false;
        Canvas.updateAll();
      },name);
      await open();
      const sheet=await bake(name);
      assert(sheet.opaque);
    }
    await page.evaluate(()=>{Cube.all.forEach(c=>c.visibility=false);Canvas.updateAll()});
    await trigger();
    assert.equal(await page.locator('#bb-sprites').count(),0);
    console.log('errors',errors);
    assert.deepEqual(errors,[]);
    console.log('Sprite tests passed');
  } finally {await browser.close();}
})();
