import { IslandLock } from "./tablet_island_lock";
// Face mirror targets use texture-pixel coordinates so the 2D and 3D brush paths agree.
export const FaceMirror = {
	axis: null,
	target: null,

	setup() {
		Vue.observable(this);
		const menu = new Menu('tablet_face_mirror', [
			{name: 'Mirror Left ↔ Right', icon: 'flip', marked: () => this.axis === 'x', click: () => this.enable('x')},
			{name: 'Mirror Top ↔ Bottom', icon: 'swap_vert', marked: () => this.axis === 'y', click: () => this.enable('y')},
			{name: 'Pick Another Face', icon: 'select_all', condition: () => !!this.target, click: () => this.pickAgain()},
			{name: 'Turn Off Face Mirror', icon: 'close', condition: () => !!this.axis, click: () => this.reset()}
		]);
		new Action('tablet_face_mirror', {
			name: 'Face Mirror', icon: 'flip', category: 'paint',
			condition: () => Modes.paint && !Format.image_editor,
			click: event => menu.open(event?.currentTarget || event)
		});
		Blockbench.on('unselect_project', () => this.reset());
	},

	enable(axis) {
		IslandLock.reset();
		this.axis = axis;
		if (Toolbox.selected.id !== 'brush_tool' && Toolbox.selected.id !== 'eraser') {
			BarItems.brush_tool.select();
		}
		if (!this.target) this.pickAgain();
	},

	pickAgain() {
		this.target = null;
		Blockbench.showQuickMessage('Tap a rectangular UV face in the 3D viewport');
	},

	reset() {
		this.axis = null;
		this.target = null;
	},

	getBounds(face, texture) {
		let corners;
		if (face instanceof CubeFace) {
			let [u0, v0, u1, v1] = face.uv;
			corners = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
		} else if (face instanceof MeshFace && face.vertices.length === 4) {
			corners = face.getSortedVertices().map(key => face.uv[key]);
		} else {
			return;
		}
		if (corners.some(point => !point?.every(Number.isFinite))) return;

		const left = Math.min(...corners.map(point => point[0]));
		const right = Math.max(...corners.map(point => point[0]));
		const top = Math.min(...corners.map(point => point[1]));
		const bottom = Math.max(...corners.map(point => point[1]));
		const epsilon = 0.00001;
		if (right - left < epsilon || bottom - top < epsilon) return;
		const ids = new Set();
		for (let i = 0; i < corners.length; i++) {
			const [u, v] = corners[i];
			const next = corners[(i + 1) % corners.length];
			const alongU = Math.abs(u - next[0]) < epsilon;
			const alongV = Math.abs(v - next[1]) < epsilon;
			if (alongU === alongV) return;
			if ((Math.abs(u - left) >= epsilon && Math.abs(u - right) >= epsilon)
				|| (Math.abs(v - top) >= epsilon && Math.abs(v - bottom) >= epsilon)) return;
			ids.add((Math.abs(u - right) < epsilon ? 1 : 0) + (Math.abs(v - bottom) < epsilon ? 2 : 0));
		}
		if (ids.size !== 4 || !texture.width || !Number.isInteger(texture.display_height) || texture.display_height <= 0) return;
		const uvWidth = texture.getUVWidth(), uvHeight = texture.getUVHeight();
		if (!(uvWidth > 0 && uvHeight > 0) ||
			left < -epsilon || top < -epsilon || right > uvWidth + epsilon || bottom > uvHeight + epsilon) return;
		// Include texels whose centers lie within the face. Bounds are half-open.
		const texel = (value, uvSize, bitmapSize) => Math.ceil(value / uvSize * bitmapSize - 0.5);
		const bounds = [
			texel(left, uvWidth, texture.width), texel(top, uvHeight, texture.display_height),
			texel(right, uvWidth, texture.width), texel(bottom, uvHeight, texture.display_height)
		];
		if (bounds[0] < bounds[2] && bounds[1] < bounds[3]) return bounds;
	},

	boundsForTarget(texture) {
		const {target} = this;
		if (!target || target.texture !== texture || !Outliner.elements.includes(target.element) ||
			target.element.locked || target.element.faces[target.key] !== target.face ||
			Painter.getTextureToEdit(target.face.getTexture()) !== texture) return;
		return this.getBounds(target.face, texture);
	},

	// Return a stroke snapshot, or false when this contact is reserved for picking.
	start(texture, x, y, data) {
		if (!this.axis || (Toolbox.selected.id !== 'brush_tool' && Toolbox.selected.id !== 'eraser')) return;
		if (!this.target) {
			if (!data) {
				Blockbench.showQuickMessage('Pick a face in the 3D viewport first');
				return false;
			}
			const face = data.element.faces[data.face];
			if (!this.getBounds(face, texture)) {
				Blockbench.showQuickMessage('Choose a face with rectangular UVs inside the texture');
				return false;
			}
			this.target = Object.freeze({element: data.element, key: data.face, face, texture});
			Blockbench.showQuickMessage('Face selected for mirror painting');
			return false;
		}
		const bounds = this.boundsForTarget(texture);
		if (!bounds) {
			Blockbench.showQuickMessage('Open Face Mirror to pick another face');
			return false;
		}
		if (data && (data.element !== this.target.element || data.face !== this.target.key)) {
			Blockbench.showQuickMessage('Paint on the mirror face or pick another face');
			return false;
		}
		const frameOffset = texture.currentFrame * texture.display_height;
		bounds[1] += frameOffset;
		bounds[3] += frameOffset;
		if (x < bounds[0] || x >= bounds[2] || y < bounds[1] || y >= bounds[3]) return false;
		return {texture, element: this.target.element, key: this.target.key, bounds, axis: this.axis};
	},

	guide(texture) {
		if (!this.axis || !texture) return;
		const bounds = this.boundsForTarget(texture);
		if (!bounds) return;
		const [left, top, right, bottom] = bounds;
		const vertical = this.axis === 'x';
		return {
			left: 100 * (vertical ? (left + right) / 2 : left) / texture.width + '%',
			top: 100 * (vertical ? top : (top + bottom) / 2) / texture.display_height + '%',
			width: vertical ? '0px' : 100 * (right - left) / texture.width + '%',
			height: vertical ? 100 * (bottom - top) / texture.display_height + '%' : '0px',
			borderLeftWidth: vertical ? '1px' : '0px',
			borderTopWidth: vertical ? '0px' : '1px'
		};
	}
};
