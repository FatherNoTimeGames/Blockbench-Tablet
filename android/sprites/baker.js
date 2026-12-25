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
                <div id="bs-data"></div>
            </section>
            <fieldset>
                <div class="bs-row"><label>Camera preset<select name="preset">
                    ${[...Object.keys(presets),'Custom'].map(p=>'<option>'+p+'</option>').join('')}
                </select></label><label>Elevation °<input type="number" step="any" name="elevation" min="0" max="90"></label></div>
                <div class="bs-row"><label>Directions<select name="count">${capture.counts.map(n=>'<option>'+n+'</option>').join('')}
                    </select></label><label>Start °<input type="number" step="any" name="start" min="-360" max="360"></label></div>
                <div id="bs-views" aria-label="Starting view">
                    ${[5,4,3,6,-1,2,7,0,1].map(i=>i<0?'<span>Start view</span>':'<button data-view="'+i+'">'+views[i]+'</button>').join('')}
                </div>
                <div class="bs-row"><label>Pose<select name="rest"><option value="false">Current pose</option>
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
        let scene, pose, current, revision = 0, index = 0, zoom = 0, busy = false, stopped = false, timer;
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
            current = null;
            bake.disabled = true;
            frame.hidden = true;
            $('#bs-size').textContent = $('#bs-view').textContent = $('#bs-data').textContent = '';
            message(error.message || 'Unable to render this view.', true);
        }
        function preview() {
            const {plan:p, o} = current;
            canvas.width = p.w;
            canvas.height = p.h;
            const surface = capture.surface(scene,p,o);
            try { surface.draw(canvas.getContext('2d'),index,0); }
            finally { surface.restore(); }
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
            message('PNG   ·   '+p.w+' × '+p.height+' px   ·   '+o.count+' row'+(o.count===1?'':'s')+'   ·   '+(p.w*p.height/262144).toFixed(2)+' MiB raw');
            bake.disabled = false;
        }
        function schedule() {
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
                    if (pose !== o.rest || !scene) {
                        if (!scenes.has(o.rest)) scenes.set(o.rest,capture.snapshot(o.rest));
                        scene = scenes.get(o.rest);
                        pose = o.rest;
                    }
                    const plan = await capture.plan(scene,o,lock,async()=>{
                        await wait();
                        if (id!==revision) throw Error('Preview superseded');
                    });
                    if (id !== revision) return;
                    current = {plan,o};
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
            if (current) saved.set(project, {options:current.o,lock});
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
            const sheet = document.createElement('canvas');
            const panel = $('fieldset');
            panel.disabled = bake.disabled = true;
            dialog.classList.add('bs-busy');
            progress.hidden = false;
            progress.value = 0;
            cancel.textContent = 'Stop';
            let result;
            try {
                sheet.width = p.w;
                sheet.height = p.height;
                const ctx = sheet.getContext('2d');
                if (!ctx) throw Error('Cannot allocate sheet. Try a smaller size.');
                const surface = capture.surface(scene,p,o);
                try {
                    for (let i=0; i<o.count; i++) {
                        message('Rendering '+(i+1)+' of '+o.count);
                        await new Promise(resolve=>requestAnimationFrame(resolve));
                        if (stopped || project!==Project) return;
                        surface.draw(ctx,i,i*p.h);
                        progress.value = (i+1)/o.count;
                    }
                } finally { surface.restore(); }
                message('Encoding PNG…');
                result = await new Promise(resolve=>sheet.toBlob(resolve,'image/png'));
                if (!result) throw Error('PNG encoding failed. Try a smaller sheet.');
            } catch (error) {
                message(error.message,true);
            } finally {
                sheet.width = sheet.height = 0;
                busy = panel.disabled = bake.disabled = false;
                dialog.classList.remove('bs-busy');
                progress.hidden = true;
                cancel.textContent = 'Cancel';
                if (stopped) message('Stopped. No file written.');
            }
            if (result && !stopped && project===Project) {
                const name = (project.name || 'model').replace(/\.bbmodel$/i,'')+'_sprites';
                const nextLock = lock && o.crop==='expand' ? {...lock,w:p.w,h:p.h,px:p.px,py:p.py} : lock;
                close();
                Blockbench.export({name, type:'Sprite Sheet',extensions:['png'],savetype:'image',content:result},()=>{
                    if (saved.get(project)?.lock === lock) saved.set(project,{options:o,lock:nextLock});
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
