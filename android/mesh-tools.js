// The destination keeps its coordinates. UVs belong to face corners, even at a weld.
(() => {
    let pending;
    const mode = () => BarItems.selection_mode.value;
    const message = text => Blockbench.showQuickMessage(text);
    const point = (mesh, id) => new THREE.Vector3().fromArray(mesh.vertices[id]);

    function finish(mesh, title) {
        Undo.finishEdit(title);
        Canvas.updateView({elements:[mesh], element_aspects:{geometry:true, uv:true, faces:true}, selection:true});
        UVEditor.loadData();
    }

    function weld(mesh, source, target) {
        const destination = target.slice();
        if (source.length === 2) {
            // Keep a shared endpoint fixed. Otherwise choose the shorter pairing.
            const cost = ids => source.reduce((sum, id, i) =>
                sum + point(mesh,id).distanceToSquared(point(mesh,ids[i])), 0);
            const flipped = target.slice().reverse();
            const common = source.findIndex(id => target.includes(id));
            if (common >= 0 ? target[common] !== source[common] : cost(flipped) < cost(target)) {
                destination.reverse();
            }
        }
        const replacements = new Map();
        source.forEach((id,i) => {
            if (id !== destination[i]) replacements.set(id,destination[i]);
        });
        if (!replacements.size) return message('Choose a different target.');
        const replace = id => replacements.get(id) ?? id;
        const changes = [];
        const survivingEdges = new Set();
        const edgeKey = (a,b) => [a,b].sort().join('_');
        const polygons = new Set();
        const affectedFace = face => face.vertices.some(id => replacements.has(id));
        // Keep the existing destination face if a weld produces an exact duplicate.
        const ordered = Object.entries(mesh.faces).sort(([,a],[,b]) =>
            Number(affectedFace(a)) - Number(affectedFace(b)));
        for (const [key,face] of ordered) {
            const original = face.getSortedVertices();
            const ids = [...new Set(original.map(replace))];
            const affected = affectedFace(face);
            const signature = ids.slice().sort().join('_');
            if (affected && (ids.length < Math.min(3,original.length) || polygons.has(signature))) {
                changes.push({key});
                continue;
            }
            polygons.add(signature);
            ids.forEach((id,i) => survivingEdges.add(edgeKey(id,ids[(i+1)%ids.length])));
            if (!affected) continue;
            const uv = {};
            for (const id of original) uv[replace(id)] = face.uv[replace(id)] ?? face.uv[id];
            changes.push({key,ids,uv});
        }
        const seams = {};
        for (const [edge,mark] of Object.entries(mesh.seams)) {
            const [a,b] = edge.split('_').map(replace);
            const key = edgeKey(a,b);
            if (survivingEdges.has(key)) seams[key] = mesh.seams[key] ?? mark;
        }
        const bones = (mesh.getArmature()?.getAllBones() || []).filter(bone =>
            source.some(id => bone.getVertexWeight(mesh,id)));
        Undo.initEdit({elements:[mesh,...bones],selection:true});
        for (const bone of bones) {
            for (const id of replacements.keys()) bone.setVertexWeight(mesh,id);
        }
        for (const {key,ids,uv} of changes) {
            if (!ids) delete mesh.faces[key];
            else {
                mesh.faces[key].vertices.replace(ids);
                mesh.faces[key].uv = uv;
            }
        }
        mesh.seams = seams;
        mesh.tablet_uv_pins = [...new Set(mesh.tablet_uv_pins.map(replace))];
        for (const id of replacements.keys()) delete mesh.vertices[id];
        mesh.getSelectedVertices(true).replace(destination);
        mesh.getSelectedEdges(true).replace(target.length === 2 && survivingEdges.has(edgeKey(...target)) ? [target] : []);
        mesh.getSelectedFaces(true).empty();
        finish(mesh, source.length === 2 ? 'Merge edges to target' : 'Merge vertices to target');
    }

    function cancel() {
        pending?.button.remove();
        pending = null;
    }

    function arm(kind) {
        cancel();
        const mesh = Mesh.selected[0];
        const edges = kind === 'edge';
        const selected = edges ? mesh.getSelectedEdges() : mesh.getSelectedVertices();
        const source = selected.length === 1 ? (edges ? selected[0].slice() : selected.slice()) : null;
        const button = document.createElement('button');
        button.style.cssText = 'position:absolute;top:40px;left:50%;transform:translateX(-50%);z-index:12;white-space:nowrap';
        button.onclick = cancel;
        button.textContent = 'Pick ' + (source ? 'target ' : 'source ') + kind + ' · Cancel';
        Preview.selected.node.append(button);
        pending = {mesh,kind,source,button};
    }

    window.tabletMergePick = (preview,event) => {
        if (!pending) return false;
        const {mesh,kind,source,button} = pending;
        if (!Modes.edit || !mesh.selected || mode() !== kind) {
            cancel();
            return false;
        }
        const hit = preview.raycast(event);
        if (!hit) return false;
        if (hit.element !== mesh || hit.type !== (kind === 'edge' ? 'line' : 'vertex')) {
            message('Pick a ' + kind + ' on the same mesh.');
            return true;
        }
        const ids = kind === 'edge' ? hit.vertices.slice() : [hit.vertex];
        if (!source) {
            pending.source = ids;
            mesh.getSelectedVertices(true).replace(ids);
            mesh.getSelectedEdges(true).replace(kind === 'edge' ? [ids] : []);
            mesh.getSelectedFaces(true).empty();
            updateSelection();
            button.textContent = 'Pick target ' + kind + ' · Cancel';
        } else if (!ids.every(id => source.includes(id))) {
            cancel();
            if (source.every(id => mesh.vertices[id])) weld(mesh,source,ids);
        }
        return true;
    };

    function flatten() {
        const mesh = Mesh.selected[0];
        const faces = mesh.getSelectedFaces().map(key => mesh.faces[key]).filter(f => f?.vertices.length >= 3);
        if (!faces.length) return message('Select faces to flatten.');
        const ids = [...new Set(faces.flatMap(f => f.vertices))];
        const center = new THREE.Vector3();
        for (const id of ids) center.add(point(mesh,id));
        center.divideScalar(ids.length);
        const average = new THREE.Vector3();
        for (const face of faces) {
            const vertices = face.getSortedVertices().map(id => point(mesh,id));
            for (let i=2; i<vertices.length; i++) {
                const triangle = new THREE.Triangle(vertices[0],vertices[i-1],vertices[i]);
                average.addScaledVector(triangle.getNormal(new THREE.Vector3()), triangle.getArea());
            }
        }
        new Dialog('tablet_flatten_dialog',{
            title:'Flatten Faces', width:380,
            form:{axis:{label:'Plane through center', type:'select', value:'normal',
                options:{normal:'Average face normal', x:'Local X constant', y:'Local Y constant', z:'Local Z constant'}}},
            onConfirm({axis}) {
                if (mesh !== Mesh.selected[0]) return;
                const normal = axis === 'normal' ? average.clone().normalize() :
                    new THREE.Vector3().setComponent('xyz'.indexOf(axis),1);
                if (!normal.lengthSq()) {
                    message('Normals cancel out. Choose a local axis.');
                    return false;
                }
                const next = ids.map(id => {
                    const p = point(mesh,id);
                    return p.addScaledVector(normal, center.clone().sub(p).dot(normal));
                });
                if (next.every((p,i) => p.distanceToSquared(point(mesh,ids[i])) < 1e-18)) {
                    return message('Already flat on this plane.');
                }
                Undo.initEdit({elements:[mesh]});
                next.forEach((p,i) => p.toArray(mesh.vertices[ids[i]]));
                finish(mesh,'Flatten faces');
            }
        }).show();
    }

    window.addEventListener('load', () => {
        function register(id,name,icon,kind,click) {
            const action = new Action('tablet_'+id, {
                name,icon,category:'edit',
                condition:() => Modes.edit && Mesh.selected.length === 1 && mode() === kind,
                click
            });
            MenuBar.addAction(action,'mesh.0');
        }
        register('merge_vertices','Merge Vertices to Target','merge','vertex',() => arm('vertex'));
        register('merge_edges','Merge Edges to Target','merge','edge',() => arm('edge'));
        register('flatten','Flatten Faces','layers','face',flatten);
        Blockbench.on('unselect_project select_mode undo redo',cancel);
        Blockbench.on('update_selection',() => {
            if (pending && (!pending.mesh.selected || mode() !== pending.kind)) cancel();
        });
        window.addEventListener('keydown',event => { if (event.key === 'Escape') cancel(); });
    },{once:true});
})();
