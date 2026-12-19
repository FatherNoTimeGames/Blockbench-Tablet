(() => {
    const storage = window.TabletProjectStorage;
    if (!storage?.saveModel) return;
    const documents = new WeakMap();
    const pickedFiles = new WeakMap();
    const revisions = new WeakMap();
    let pending = false;
    let database;

    function picked(files) {
        const selected = JSON.parse(storage.pickedModels());
        Array.from(files).forEach((file, index) => {
            if (selected[index]?.name === file.name) pickedFiles.set(file, selected[index].id);
        });
    }

    function opened(file) {
        const id = file.tabletId || pickedFiles.get(file.browser_file);
        if (id) documents.set(Project, {id, name: file.name});
    }

    async function save(codec, saveAs = false) {
        if (pending || !Project) return false;
        const project = Project;
        const revision = revisions.get(project);
        const target = documents.get(project);
        const name = target?.name || (project.name || codec.fileName() || 'model').replace(/\.bbmodel$/i, '') + '.bbmodel';
        pending = true;
        try {
            const content = codec.compile({bitmaps: true});
            const result = await new Promise((resolve, reject) => {
                function done(event) {
                    resolve(event.detail);
                }
                window.addEventListener('tablet-model-saved', done, {once: true});
                try {
                    storage.saveModel(name, content, saveAs ? '' : target?.id || '');
                } catch (error) {
                    window.removeEventListener('tablet-model-saved', done);
                    reject(error);
                }
            });
            if (!result) return false;
            documents.set(project, result);
            const unchanged = revision === revisions.get(project);
            if (unchanged) {
                project.name = result.name.replace(/\.bbmodel$/i, '');
                project.saved = true;
            }
            Blockbench.showQuickMessage('Saved ' + result.name);
            return unchanged;
        } catch (error) {
            console.error(error);
            Blockbench.showQuickMessage('Project save failed');
            return false;
        } finally {
            pending = false;
        }
    }

    // Android can show one destination picker at a time. Multi-texture
    // exports must wait for each write or cancellation before opening the next.
    const exports = [];
    function exportFile(name, options, callback) {
        exports.push({name, options, callback});
        if (exports.length === 1) sendNext();
    }

    async function sendNext() {
        const {name, options, callback} = exports[0];
        function done(event) {
            try {
                if (event?.detail) callback?.(name);
            } finally {
                exports.shift();
                if (exports.length) sendNext();
            }
        }
        try {
            const {content, savetype} = options;
            const type = typeof savetype === 'function' ? savetype(name) : savetype;
            let binary = typeof content !== 'string';
            let data = content;
            if (binary) {
                if (!(content instanceof Blob || content instanceof ArrayBuffer || ArrayBuffer.isView(content))) {
                    throw Error('Unsupported export data');
                }
                data = await new Promise((resolve, reject) => {
                    const reader = new FileReader();
                    reader.onerror = reader.onabort = () => reject(reader.error);
                    reader.onload = () => resolve(reader.result.split(',')[1]);
                    reader.readAsDataURL(content instanceof Blob ? content : new Blob([content]));
                });
            } else if (type === 'image') {
                if (!/^data:image\/[^,]+;base64,/i.test(content)) throw Error('Expected embedded image');
                data = content.slice(content.indexOf(',') + 1);
                binary = true;
            }
            window.addEventListener('tablet-project-save', done, {once: true});
            storage.saveProject(name, data, binary);
        } catch (error) {
            window.removeEventListener('tablet-project-save', done);
            console.error(error);
            Blockbench.showQuickMessage('Could not prepare the export.');
            done();
        }
    }

    function failed() {
        Blockbench.showQuickMessage('Autosave failed. Save your project manually.');
    }

    // Read only the index for the start screen, never all project payloads.
    function refresh() {
        const request = database.transaction('index').objectStore('index').getAll();
        request.onsuccess = () => {
            const detail = request.result.sort((a, b) => b.date - a.date).map(item => ({
                ...item, time: new Date(item.date).toLocaleString()
            }));
            window.dispatchEvent(new CustomEvent('tablet-autosaves', {detail}));
        };
    }

    function snapshot() {
        if (!database || !window.Project || Project.saved || Undo.current_save) return;
        try {
            const id = Project.uuid;
            const name = Project.name || 'Untitled';
            const content = Codecs.project.compile({bitmaps: true, compressed: false, minify: true});
            const tx = database.transaction(['index', 'models'], 'readwrite');
            tx.onabort = failed;
            tx.oncomplete = refresh;
            const index = tx.objectStore('index');
            const models = tx.objectStore('models');
            models.put(content, id);
            index.put({id, name, date: Date.now()}, id);
            const all = index.getAll();
            all.onsuccess = () => {
                for (const old of all.result.sort((a, b) => b.date - a.date).slice(10)) {
                    index.delete(old.id);
                    models.delete(old.id);
                }
            };
        } catch (error) {
            console.error(error);
            failed();
        }
    }

    function restore(id) {
        const request = database.transaction('models').objectStore('models').get(id);
        request.onerror = failed;
        request.onsuccess = () => {
            try {
                const model = JSON.parse(request.result);
                if (!model.meta) throw Error('Invalid autosave');
                const name = (model.name || 'Untitled') + '.bbmodel';
                Codecs.project.load(model, {name, path: name, no_file: true});
                Project.saved = false;
            } catch (error) {
                console.error(error);
                Blockbench.showQuickMessage('Could not open this autosave');
            }
        };
    }

    window.TabletFiles = {picked, opened, save, snapshot, restore, exportFile};
    window.addEventListener('load', () => {
        if (storage.showLastExit) {
            const report = new Action('tablet_last_exit', {
                name:'Last App Interruption', icon:'info', category:'help',
                click:() => storage.showLastExit()
            });
            MenuBar.addAction(report,'help.0');
        }
        Blockbench.on('saved_state_changed', ({project, saved}) => {
            if (!saved) revisions.set(project, (revisions.get(project) || 0) + 1);
        });
        const open = indexedDB.open('tablet_autosaves', 1);
        open.onupgradeneeded = () => {
            open.result.createObjectStore('models');
            open.result.createObjectStore('index');
        };
        open.onerror = failed;
        open.onsuccess = () => {
            database = open.result;
            refresh();
            let retry;
            setInterval(function autosave() {
                clearTimeout(retry);
                const owner = window.Project;
                function attempt() {
                    if (!owner || owner !== window.Project) return;
                    if (Undo.current_save) retry = setTimeout(attempt, 1000);
                    else snapshot();
                }
                attempt();
            }, 300000);
        };
    }, {once: true});
})();
