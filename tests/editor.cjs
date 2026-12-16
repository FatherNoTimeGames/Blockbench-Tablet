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
    console.log('PASS');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
