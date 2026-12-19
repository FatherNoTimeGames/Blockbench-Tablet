// Layer history needs complete snapshots for arbitrary undo/redo and layer resizes.
// Share identical tiles across snapshots and materialize ImageData only on read.
(() => {
    const tileSize = 32;
    const budget = 64 * 1024 * 1024;
    const latest = new WeakMap();
    const costs = new WeakMap();

    function sameTile(pixels, offset, stride, tile, width, height) {
        for (let y = 0; y < height; y++) {
            const row = offset + y * stride;
            const start = y * width;
            for (let x = 0; x < width; x++) {
                if (pixels[row + x] !== tile[start + x]) return false;
            }
        }
        return true;
    }

    function copyTile(pixels, offset, stride, width, height) {
        const tile = new Uint32Array(width * height);
        for (let y = 0; y < height; y++) {
            const start = offset + y * stride;
            tile.set(pixels.subarray(start,start + width),y * width);
        }
        return tile;
    }

    function readImage({width,height,tiles}) {
        const image = new ImageData(width,height);
        const pixels = new Uint32Array(image.data.buffer);
        let index = 0;
        for (let y = 0; y < height; y += tileSize) {
            const h = Math.min(height - y,tileSize);
            for (let x = 0; x < width; x += tileSize) {
                const w = Math.min(width - x,tileSize);
                const tile = tiles[index++];
                for (let row = 0; row < h; row++) {
                    pixels.set(tile.subarray(row*w,(row+1)*w),(y+row)*width+x);
                }
            }
        }
        return image;
    }

    function compact(copy, layer) {
        const image = copy?.image_data;
        if (!(image instanceof ImageData) || !(image.data instanceof Uint8ClampedArray)) return 0;
        const {width,height,data} = image;
        if (data.byteLength <= 4096 || image.colorSpace === 'display-p3') return data.byteLength;
        const pixels = new Uint32Array(data.buffer,data.byteOffset,data.length/4);
        const previous = latest.get(layer);
        const prior = previous?.width === width && previous.height === height ? previous.tiles : [];
        const tiles = [];
        let bytes = 0;
        for (let y = 0; y < height; y += tileSize) {
            const h = Math.min(height - y,tileSize);
            for (let x = 0; x < width; x += tileSize) {
                const w = Math.min(width - x,tileSize);
                const offset = y*width+x;
                let tile = prior[tiles.length];
                if (!tile || !sameTile(pixels,offset,width,tile,w,h)) {
                    tile = copyTile(pixels,offset,width,w,h);
                    bytes += tile.byteLength;
                }
                tiles.push(tile);
            }
        }
        const snapshot = {width,height,tiles};
        latest.set(layer,snapshot);
        // Bind just the snapshot, so the getter cannot retain the source buffer.
        Object.defineProperty(copy,'image_data',{enumerable:true, configurable:true,
            get:readImage.bind(null,snapshot)});
        return bytes;
    }

    function reduceHistory() {
        if (!window.Project || Project.EditSession || Undo.index !== Undo.history.length) return;
        const history = Undo.history;
        const entry = history.at(-1);
        if (!entry || costs.has(entry) || !entry.before || !entry.post) return;
        const {before,post} = entry;
        if (!before.layers && !before.textures && !post.layers && !post.textures) return;
        let bytes = 0;
        // A stroke snapshots just the active layer. Paste, Place and structural
        // layer edits may instead include every layer inside the texture copy.
        const byId = new Map();
        for (const save of [before,post]) {
            for (const layer of save.aspects?.layers || []) byId.set(layer.uuid,layer);
            for (const texture of save.aspects?.textures || []) {
                for (const layer of texture.layers || []) byId.set(layer.uuid,layer);
            }
        }
        for (const save of [before,post]) {
            const images = Object.values(save.layers || {});
            for (const texture of Object.values(save.textures || {})) {
                for (const layer of texture.layers || []) images.push(layer);
            }
            for (const copy of images) {
                if (!byId.has(copy.uuid)) byId.set(copy.uuid,{});
                bytes += compact(copy,byId.get(copy.uuid));
            }
        }
        costs.set(entry,bytes);
        // Dense edits may replace every tile. Keep at least the newest edit.
        let total = 0;
        for (let i = history.length-1; i >= 0; i--) {
            total += costs.get(history[i]) || 0;
            if (total > budget && i < history.length-1) {
                history.splice(0,i+1);
                Undo.index = history.length;
                break;
            }
        }
    }

    window.addEventListener('load',() => Blockbench.on('finished_edit',reduceHistory),{once:true});
})();
