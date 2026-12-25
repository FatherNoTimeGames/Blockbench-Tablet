(() => {
    const capture = window.TabletSprites;
    const saved = new WeakMap();
    const views = ['Front','Front right','Right','Back right','Back','Back left','Left','Front left'];
    const presets = {'Eye level':0, 'Three-quarter':30, 'Pixel isometric 2:1':30, 'True isometric':35.264, 'High angle':60, 'Top-down':90};
    const defaults = {
        preset:'Three-quarter', elevation:30, start:0, count:8, rest:false, anchor:'ground',
        w:128, h:128, pad:4, crop:'auto', solid:false, smooth:false, color:'#39455b'
    };
    const wait = () => new Promise(resolve => setTimeout(resolve, 0));
    function markup() {
        return `
        <header><i class="material-icons">grid_view</i><strong>Bake Sprite Sheet</strong>
            <button id="bs-close" aria-label="Close"><i class="material-icons">close</i></button></header>
        <main>
            <section class="bs-view">
                <div class="bs-bar"><b>Live preview</b><span id="bs-size"></span>
                    <button id="bs-zoom">Fit</button></div>
                <div id="bs-stage"><div id="bs-frame"><canvas></canvas><span id="bs-pivot"></span></div></div>
                <div class="bs-bar bs-nav"><button id="bs-prev" aria-label="Previous view">❮</button>
                    <output id="bs-view"></output><button id="bs-next" aria-label="Next view">❯</button></div>
                <div id="bs-transport" hidden>
                    <button id="bs-play">Play</button><input type="range" id="bs-seek" aria-label="Animation frame" min="0" step="1">
                    <output id="bs-clock"></output>
                </div>
                <div id="bs-data"></div>
            </section>
            <fieldset>
                <div id="bs-mode"><button id="bs-static">Static</button><button id="bs-animated">Animation</button></div>
                <section id="bs-clips" hidden>
                    <div class="bs-bar" id="bs-choose">
                        <b id="bs-selected"></b><button id="bs-all">All</button><button id="bs-only">Only this</button>
                    </div>
                    <div id="bs-list"></div>
                    <div class="bs-bar"><b id="bs-range"></b><button id="bs-full">Full range</button></div>
                    <div class="bs-row">
                        <label>FPS<input type="number" name="fps" min="1" max="60"></label>
                        <label>Start (s)<input type="number" name="from" step="any" min="0"></label>
                        <label>End (s)<input type="number" name="to" step="any" min="0"></label>
                    </div>
                    <div class="bs-row">
                        <label class="bs-check"><input type="checkbox" name="loop">Loop</label>
                        <label class="bs-check"><input type="checkbox" name="bundle">PNG + JSON (ZIP)</label>
                    </div>
                </section>
                <div class="bs-row"><label>Camera preset<select name="preset">
                    ${[...Object.keys(presets),'Custom'].map(p=>'<option>'+p+'</option>').join('')}
                </select></label><label>Elevation °<input type="number" step="any" name="elevation" min="0" max="90"></label></div>
                <div class="bs-row"><label>Directions<select name="count">${capture.counts.map(n=>'<option>'+n+'</option>').join('')}
                    </select></label><label>Start °<input type="number" step="any" name="start" min="-360" max="360"></label></div>
                <div id="bs-views" aria-label="Starting view">
                    ${[5,4,3,6,-1,2,7,0,1].map(i=>i<0?'<span>Start view</span>':'<button data-view="'+i+'">'+views[i]+'</button>').join('')}
                </div>
                <div class="bs-row"><label id="bs-pose">Pose<select name="rest"><option value="false">Current pose</option>
                    <option value="true">Rest pose</option></select></label>
                    <label>Anchor<select name="anchor"><option value="ground">Ground origin</option>
                    <option value="center">Model center</option></select></label></div>
                <div class="bs-row bs-units">
                    <label><span id="bs-width">Width</span><input type="number" name="w" min="1" max="2048"></label>
                    <label><span id="bs-height">Height</span><input type="number" name="h" min="1" max="2048"></label>
                    <label>Padding<input type="number" name="pad" min="0"></label>
                </div>
                <div class="bs-row"><label class="bs-check"><input type="checkbox" name="locked">Lock Scale</label>
                    <label><select aria-label="Crop mode" name="crop"><option value="auto">Auto Crop</option><option value="expand">Expand Only</option></select></label></div>
                <div class="bs-row"><label class="bs-check"><input type="checkbox" name="smooth">Smooth edges</label>
                    <label class="bs-check"><input type="checkbox" name="solid">Solid</label>
                    <input aria-label="Background color" type="color" name="color"></div>
            </fieldset>
        </main>
        <footer><div><output id="bs-info" role="status"></output><progress max="1" hidden></progress></div>
            <button id="bs-cancel">Cancel</button><button id="bs-bake" disabled>Bake PNG</button></footer>`;
    }

    function open() {
        if (document.getElementById('bb-sprites')) return;
        if (!['textured','solid','colored_solid'].includes(Project.view_mode))
            return Blockbench.showQuickMessage('Switch to Textured or Solid view first.');
        const project = Project;
        const dialog = document.createElement('dialog');
        dialog.id = 'bb-sprites';
        dialog.setAttribute('aria-label','Bake Sprite Sheet');
        dialog.innerHTML = markup();
        const $ = q => dialog.querySelector(q);
        const fields = $('fieldset').elements;
        const info = $('#bs-info'), bake = $('#bs-bake'), cancel = $('#bs-cancel');
        const stage = $('#bs-stage'), frame = $('#bs-frame'), canvas = $('canvas');
        const progress = $('progress');
        let scene, current, revision = 0, index = 0, zoom = 0, busy = false, stopped = false, timer;
        const previous = saved.get(project);
        // Keep the current pose frozen while switching between the two pose previews.
        const scenes = new Map();
        try {
            scenes.set(false,capture.snapshot(false));
        } catch (error) {
            return Blockbench.showQuickMessage(error.message);
        }
        let lock = previous?.lock;
        for (const [key,value] of Object.entries(previous?.options || defaults)) {
            const field = fields[key];
            if (field.type === 'checkbox') field.checked = value;
            else field.value = value;
        }
        fields.locked.checked = !!lock;
        const clips=window.spriteClips(dialog,previous?.clips,schedule,()=>{
            if (!current || busy) return false;
            try { drawFrame(); return true; }
            catch(error) { fail(error); return false; }
        });
        function options() {
            const o = {};
            for (const [key,value] of Object.entries(defaults)) {
                const field = fields[key];
                if (typeof value === 'boolean') o[key] = field.type === 'checkbox' ? field.checked : field.value === 'true';
                else if (typeof value === 'number') o[key] = field.value === '' ? NaN : Number(field.value);
                else o[key] = field.value;
            }
            return o;
        }
        function fit() {
            const {width:w,height:h} = canvas;
            const available = Math.min((stage.clientWidth-32)/w,(stage.clientHeight-32)/h);
            const factor = zoom || Math.max(0.01,available>=1 ? Math.floor(available) : available);
            frame.style.width = Math.round(factor*w)+'px';
            frame.style.height = Math.round(factor*h)+'px';
            $('#bs-zoom').textContent = zoom ? zoom+'×' : 'Fit';
        }
        function message(text, error = false) {
            info.textContent = text;
            info.classList.toggle('bs-error',error);
        }
        function fail(error) {
            clips.reset(null);
            current = null;
            bake.disabled = true;
            frame.hidden = true;
            $('#bs-size').textContent = $('#bs-view').textContent = $('#bs-data').textContent = '';
            message(error.message || 'Unable to render this view.', true);
        }
        function drawFrame() {
            const {plan:p,o}=current;
            if (clips.active) SpriteMotion.sample(scene,clips.active,clips.time);
            const ctx=canvas.getContext('2d');
            ctx.clearRect(0,0,p.w,p.h);
            const surface=capture.surface(scene,p,o);
            try { surface.draw(ctx,index,0); }
            finally { surface.restore(); }
        }
        function preview() {
            const {plan:p, o} = current;
            canvas.width = p.w;
            canvas.height = p.h;
            drawFrame();
            const angle = p.views[index].angle;
            $('#bs-view').textContent = (index+1)+' / '+o.count+'   ·   '+(views[angle/45] || 'Custom')+'   ·   '+Number(angle.toFixed(3))+'°';
            $('#bs-size').textContent = p.w+' × '+p.h+' px';
            const x = Math.round(p.px*10)/10, y = Math.round(p.py*10)/10;
            $('#bs-data').textContent = p.scale.toFixed(2)+' px/unit    ·    Pivot '+x+', '+y+' px';
            const pivot = $('#bs-pivot');
            pivot.style.left = (100*p.px/p.w)+'%';
            pivot.style.top = (100*p.py/p.h)+'%';
            pivot.hidden = p.px<0 || p.px>p.w || p.py<0 || p.py>p.h;
            frame.hidden = false;
            fit();
            const jobs=current.jobs;
            const width=p.w*Math.max(...jobs.map(j=>j.times.length));
            const format=clips.bundle ? 'ZIP' : 'PNG';
            const total=jobs.reduce((n,j)=>n+j.times.length*o.count,0);
            bake.textContent='Bake '+format;
            const size=jobs.length>1 ? jobs.length+' sheets' : width+' × '+p.height+' px';
            const usage=jobs.length>1 ? ' MiB largest sheet' : ' MiB raw';
            message(format+' · '+size+' · '+total+' cells · '+(width*p.height/262144).toFixed(2)+usage);
            bake.disabled = false;
        }
        function schedule() {
            if (busy) return;
            clips.reset(null);
            const id = ++revision;
            clearTimeout(timer);
            index = 0;
            current = null;
            message('Updating preview…');
            bake.disabled = true;
            fields.w.disabled = fields.h.disabled = fields.anchor.disabled = !!lock;
            $('#bs-width').textContent = lock ? 'Base width' : 'Width';
            $('#bs-height').textContent = lock ? 'Base height' : 'Height';
            fields.crop.disabled = !lock;
            fields.color.disabled = !fields.solid.checked;
            fields.locked.disabled = !lock;
            const o = options();
            for (const button of dialog.querySelectorAll('[data-view]'))
                button.setAttribute('aria-pressed', Number(button.dataset.view)*45 === ((o.start%360)+360)%360);
            timer = setTimeout(async()=>{
                try {
                    capture.validate(o);
                    const jobs=clips.jobs();
                    const key=clips.active ? 'animation' : o.rest;
                    if (!scenes.has(key)) scenes.set(key,capture.snapshot(true));
                    scene=scenes.get(key);
                    const plan=await capture.plan(scene,o,lock,async(n,total)=>{
                        if (id!==revision) throw Error('Preview superseded');
                        message('Framing '+(n+1)+' of '+total+' poses…');
                        await wait();
                        if (id!==revision || project!==Project) throw Error('Preview superseded');
                    },jobs);
                    if (id !== revision) return;
                    current={plan,o,jobs};
                    clips.reset(jobs.find(j=>j.clip===clips.active));
                    fields.locked.disabled = false;
                    preview();
                } catch(error) { if (id===revision) fail(error); }
            },60);
        }

        function close() {
            if (busy) {
                stopped = true;
                message('Stopping…');
                return;
            }
            ++revision;
            clearTimeout(timer);
            clips.stop();
            if (current) saved.set(project, {options:current.o,lock,clips:clips.save()});
            scenes.forEach(capture.release);
            resize.disconnect();
            dialog.close();
            dialog.remove();
        }
        async function renderSheet() {
            if (!current || busy) return;
            const {plan:p, o} = current;
            busy = true;
            stopped = false;
            clips.stop();
            const bundle=clips.bundle;
            const {jobs}=current;
            const check=()=>{ if (stopped || project!==Project) throw Error('Bake canceled.'); };
            const update=(text,ratio)=>{ message(text); progress.value=ratio; };
            const panel = $('fieldset');
            $('main').inert = panel.disabled = bake.disabled = true;
            dialog.classList.add('bs-busy');
            progress.hidden = false;
            progress.value = 0;
            cancel.textContent = 'Stop';
            let result;
            try {
                result=await SpriteMotion.encode(scene,p,o,jobs,bundle,update,check);
            } catch (error) {
                message(error.message,true);
            } finally {
                busy = $('main').inert = panel.disabled = bake.disabled = false;
                dialog.classList.remove('bs-busy');
                progress.hidden = true;
                cancel.textContent = 'Cancel';
                if (stopped) message('Stopped. No file written.');
            }
            if (result && !stopped && project===Project) {
                const name = (project.name || 'model').replace(/\.bbmodel$/i,'')+'_sprites';
                const extension=bundle?'zip':'png';
                const suffix=clips.active && !bundle ? '_'+SpriteMotion.safeName(clips.active.name) : '';
                const nextLock = lock && o.crop==='expand' ? {...lock,w:p.w,h:p.h,px:p.px,py:p.py} : lock;
                close();
                const prefs=saved.get(project);
                Blockbench.export({name:name+suffix,type:'Sprite Sheet',extensions:[extension],savetype:bundle?'zip':'image',content:result},()=>{
                    if (saved.get(project)===prefs) prefs.lock=nextLock;
                    Blockbench.showQuickMessage('Sprite sheet saved');
                });
            }
        }
        dialog.oninput = e => {
            if (busy) return;
            const f = e.target;
            if (f===fields.preset && f.value!=='Custom') {
                fields.elevation.value = presets[f.value];
                if (f.value.includes('isometric')) fields.start.value = 45;
            }
            if (f===fields.elevation) fields.preset.value='Custom';
            if (f===fields.locked) {
                const p = current?.plan;
                lock = f.checked && p ? {scale:p.scale,anchor:p.anchor.clone(),w:p.w,h:p.h,px:p.px,py:p.py} : null;
            }
            schedule();
        };
        $('#bs-views').onclick = e => {
            const view = e.target.dataset.view;
            if (view !== undefined && !busy) {
                fields.start.value = 45*Number(view);
                schedule();
            }
        };
        function step(delta) {
            if (busy || !current) return;
            const n = current.o.count;
            index = (index+delta+n)%n;
            try { preview(); } catch (error) { fail(error); }
        }
        $('#bs-next').onclick = ()=>step(1);
        $('#bs-prev').onclick = ()=>step(-1);
        $('#bs-zoom').onclick = ()=>{ zoom = ({0:1,1:2,2:4,4:0})[zoom]; fit(); };
        bake.onclick = renderSheet;
        cancel.onclick = $('#bs-close').onclick = close;
        dialog.oncancel = event=>{ event.preventDefault(); close(); };
        for (const type of ['keydown','keyup','keypress']) dialog.addEventListener(type,e=>e.stopPropagation());
        document.body.append(dialog);
        dialog.showModal();
        dialog.focus();
        const resize = new ResizeObserver(fit);
        resize.observe(stage);
        schedule();
    }
    window.addEventListener('load',()=>{
        const action = new Action('tablet_bake_sprites',{
            name:'Bake Sprite Sheet', icon:'grid_view', category:'file',
            condition:()=>!!window.Project && Format===Formats.free && !Undo.current_save,
            click:open
        });
        MenuBar.addAction(action,'file.export');
    },{once:true});
})();
