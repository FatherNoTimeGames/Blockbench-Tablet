// Additional animation tracks for the CC0 courier fixture are also released under CC0.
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
    page.setDefaultTimeout(15000);
    const errors=[];
    page.on('pageerror',e=>{ if(e.stack || e.message!=='Object') errors.push(e.stack || e.message); });
    const out=path.resolve(process.argv[3]||'build/phase2');
    fs.mkdirSync(out,{recursive:true});
    const screen=name=>page.screenshot({path:path.join(out,name+'.png')});
    page.on('pageerror',e=>console.log('Page error',e.message));
    await page.evaluate(require('./sprite-model.cjs'));
    const file=await page.evaluate(()=>{
      const make=(name,length,loop)=>{const c=new Animation({name,length,loop}).add(false);c.select();return c;};
      const group=name=>Group.all.find(g=>g.name===name);
      const key=(clip,part,channel,time,x,y,z)=>
        clip.getBoneAnimator(group(part)).createKeyframe({x,y,z},time,channel,false,false);
      const attack=make('Thrust',.75,'once');
      for(const [t,r,d] of [[0,0,0],[.16,-28,1],[.32,-78,-3.5],[.46,-79,-3.7],[.75,-12,-.5]]) {
        key(attack,'Weapon arm','rotation',t,-r*.44,0,0);
        key(attack,'Spear','rotation',t,r*1.54,0,0);
        key(attack,'Body','position',t,0,0,d);
        key(attack,'Shield arm','rotation',t,-r*.22,0,0);
      }
      const idle=make('Lookout',1.5,'loop');
      for(const [t,r,h] of [[0,0,0],[.375,25,.52],[.75,0,0],[1.125,-25,.52],[1.5,0,0]]){
        key(idle,'Head','rotation',t,0,r,0);
        key(idle,'Body','position',t,0,h,0);
        key(idle,'Shield arm','rotation',t,r*.4,0,0);
      }
      Animation.all[0].select();
      return Codecs.project.compile({bitmaps:true});
    });
    fs.writeFileSync(path.join(out,'Dune-Courier-Animated.bbmodel'),file);
    await page.evaluate(file=>{
      Codecs.project.load(JSON.parse(file),{name:'Courier.bbmodel',path:'Courier.bbmodel',no_file:true});
    },file);
    await page.waitForFunction(()=>Texture.all[0]?.img.naturalWidth);
    await page.waitForTimeout(240);
    const tap=q=>page.locator(q).tap();
    const ready=async(valid=true)=>{
      await page.waitForFunction(()=>document.querySelector('#bs-bake:enabled') || document.querySelector('#bs-info.bs-error'));
      const text=await page.locator('#bs-info').innerText();
      if(valid) assert.match(text,/PNG|ZIP/);
      else assert(await page.locator('#bs-info.bs-error').count(),text);
    };
    const open=async()=>{await page.evaluate(()=>BarItems.tablet_bake_sprites.trigger());await ready()};
    const set=async (values,valid=true)=>{
      await page.evaluate(values=>{
        const fields=document.querySelector('#bb-sprites fieldset').elements;
        for(const [name,value] of Object.entries(values)){
          const f=fields[name];
          if(f.type==='checkbox')f.checked=value;else f.value=value;
          f.dispatchEvent(new Event('input',{bubbles:true}));
        }
      },values);
      await ready(valid);
    };
    const state=()=>page.evaluate(()=>JSON.stringify({
      project:Project.uuid,saved:Project.saved,undo:Undo.index,mode:Mode.selected.id,
      camera:Preview.selected.camera.matrixWorld.elements,target:Preview.selected.controls.target,
      selection:Outliner.selected.map(x=>x.uuid),time:Timeline.time,playing:Timeline.playing,
      animations:Animation.all.map(a=>[a.name,a.playing,Object.keys(a.animators)]),
      active:Animation.selected?.uuid,tool:Toolbox.selected.id,
      elements:[...Group.all,...Outliner.elements].map(e=>[e.visibility,e.mesh.matrixWorld.elements]),
      surface:[Screencam.NoAAPreview.canvas.width,Screencam.NoAAPreview.canvas.height]
    }));
    const bake=async(name,success=true)=>{
      const before=await page.evaluate(()=>calls.length);
      const start=Date.now();
      await tap('#bs-bake');
      await page.waitForFunction(n=>calls.length>n || document.querySelector('#bs-info.bs-error'),before,{timeout:90000});
      if(await page.locator('#bs-info.bs-error').count()) throw Error(await page.locator('#bs-info').innerText());
      const result=await page.evaluate(success=>{const data=calls.at(-1);finish(success);return data;},success);
      assert(result.binary);
      const ext=path.extname(result.name);
      const bytes=Buffer.from(result.data,'base64');
      fs.writeFileSync(path.join(out,name+ext),bytes);
      console.log(name,ext,bytes.length,Date.now()-start+'ms');
      if(ext==='.png')return bytes;
      const {execFileSync}=require('node:child_process');
      const extract=entry=>execFileSync('unzip',['-p',path.join(out,name+ext),entry],{maxBuffer:20000000});
      const data=JSON.parse(extract('sprites.json'));
      fs.writeFileSync(path.join(out,name+'.json'),JSON.stringify(data,null,2));
      for(const a of data.animations){
        const image=extract(a.file);
        fs.writeFileSync(path.join(out,name+'-'+a.file),image);
        assert.deepEqual([image.readUInt32BE(16),image.readUInt32BE(20)],[a.width,a.height]);
        assert.equal(a.width,data.cell.width*a.frameCount);
        assert.equal(a.height,data.cell.height*data.directions.length);
        assert(Math.abs(a.frames.reduce((n,f)=>n+f.durationMs,0)-a.durationMs)<.001);
      }
      return data;
    };
    const original=await state();
    await open();
    await tap('#bs-animated');await ready();
    await tap('[data-view="7"]');await ready();
    await tap('#bs-play');
    await page.waitForFunction(()=>Number(document.querySelector('#bs-seek').value)>0);
    await tap('#bs-play');
    await screen('Animation-Preview');
    await tap('#bs-next');
    await tap('#bs-prev');
    const stride=await bake('Stride');
    assert.equal(stride.animations[0].frameCount,12);
    assert.equal(stride.animations[0].name,'Stride');
    assert.equal(stride.animations[0].frames[11].time,11/12);
    assert.equal(stride.animations[0].durationMs,1000);
    assert.equal(original===await state(),true,'original state changed');
    await open();
    await tap('#bs-all');await ready();
    const scrub=frame=>page.evaluate(frame=>{
      const seek=document.querySelector('#bs-seek');
      seek.value=frame;
      seek.dispatchEvent(new Event('input',{bubbles:true}));
      document.querySelector('#bb-sprites fieldset').scrollTop=0;
    },frame);
    await tap('#bs-list button >> nth=1'); await ready();
    await scrub(4);await screen('Batch-Preview');
    await tap('#bs-list button >> nth=0'); await ready();
    const client=await page.context().newCDPSession(page);
    const usage=async()=>{
      await client.send('HeapProfiler.collectGarbage');
      const {usedSize,backingStorageSize}=await client.send('Runtime.getHeapUsage');
      return [usedSize,backingStorageSize];
    };
    const batch=await bake('Courier');
    assert.deepEqual(batch.animations.map(a=>a.frameCount),[12,10,18]);
    assert.deepEqual(batch.animations.map(a=>a.loop),[true,false,true]);
    assert.equal(original===await state(),true,'state changed after batch');
    assert.equal(batch.animations[1].frames.at(-1).time,.75);
    assert.deepEqual(batch.directions.map(d=>d.angle),[315,0,45,90,135,180,225,270]);
    const beforeRepeat=await usage();
    await open();
    const again=await bake('Again');
    assert.deepEqual(again,batch);
    for(const a of batch.animations) {
      assert(fs.readFileSync(path.join(out,'Courier-'+a.file)).equals(fs.readFileSync(path.join(out,'Again-'+a.file))));
    }
    // Drop the extra copy of the bridge payload retained by the test harness.
    await page.evaluate(()=>{calls.pop()});
    console.log('Repeat batch heap and backing bytes',beforeRepeat,await usage());
    assert.equal(original===await state(),true,'state changed after repeating batch');
    await open();
    await tap('#bs-only');await ready();
    await set({fps:0},false);
    await set({fps:61},false);
    await set({fps:12,from:.9,to:.5},false);
    await set({from:0,to:1.1},false);
    await set({to:1,w:1024},false);
    await set({w:32,h:32,count:32,fps:60});
    await tap('#bs-all');await ready(false);
    await tap('#bs-only');await ready();
    await tap('#bs-list input >> nth=0');await ready(false);
    await tap('#bs-list button >> nth=0');await ready();
    await set({fps:12,count:8,w:128,h:128,bundle:false});
    await tap('#bs-all');await ready();
    await tap('#bs-only');await ready();
    assert(!await page.locator('[name=bundle]').isChecked());
    await tap('#bs-bake');
    await page.waitForFunction(()=>document.querySelector('#bb-sprites progress').value>.02);
    await tap('#bs-cancel');
    await page.waitForFunction(()=>document.querySelector('#bs-info').textContent.includes('Stopped'));
    assert.equal(await page.evaluate(()=>calls.length),2);
    const solo=await bake('Solo',false);
    assert(solo.equals(fs.readFileSync(path.join(out,'Stride-01-Stride.png'))));
    assert.equal(original===await state(),true,'state changed after stopping or canceling picker');
    await open();
    await set({fps:10,count:4,w:96,h:80,from:.1,to:.56,loop:false,bundle:true});
    await tap('#bs-list button >> nth=1');await ready();
    await tap('#bs-list button >> nth=0');await ready();
    await tap('#bs-only');await ready();
    const custom=await bake('Custom');
    assert.deepEqual(custom.animations[0].frames.map(f=>Math.round(f.time*100)),[10,20,30,40,50,56]);
    assert.deepEqual(custom.animations[0].frames.map(f=>Math.round(f.durationMs)),[100,100,100,100,60,100]);
    await page.evaluate(()=>{
      Modes.options.animate.select();
      Animation.all[0].select();
      Timeline.setTime(.25);
      Animator.preview();
    });
    await page.waitForTimeout(500);
    const paused=await state();
    await open();await tap('#bs-full');await ready();
    await set({count:2,loop:true,fps:8,from:.125,to:.625,locked:true});
    const range=await bake('Range');
    assert.deepEqual(range.animations[0].frames.map(f=>f.time),[.125,.25,.375,.5]);
    assert.equal(paused===await state(),true,'paused pose changed');
    assert(await page.evaluate(()=>{
      const scene=TabletSprites.snapshot(true),a=Animation.all[0];
      const track=a.animators[Group.all.find(g=>g.name==='Weapon arm').uuid];
      const display=track.displayFrame;
      track.displayFrame=()=>{throw Error('sample failed')};
      try {SpriteMotion.sample(scene,a,.75);return false}
      catch(e){return e.message==='sample failed'}
      finally{track.displayFrame=display;TabletSprites.release(scene)}
    }));
    assert.equal(paused===await state(),true,'state changed on error');

    // Reference poses are evaluated by the editor timeline independently of the baker.
    const mismatch=await page.evaluate(async ({png,meta})=>{
      const img=new Image();img.src='data:image/png;base64,'+png;await img.decode();
      const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
      ctx.canvas.width=ctx.canvas.height=128;
      const o={w:128,h:128,count:8,start:315,elevation:30,pad:4,anchor:'ground',smooth:false,solid:false};
      const diff=[];
      let depth=0;
      // Match the batch near/far planes to avoid differences from depth-buffer rounding.
      for (const frame of meta.animations[0].frames) {
        Timeline.setTime(frame.time);Animator.preview();
        const pose=TabletSprites.snapshot(false);
        const plan=await TabletSprites.plan(pose,o,null,async()=>{},[{times:[0]}]);
        depth=Math.max(depth,plan.depth);
        TabletSprites.release(pose);
      }
      for (const i of [0,1,3,7,11]){
        Timeline.setTime(i/12);Animator.preview();
        const scene=TabletSprites.snapshot(false);
        const p=await TabletSprites.plan(scene,o,null,async()=>{},[{times:[0]}]);
        Object.assign(p,{scale:meta.pixelsPerUnit,px:meta.pivot.x,py:meta.pivot.y,depth});
        const s=TabletSprites.surface(scene,p,o);
        for (const row of [0,2,5]){
          ctx.clearRect(0,0,128,128);s.draw(ctx,row,0);
          const ref=ctx.getImageData(0,0,128,128).data;
          ctx.clearRect(0,0,128,128);
          ctx.drawImage(img,i*128,row*128,128,128,0,0,128,128);
          const actual=ctx.getImageData(0,0,128,128).data;
          const changed=ref.reduce((n,v,k)=>n+(v!==actual[k]),0);
          if(changed)diff.push({i,row,changed});
        }
        s.restore();TabletSprites.release(scene);
      }
      return diff;
    },{png:fs.readFileSync(path.join(out,'Stride-01-Stride.png')).toString('base64'),meta:stride});
    console.log('Timeline differences',mismatch);
    assert.deepEqual(mismatch,[]);
    await page.setViewportSize({width:480,height:800});
    await open();
    await screen('Portrait-Preview');
    await tap('#bs-cancel');
    console.log('Motion checks passed');

    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
})();
