// Original test fixture, created in the packaged editor. Model and textures released under CC0.
module.exports = async function makeCourier() {
    newProject(Formats.free);
    Project.name = 'Dune Courier';
    Project.texture_width = Project.texture_height = 64;
    const atlas = document.createElement('canvas');
    atlas.width = atlas.height = 64;
    const c = atlas.getContext('2d');
    const colors = ['#192339','#33405a','#995337','#663d39','#e5a445','#ffe699','#2a9399','#17546b',
        '#b34132','#f2643c','#ffae71','#863e27','#b6d2da','#698797','#f8f0d2','#35c7bf'];
    colors.forEach((color,i)=>{
        const x=i%4*16,y=Math.floor(i/4)*16;
        c.fillStyle=color;
        c.fillRect(x,y,16,16);
        for(let j=0;j<26;j++) {
            c.fillStyle=j%2?'#ffffff14':'#0e082517';
            c.fillRect(x+(j*7+i)%16,y+(j*j+3*i+j*2)%16,2,1);
        }
        c.fillStyle='#1a142125';
        c.fillRect(x,y+14,16,2);
        c.fillStyle='#ffffff30';
        c.fillRect(x,y,16,1);
    });
    const texture = new Texture({name:'Courier.png'}).add(false);
    await new Promise(resolve=>{texture.load_callback=resolve;texture.fromDataURL(atlas.toDataURL())});
    const group=(name,origin,parent)=>new Group({name,origin}).addTo(parent||'root').init();
    const core=group('Body',[0,8,0]);
    function block(parent,name,color,x,y,z,w,h,d,rotation=[0,0,0]) {
        const u=color%4*16,v=Math.floor(color/4)*16;
        const part=new Cube({name,origin:[x,y,z],rotation,autouv:0,from:[x-w/2,y-h/2,z-d/2],to:[x+w/2,y+h/2,z+d/2]});
        for (const face of Object.values(part.faces)) {
            face.texture=texture.uuid;
            face.uv=[u,v,u+16,v+16];
        }
        return part.addTo(parent).init();
    }
    block(core,'Coat',6,0,10,0,6,7,4);
    block(core,'Hem',4,0,6.6,0,6.15,.55,4.12);
    block(core,'Belt',3,0,9,0,6.4,1.35,4.3);
    block(core,'Clasp',5,0,9,-2.22,1.45,1.2,.24);
    block(core,'Strap',2,0,11.4,-2.12,1,5.7,.24,[0,0,-48]);
    block(core,'Pack',3,0,11,2.9,5,5,2);
    block(core,'Bedroll',9,0,13.25,3.2,6,1.8,2);
    const head=group('Head',[0,14,0],core);
    block(head,'Face',10,0,16,0,5,5,4.8);
    block(head,'Visor',0,0,16.5,-2.48,5.15,1.5,.3);
    block(head,'Hood',7,0,17.9,.2,5.6,3.3,5.5);
    block(head,'Crown',6,0,19.3,.2,4.1,1.2,4.4);
    block(head,'Brim',4,0,17.5,-.15,6.25,.85,6);
    block(head,'Jewel',15,0,17.55,-3.39,1.1,1.1,.35,[0,0,45]);
    block(head,'Scarf',8,0,14.6,-.25,6.1,2,5.75);
    block(head,'Wrap',9,0,15.2,-.25,6.2,.8,6);
    block(head,'Feather',9,-1.5,20.5,.8,1,3.7,1.6,[28,0,16]);
    block(head,'Feather tip',4,-1.8,21.9,1.55,.85,.8,1.3,[28,0,16]);
    const legs=[], arms=[];
    for (const side of [-1,1]) {
        block(head,'Eye',5,side*1.28,16.35,-2.67,.79,.75,.16);
        const x=side*1.65, a=side*4;
        const leg=group(side>0?'Left leg':'Right leg',[x,7,0]);
        legs.push(leg);
        block(leg,'Trousers',1,x,5,0,2.45,4,3);
        block(leg,'Boot',3,x,2,0,2.6,3.9,3.1);
        block(leg,'Cuff',2,x,3.6,0,2.9,.82,3.4);
        block(leg,'Toe',2,x,.94,-.55,2.8,1.78,4);
        block(leg,'Sole',0,x,.24,-.55,2.88,.48,4.1);
        const arm=group(side>0?'Shield arm':'Weapon arm',[a,13,0],core);
        arms.push(arm);
        block(arm,'Sleeve',7,a,11.7,0,2.1,4,3);
        block(arm,'Pauldron',13,a,12.8,0,2.85,2.1,4.2);
        block(arm,'Edging',4,a,12,0,2.95,.6,4.3);
        block(arm,'Bracer',2,a,10,-1.5,2.1,2.15,3);
        block(arm,'Glove',3,a,10,-3,2,2,2);
    }
    const shield=group('Sun shield',[4,10,-4],arms[1]);
    block(shield,'Gold rim',4,4.5,10,-4.5,5.9,5.9,1,[0,0,45]);
    block(shield,'Shield',7,4.5,10,-5.1,5.2,5.2,.5,[0,0,45]);
    block(shield,'Insignia',15,4.5,10,-5.42,3.5,3.5,.3,[0,0,45]);
    block(shield,'Boss',5,4.5,10,-5.6,2,2,.5);
    const spear=group('Spear',[-4,10,-3],arms[0]);
    block(spear,'Shaft',2,-4,13,-3,.68,25,.68);
    block(spear,'Heel',4,-4,1.35,-3,.88,1.55,.88);
    block(spear,'Ferrule',4,-4,24.8,-3,1.15,2,1.15);
    block(spear,'Streamer',8,-4.05,24,-.75,.4,1.4,4.8,[12,0,0]);
    const vertices={a:[-5.5,27,-3],b:[-4,31,-3],c:[-2.5,27,-3],d:[-4,25,-3],e:[-4,27,-3.64],f:[-4,27,-2.36]};
    const faces={};
    for (const key of ['abe','bce','cde','dae','baf','cbf','dcf','adf']) {
        const u=key[0]==='a'||key[0]==='d'?0:16;
        faces[key]={vertices:[...key],texture:texture.uuid,uv:Object.fromEntries([...key].map((v,i)=>[v,[u+[0,8,15][i],48+[0,15,0][i]]]))};
    }
    new Mesh({name:'Spearhead',vertices,faces}).addTo(spear).init();
    const sword=group('Sword',[-4,10,-3],arms[0]);
    block(sword,'Handle',2,-4,10,-3,.8,4,.8);
    block(sword,'Guard',4,-4,11.65,-3,3.5,.75,1);
    block(sword,'Blade',12,-4,15.6,-3,1.6,7.3,.6);
    block(sword,'Point',12,-4,19,-3,1.13,1.13,.6,[0,0,45]);
    sword.visibility=false;
    sword.children.forEach(child=>child.visibility=false);
    const clip=new Animation({name:'Stride',length:1,loop:'loop'}).add(false);
    clip.select();
    [0,.25,.5,.75,1].forEach((time,i)=>{
        const swing=[0,1,0,-1,0][i];
        for(const [bone,x,y] of [[legs[0],swing*36,0],[legs[1],-swing*36,0],[arms[0],-swing*18,0],[arms[1],swing*18,0],[head,0,swing*13]]) {
            clip.getBoneAnimator(bone).createKeyframe({x,y,z:0},time,'rotation',false,false);
        }
    });
    Canvas.updateAll();
    unselectAll();
    const preview=Preview.selected;
    preview.setProjectionMode(true);
    preview.camera.position.set(-25,31,-60);
    preview.controls.target.set(0,15,0);
    preview.camera.zoom=.46;
    preview.camera.updateProjectionMatrix();
    preview.render();
    return Codecs.project.compile({bitmaps:true});
};
