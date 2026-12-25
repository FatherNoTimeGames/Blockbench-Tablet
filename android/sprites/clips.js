// Per-dialog clip selection, per-clip ranges and a time-based preview transport.
(() => {
    window.spriteClips = function (dialog, previous, changed, draw) {
        const $=q=>dialog.querySelector(q);
        const f=$('fieldset').elements;
        const clips=Animation.all.filter(a=>a.getMaxLength()>0);
        const controls=$('#bs-clips');
        const bar=$('#bs-transport');
        const list=$('#bs-list');
        const seek=$('#bs-seek');
        const play=$('#bs-play');
        const settings=new Map();
        const rows=new Map();
        const initial=clips.find(c=>c.uuid===previous?.active) || clips.find(c=>c===Animation.selected) || clips[0];
        let active=initial, job, position=0, timer=0;
        let animated=!!(previous?.animated && initial);
        const mode=$('#bs-mode');
        mode.hidden=!initial;
        f.fps.value=previous?.fps || 12;
        let preferZip=previous?.bundle ?? true;
        f.bundle.oninput=()=>{preferZip=f.bundle.checked};
        function rememberRange() {
            if (animated) Object.assign(settings.get(active.uuid),{
                from:f.from.valueAsNumber,to:f.to.valueAsNumber,loop:f.loop.checked
            });
        }
        f.from.oninput=f.to.oninput=f.loop.oninput=rememberRange;
        for (const clip of clips) {
            const old=previous?.settings.get(clip.uuid);
            const length=clip.getMaxLength();
            const state=old && old.length===length ? {...old} :
                {enabled:clip===initial,from:0,to:length,loop:clip.loop==='loop',length};
            settings.set(clip.uuid,state);
            const row=document.createElement('div');
            const label=document.createElement('label');
            const check=document.createElement('input');
            check.type='checkbox';
            check.checked=state.enabled;
            check.setAttribute('aria-label','Include '+clip.name);
            label.append(check);
            const button=document.createElement('button');
            button.textContent=clip.name;
            const seconds=document.createElement('small');
            seconds.textContent=Number(length.toFixed(3))+' s';
            button.append(seconds);
            row.append(label,button);
            rows.set(clip,row);
            list.append(row);
            button.onclick=()=>{
                state.enabled=check.checked=true;
                active=clip;
                sync();
                changed();
            };
            check.oninput=event=>{
                event.stopPropagation();
                state.enabled=check.checked;
                if (state.enabled) active=clip;
                else if (clip===active) active=selected()[0] || clip;
                sync();
                changed();
            };
        }
        function selected() {
            return clips.filter(c=>settings.get(c.uuid).enabled);
        }
        function sync() {
            $('#bs-static').setAttribute('aria-pressed',!animated);
            $('#bs-animated').setAttribute('aria-pressed',animated);
            controls.hidden=bar.hidden=!animated;
            $('#bs-pose').hidden=animated;
            if (!animated) return;
            const state=settings.get(active.uuid);
            for (const [clip,row] of rows) row.classList.toggle('bs-active',clip===active && state.enabled);
            f.from.value=state.from;
            f.to.value=state.to;
            f.loop.checked=state.loop;
            f.bundle.disabled=selected().length>1;
            f.bundle.checked=f.bundle.disabled || preferZip;
            $('#bs-selected').textContent=selected().length+' selected';
            $('#bs-range').textContent=active.name;
        }
        $('#bs-static').onclick=()=>{animated=false;sync();changed()};
        $('#bs-animated').onclick=()=>{animated=true;sync();changed()};
        $('#bs-all').onclick=()=>{
            for (const [clip,row] of rows) {
                settings.get(clip.uuid).enabled=row.querySelector('input').checked=true;
            }
            sync();
            changed();
        };
        $('#bs-only').onclick=()=>{
            for (const [clip,row] of rows) {
                settings.get(clip.uuid).enabled=row.querySelector('input').checked=clip===active;
            }
            sync();
            changed();
        };
        $('#bs-full').onclick=()=>{
            f.from.value=0;
            f.to.value=active.getMaxLength();
            rememberRange();
            changed();
        };
        function jobs() {
            if (!animated) return [{times:[0]}];
            const chosen=selected();
            if (!chosen.length) throw Error('Select at least one animation.');
            rememberRange();
            return chosen.map((clip,i)=>SpriteMotion.sequence(clip,settings.get(clip.uuid),f.fps.valueAsNumber,i+1));
        }
        function stop() {
            clearTimeout(timer);
            timer=0;
            play.textContent='Play';
        }
        function show(i) {
            position=i;
            seek.value=i;
            $('#bs-clock').textContent=(i+1)+' / '+job.times.length+'  ·  '+job.times[i].toFixed(3)+' s';
        }
        function reset(next) {
            stop();
            job=next;
            play.disabled=seek.disabled=!job;
            if (job) {
                seek.max=job.times.length-1;
                show(0);
            } else $('#bs-clock').textContent='';
        }
        seek.oninput=event=>{
            event.stopPropagation();
            stop();
            if (job) {show(seek.valueAsNumber); draw();}
        };
        play.onclick=()=>{
            if (timer) return stop();
            if (!job) return;
            if (position===job.times.length-1) {show(0);draw();}
            const start=performance.now()-(job.times[position]-job.from)*1000;
            play.textContent='Pause';
            function advance() {
                let elapsed=(performance.now()-start)/1000;
                if (!job.loop && elapsed>=job.duration) {
                    show(job.times.length-1);
                    draw();
                    stop();
                    return;
                }
                elapsed%=job.duration;
                const i=Math.min(job.times.length-1,Math.floor(elapsed*job.fps+1e-7));
                if (i!==position) {
                    show(i);
                    if (!draw()) return;
                }
                const next=i===job.times.length-1 ? job.duration : job.times[i+1]-job.from;
                timer=setTimeout(advance,Math.max(4,(next-elapsed)*1000));
            }
            advance();
        };
        sync();
        return {
            jobs,stop,reset,
            get active(){return animated ? active : null},
            get time(){return job?.times[position]},
            get bundle(){return animated && f.bundle.checked},
            save(){return {animated,active:active?.uuid,settings,fps:f.fps.valueAsNumber,bundle:preferZip}}
        };
    };
})();
