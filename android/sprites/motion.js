// Clip sampling is synchronous. Never let the UI, viewport or autosave see a sampled pose.
(() => {
    const maxFrames = 2048; // across all selected clips and directions
    const maxArchive = 16*1024*1024;
    const safeName = name => name.replace(/[^\p{L}\p{N}_.-]+/gu,'_').replace(/^\.+/,'').slice(0,64) || 'clip';
    function sequence(clip, settings, fps, number) {
        const {from, to, loop} = settings;
        if (!Number.isInteger(fps) || fps < 1 || fps > 60) throw Error('Use a whole frame rate from 1 to 60.');
        if (!(from >= 0 && to > from && to <= clip.getMaxLength()+1e-7))
            throw Error('Check the start and end times for '+clip.name+'.');
        const length = to-from;
        // Loop intervals are half-open. A one-shot also shows the exact final pose.
        const intervals = Math.max(1, Math.ceil(length*fps - 1e-7));
        const count = intervals + (loop ? 0 : 1);
        if (count > maxFrames) throw Error('Shorten the selected range or lower FPS.');
        const times = Array.from({length:count},(_,i)=>i===intervals ? to : from+i/fps);
        const duration = length + (loop ? 0 : 1/fps);
        const file = String(number).padStart(2,'0')+'-'+safeName(clip.name)+'.png';
        return {clip, from, to, loop, times, duration, file, fps};
    }

    // Call only existing transform tracks. getBoneAnimator() would create empty project tracks.
    function sample(scene, clip, time) {
        const nodes = [...Group.all,...Outliner.elements].filter(n=>n.constructor.animator && n.mesh);
        const saved = nodes.map(n=>{
            const mesh=n.mesh;
            return {mesh,position:mesh.position.clone(),rotation:mesh.rotation.clone(),scale:mesh.scale.clone()};
        });
        const parser=Animator.MolangParser;
        const oldTime=Timeline.time, last=Animator._last_values;
        const context=parser.context, variables=parser.variables;
        try {
            Timeline.time=time;
            Animator._last_values={};
            parser.context={...context, animation:clip};
            parser.variables={...variables};
            for (const {mesh} of saved) {
                if (mesh.fix_position) mesh.position.copy(mesh.fix_position);
                if (mesh.fix_rotation) {
                    mesh.rotation.copy(mesh.fix_rotation);
                    mesh.scale.set(1,1,1);
                }
            }
            const weight=clip.blend_weight ? Math.max(0,parser.parse(clip.blend_weight)) : 1;
            for (const node of nodes) {
                const track=clip.animators[node.uuid];
                if (!track) continue;
                Animator.resetLastValues();
                track.displayFrame(weight);
            }
            const targets=NullObject.all.filter(n=>n.ik_target && clip.animators[n.uuid]);
            for (const n of NullObjectAnimator.sortByIKDependencies(targets)) clip.animators[n.uuid].displayIK();
            Project.model_3d.updateMatrixWorld(true);
            const inverse=Project.model_3d.matrixWorld.clone().invert();
            for (const copy of scene.children) {
                const element=copy.userData.sourceElement;
                copy.matrix.multiplyMatrices(inverse,element.mesh.matrixWorld);
                const rig=element instanceof Mesh && element.getArmature();
                if (rig) {
                    const offsets=rig.calculateVertexDeformation(element);
                    const pos=copy.geometry.attributes.position;
                    let i=0;
                    for (const face of Object.values(element.faces)) {
                        if (face.vertices.length<3) continue;
                        for (const key of face.vertices) {
                            const v=element.vertices[key], d=offsets[key] || [0,0,0];
                            pos.setXYZ(i++,v[0]+d[0],v[1]+d[1],v[2]+d[2]);
                        }
                    }
                    pos.needsUpdate=true;
                }
            }
            scene.updateMatrixWorld(true);
        } finally {
            Timeline.time=oldTime;
            Animator._last_values=last;
            parser.context=context;
            parser.variables=variables;
            for (const s of saved) {
                s.mesh.position.copy(s.position);
                s.mesh.rotation.copy(s.rotation);
                s.mesh.scale.copy(s.scale);
            }
            Project.model_3d.updateMatrixWorld(true);
        }
    }

    function manifest(p, jobs, o) {
        return {
            version:1, layout:'rows=directions, columns=frames',
            cell:{width:p.w,height:p.h}, pivot:{x:p.px,y:p.py,units:'px from top left'},
            pixelsPerUnit:p.scale, anchor:p.anchor.toArray(), elevation:o.elevation,
            directions:p.views.map((view,row)=>({row,angle:view.angle})),
            animations:jobs.map(j=>({
                name:j.clip.name, file:j.file, fps:j.fps, loop:j.loop, start:j.from, end:j.to,
                width:p.w*j.times.length, height:p.height, frameCount:j.times.length,
                durationMs:j.duration*1000,
                frames:j.times.map((time,column)=>({
                    column,time, durationMs:1000*((j.times[column+1] ?? (j.from+j.duration))-time)
                }))
            }))
        };
    }

    // Keep one sheet plus the compressed PNGs. The Android bridge still transfers a whole file.
    async function encode(scene,p,o,jobs,bundle,update,check) {
        const zip=bundle ? new JSZip() : null;
        const total=jobs.reduce((sum,j)=>sum+j.times.length*o.count,0);
        let bytes=0, done=0;
        const sheet=document.createElement('canvas');
        const surface=TabletSprites.surface(scene,p,o);
        try {
            for (const j of jobs) {
                sheet.width=p.w*j.times.length;
                sheet.height=p.height;
                const ctx=sheet.getContext('2d');
                if (!ctx) throw Error('Cannot allocate sheet. Try a smaller size.');
                for (let col=0;col<j.times.length;col++) {
                    if (j.clip) sample(scene,j.clip,j.times[col]);
                    for (let row=0;row<o.count;row++) {
                        update('Rendering '+(done+1)+' of '+total,done/total);
                        await new Promise(resolve=>requestAnimationFrame(resolve));
                        check();
                        surface.draw(ctx,row,row*p.h,col*p.w);
                        done++;
                    }
                }
                update('Encoding PNG…',done/total);
                const png=await new Promise(resolve=>sheet.toBlob(resolve,'image/png'));
                check();
                if (!png) throw Error('PNG encoding failed. Try a smaller sheet.');
                if (!zip) return png;
                bytes+=png.size;
                if (bytes>maxArchive) throw Error('Batch exceeds 16 MiB of PNG data. Select fewer clips.');
                zip.file(j.file,await png.arrayBuffer());
                sheet.width=sheet.height=0;
            }
        } finally {
            surface.restore();
            sheet.width=sheet.height=0;
        }
        check();
        update('Packing sheets and timing…',1);
        zip.file('sprites.json',JSON.stringify(manifest(p,jobs,o),null,2));
        const result=await zip.generateAsync({type:'blob',compression:'STORE'});
        check();
        return result;
    }
    window.SpriteMotion={sequence,sample,encode,maxFrames,safeName};
})();
