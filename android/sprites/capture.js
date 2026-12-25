// Shared sprite capture. Never reparent an editor object or change shared geometry.
(() => {
    const counts = [1, 2, 4, 8, 16, 32];
    const maxPixels = 4194304;

    function matrixFor(node, rest) {
        const matrix = new THREE.Matrix4();
        for (let o = node; o && o !== Project.model_3d; o = o.parent) {
            if (!o.visible) return null;
            const bind = rest && o.fix_rotation;
            const rotation = bind ? new THREE.Quaternion().setFromEuler(o.fix_rotation) : o.quaternion;
            const scale = bind ? new THREE.Vector3(1, 1, 1) : o.scale;
            const position = rest && o.fix_position || o.position;
            matrix.premultiply(new THREE.Matrix4().compose(position, rotation, scale));
        }
        return matrix;
    }

    function release(scene) {
        for (const object of scene.children) object.geometry.dispose();
        scene.clear();
    }

    function snapshot(rest) {
        const scene = new THREE.Scene();
        try {
            for (const element of Outliner.elements) {
                if (!(element instanceof Cube || element instanceof Mesh) || !element.visibility) continue;
                const source = element.mesh;
                if (!source?.geometry?.attributes.position?.count || source.geometry.index?.count === 0) continue;
                const world = matrixFor(source, rest);
                if (!world) continue;
                const copy = new THREE.Mesh(source.geometry.clone(), source.material);
                copy.userData.sourceElement = element;
                scene.add(copy);
                copy.matrixAutoUpdate = false;
                copy.matrix.copy(world);
                copy.frustumCulled = false;
                copy.renderOrder = source.renderOrder;
                const attributes = copy.geometry.attributes;
                attributes.highlight?.array.fill(0);
                // Weighted meshes store deformed coordinates in their display buffers.
                if (rest && element instanceof Mesh && element.getArmature()) {
                    let index = 0;
                    for (const face of Object.values(element.faces)) {
                        if (face.vertices.length < 3) continue;
                        for (const key of face.vertices) attributes.position.setXYZ(index++, ...element.vertices[key]);
                    }
                }
            }
            if (!scene.children.length) throw Error('Show a cube or mesh to render.');
            scene.updateMatrixWorld(true);
            return scene;
        } catch (error) {
            release(scene);
            throw error;
        }
    }

    function validate(o) {
        if (![o.w, o.h].every(n => Number.isInteger(n) && n >= 1 && n <= 2048))
            throw Error('Use whole cell dimensions from 1 to 2048 px.');
        if (!Number.isInteger(o.pad) || o.pad < 0 || 2*o.pad >= Math.min(o.w, o.h))
            throw Error('Padding must leave space inside the cell.');
        if (!counts.includes(o.count) || !Number.isFinite(o.start) || Math.abs(o.start) > 360 || !(o.elevation >= 0 && o.elevation <= 90))
            throw Error('Use 0–90° elevation and −360° to 360° start.');
    }

    // North (-Z) is the model front. Build an explicit basis even at the top pole.
    function basis(angle, elevation) {
        const a = angle*Math.PI/180, e = elevation*Math.PI/180;
        const x = new THREE.Vector3(-Math.cos(a), 0, Math.sin(a));
        const z = new THREE.Vector3(-Math.sin(a)*Math.cos(e), Math.sin(e), -Math.cos(a)*Math.cos(e));
        const y = new THREE.Vector3().crossVectors(z, x);
        return {angle, x, y, z};
    }

    function bounds(scene, view, anchor) {
        const box = new THREE.Box3();
        const p = new THREE.Vector3();
        for (const object of scene.children) {
            const {attributes, index} = object.geometry;
            const length = index ? index.count : attributes.position.count;
            for (let i = 0; i < length; i++) {
                p.fromBufferAttribute(attributes.position, index ? index.getX(i) : i)
                    .applyMatrix4(object.matrix).sub(anchor);
                p.set(p.dot(view.x), p.dot(view.y), p.dot(view.z));
                box.expandByPoint(p);
            }
        }
        return box;
    }

    async function plan(scene, o, lock, tick, jobs) {
        validate(o);
        const anchor = lock ? lock.anchor.clone() : new THREE.Vector3();
        const axis = {x:new THREE.Vector3(1,0,0), y:new THREE.Vector3(0,1,0), z:new THREE.Vector3(0,0,1)};
        const center = !lock && o.anchor === 'center';
        const modelBox = new THREE.Box3(), box = new THREE.Box3(), views = [];
        for (let i = 0; i < o.count; i++) {
            const angle = ((o.start + i*360/o.count) % 360 + 360) % 360;
            views.push(basis(angle, o.elevation));
        }
        const frames = jobs.reduce((n,j)=>n+j.times.length,0);
        if (frames*o.count > SpriteMotion.maxFrames)
            throw Error('Too many cells. Reduce the range, directions or FPS.');
        const largest = Math.max(...jobs.map(j=>j.times.length));
        if (!lock) validateSheet(o.w,o.h,o.count,largest);
        const perView = views.map(()=>new THREE.Box3());
        const zero = new THREE.Vector3();
        let sampled = 0, last = performance.now();
        for (const job of jobs) {
            for (const time of job.times) {
                if (job.clip) SpriteMotion.sample(scene,job.clip,time);
                if (center) modelBox.union(bounds(scene,axis,zero));
                for (let i=0;i<views.length;i++) {
                    perView[i].union(bounds(scene,views[i],zero));
                    if (performance.now()-last > 12) {
                        await tick(sampled,frames);
                        last = performance.now();
                    }
                }
                sampled++;
            }
        }
        if (center) modelBox.getCenter(anchor);
        views.forEach((v,i)=>{
            const offset=new THREE.Vector3(anchor.dot(v.x),anchor.dot(v.y),anchor.dot(v.z));
            box.union(perView[i].translate(offset.negate()));
        });
        const size = box.getSize(new THREE.Vector3());
        const scale = lock ? lock.scale : Math.min((o.w-2*o.pad)/size.x, (o.h-2*o.pad)/size.y);
        if (!(scale > 0 && Number.isFinite(scale) && size.x > 1e-7 && size.y > 1e-7))
            throw Error('No projected area. Try a different view.');
        const mid = box.getCenter(new THREE.Vector3());
        let w = o.w, h = o.h, px = w/2 - mid.x*scale, py = h/2 + mid.y*scale;
        if (lock) {
            // Keep the pixel grid aligned to the original pivot, even across equipment swaps.
            const grow = o.crop === 'expand';
            function edge(distance, previous) {
                const needed = Math.ceil(distance*scale + o.pad - previous - 1e-7);
                return previous + (grow ? Math.max(0, needed) : needed);
            }
            px = edge(-box.min.x,lock.px);
            py = edge(box.max.y,lock.py);
            w = Math.round(px + edge(box.max.x,lock.w-lock.px));
            h = Math.round(py + edge(-box.min.y,lock.h-lock.py));
        }
        const height = h*o.count;
        validateSheet(w,h,o.count,largest);
        return {views, w, h, height, scale, anchor, px, py, depth: Math.max(Math.abs(box.min.z),Math.abs(box.max.z))+1};
    }

    function validateSheet(w,h,count,columns) {
        const width=w*columns, height=h*count;
        if (w<1 || h<1 || w>2048 || h>2048 || width>8192 || height>8192 || width*height>maxPixels) {
            const limit=Math.min(Math.floor(8192/w),Math.floor(maxPixels/(w*height)));
            throw Error('Sheet too large. Reduce cell size or directions.'+
                (columns>1 && limit>0 ? ' Try '+limit+' frames or fewer.' : ' Limit 4 MP and 8192 px per side.'));
        }
    }

    function cameraFor(plan, view) {
        const {px, py, w, h, scale, depth} = plan;
        const camera = new THREE.OrthographicCamera(-px/scale, (w-px)/scale, py/scale, (py-h)/scale, 0, depth*2);
        camera.position.copy(plan.anchor).addScaledVector(view.z, depth);
        camera.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(view.x,view.y,view.z));
        return camera;
    }

    // Borrow the built-in offscreen context for the duration of a capture.
    function surface(scene, plan, o) {
        const renderer = Screencam.NoAAPreview.renderer;
        const old = renderer.getSize(new THREE.Vector2());
        const ratio = renderer.getPixelRatio();
        const factor = o.smooth ? 2 : 1;
        const {w,h} = plan;
        const gl = renderer.getContext();
        function restore() {
            renderer.setSize(old.x, old.y, false);
            if (ratio !== 1) renderer.setPixelRatio(ratio);
            renderer.renderLists.dispose();
        }
        if (gl.isContextLost()) throw Error('Graphics unavailable. Reopen the project.');
        if (w*h*factor*factor > maxPixels || Math.max(w,h)*factor > gl.getParameter(gl.MAX_RENDERBUFFER_SIZE))
            throw Error('Reduce cell size or turn off smoothing.');
        try {
            if (ratio !== 1) renderer.setPixelRatio(1);
            renderer.setSize(w*factor, h*factor, false);
            if (gl.drawingBufferWidth !== w*factor || gl.drawingBufferHeight !== h*factor)
                throw Error('Graphics limit reached. Try a smaller cell.');
        } catch (error) {
            restore();
            throw error;
        }
        function draw(ctx, i, y, x=0) {
            renderer.render(scene, cameraFor(plan, plan.views[i]));
            if (gl.isContextLost()) throw Error('Graphics context lost. No sheet saved.');
            if (o.solid) {
                ctx.fillStyle = o.color;
                ctx.fillRect(x, y, w, h);
            }
            ctx.imageSmoothingEnabled = o.smooth;
            ctx.drawImage(renderer.domElement, x, y, w, h);
        }
        return {draw, restore};
    }
    window.TabletSprites = {counts, validate, snapshot, release, plan, surface};
})();
