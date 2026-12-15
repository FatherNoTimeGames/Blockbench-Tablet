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
        if (!database || !window.Project || Project.saved) return;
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

    window.TabletFiles = {picked, opened, save, snapshot, restore};
    window.addEventListener('load', () => {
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
            setInterval(function autosave() {
                if (window.Project && Undo.current_save) {
                    setTimeout(autosave, 1000);
                } else {
                    snapshot();
                }
            }, 300000);
        };
    }, {once: true});
})();
