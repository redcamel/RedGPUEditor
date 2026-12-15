import * as e from "redgpu";
// src/editor/assets/HdrEquirectConverter.ts
var t = 1 / (Math.PI * 2), n = 1 / Math.PI, r = 1 / 2.2;
function i(e) {
	let t = (e / (1 + Math.max(0, e))) ** +r;
	return Math.round((t < 0 ? 0 : t > 1 ? 1 : t) * 255);
}
function a(e, t, n, r) {
	let i = t.pos;
	if (n >= 8 && n <= 32767 && i + 4 <= e.length) {
		let a = e[i], o = e[i + 1], s = e[i + 2], c = e[i + 3];
		if (a === 2 && o === 2 && (s << 8 | c) === n) {
			let a = i + 4;
			for (let t = 0; t < 4; t += 1) {
				let i = 0, o = t * n;
				for (; i < n;) {
					if (a >= e.length) return !1;
					let t = e[a++];
					if (t > 128) {
						let s = t - 128;
						if (i + s > n || a >= e.length) return !1;
						let c = e[a++];
						for (let e = 0; e < s; e += 1) r[o + i + e] = c;
						i += s;
					} else {
						if (t === 0 || i + t > n || a + t > e.length) return !1;
						for (let n = 0; n < t; n += 1) r[o + i + n] = e[a++];
						i += t;
					}
				}
			}
			return t.pos = a, !0;
		}
	}
	if (i + n * 4 > e.length) return !1;
	for (let t = 0; t < n; t += 1) {
		let a = i + t * 4;
		r[t] = e[a], r[n + t] = e[a + 1], r[n * 2 + t] = e[a + 2], r[n * 3 + t] = e[a + 3];
	}
	return t.pos = i + n * 4, !0;
}
function o(e) {
	let t = new Uint8Array(e);
	if (t.length < 16) return null;
	let n = Math.min(t.length, 2048), r = "";
	for (let e = 0; e < n; e += 1) r += String.fromCharCode(t[e]);
	if (!r.startsWith("#?RADIANCE") && !r.startsWith("#?RGBE")) return null;
	let i = r.match(/\r?\n-Y\s+(\d+)\s+\+X\s+(\d+)\r?\n/);
	if (!i || i.index === void 0) return null;
	let o = Number(i[1]), s = Number(i[2]);
	if (!Number.isFinite(s) || !Number.isFinite(o) || s <= 0 || o <= 0 || s > 8192 || o > 4096) return null;
	let c = i.index + i[0].length, l = new Float32Array(s * o * 3), u = new Uint8Array(s * 4), d = { pos: c };
	for (let e = 0; e < o; e += 1) {
		if (!a(t, d, s, u)) return null;
		let n = e * s * 3;
		for (let e = 0; e < s; e += 1) {
			let t = u[s * 3 + e], r = t > 0 ? 2 ** (t - 136) : 0, i = n + e * 3;
			l[i] = u[e] * r, l[i + 1] = u[s + e] * r, l[i + 2] = u[s * 2 + e] * r;
		}
	}
	return {
		width: s,
		height: o,
		data: l
	};
}
function s(e, t, n, r) {
	e === 0 ? (r[0] = 1, r[1] = -n, r[2] = -t) : e === 1 ? (r[0] = -1, r[1] = -n, r[2] = t) : e === 2 ? (r[0] = t, r[1] = 1, r[2] = n) : e === 3 ? (r[0] = t, r[1] = -1, r[2] = -n) : e === 4 ? (r[0] = t, r[1] = -n, r[2] = 1) : (r[0] = -t, r[1] = -n, r[2] = -1);
}
function c(e, r = 128) {
	if (typeof document > "u") return null;
	let a = o(e);
	if (!a) return null;
	let c = document.createElement("canvas");
	c.width = r, c.height = r;
	let l = c.getContext("2d");
	if (!l) return null;
	let u = l.createImageData(r, r), d = u.data, f = [
		0,
		0,
		0
	], { width: p, height: m, data: h } = a, g = [];
	for (let e = 0; e < 6; e += 1) {
		for (let a = 0; a < r; a += 1) {
			let o = (a + .5) / r * 2 - 1;
			for (let c = 0; c < r; c += 1) {
				let l = (c + .5) / r * 2 - 1;
				s(e, l, o, f);
				let u = Math.hypot(f[0], f[1], f[2]) || 1, g = f[0] / u, _ = f[1] / u, v = f[2] / u, y = Math.atan2(v, g) * t + .5, b = Math.acos(_ < -1 ? -1 : _ > 1 ? 1 : _) * n, x = Math.min(p - 1, Math.max(0, Math.floor(y * p))), S = (Math.min(m - 1, Math.max(0, Math.floor(b * m))) * p + x) * 3, C = (a * r + c) * 4;
				d[C] = i(h[S]), d[C + 1] = i(h[S + 1]), d[C + 2] = i(h[S + 2]), d[C + 3] = 255;
			}
		}
		l.putImageData(u, 0, 0), g.push(c.toDataURL("image/png"));
	}
	return c.width = 0, c.height = 0, g;
}
// src/editor/assets/ZipArchiveExtractor.ts
var l = 0x6054b50, u = 33639248, d = 67324752, f = 0, p = 8, m = 65535, h = 268435456, g = new TextDecoder("utf-8");
function _(e) {
	return e.replace(/\\/g, "/").replace(/^\/+/, "");
}
function v(e) {
	if (!e || e.endsWith("/")) return !0;
	let t = e.split("/");
	for (let e = 0; e < t.length; e += 1) {
		let n = t[e];
		if (n === "__MACOSX" || n === ".DS_Store") return !0;
	}
	let n = t[t.length - 1] ?? "";
	return !!(n.startsWith("._") || n.toLowerCase() === "thumbs.db");
}
function y(e) {
	let t = e.split("/");
	for (let e = 0; e < t.length; e += 1) if (t[e] === "..") return !0;
	return !1;
}
function b(e, t) {
	let n = Math.max(0, t - 22 - m);
	for (let r = t - 22; r >= n; --r) if (e.getUint32(r, !0) === l) {
		let n = e.getUint16(r + 20, !0);
		if (r + 22 + n === t) return r;
	}
	return -1;
}
async function x(e, t) {
	if (typeof DecompressionStream > "u") return null;
	let n = new DecompressionStream("deflate-raw"), r = n.writable.getWriter(), i = n.readable.getReader(), a = (async () => {
		let t = new Uint8Array(e.byteLength);
		t.set(e), await r.write(t), await r.close();
	})(), o = [], s = 0;
	try {
		for (;;) {
			let { value: e, done: n } = await i.read();
			if (n) break;
			if (e) {
				if (s += e.byteLength, s > t) return await i.cancel(), null;
				o.push(e);
			}
		}
		await a;
	} catch {
		return null;
	}
	let c = new Uint8Array(s), l = 0;
	for (let e = 0; e < o.length; e += 1) c.set(o[e], l), l += o[e].byteLength;
	return c.buffer;
}
async function S(e, t, n) {
	let r = new Uint8Array(t);
	if (r.byteLength < 22) return n.push(`"${e}" is not a valid ZIP archive (file too small).`), [];
	let i = new DataView(t), a = b(i, r.byteLength);
	if (a < 0) return n.push(`"${e}" is not a valid ZIP archive (EOCD record not found).`), [];
	let o = i.getUint16(a + 10, !0), s = i.getUint32(a + 12, !0), c = i.getUint32(a + 16, !0);
	if (o === 65535 || s === 0xffffffff || c === 0xffffffff) return n.push(`"${e}" uses ZIP64 format, which is not supported.`), [];
	if (c + s > r.byteLength) return n.push(`"${e}" has a corrupted Central Directory.`), [];
	let l = [], m = 0, S = c;
	for (let t = 0; t < o && !(S + 46 > r.byteLength); t += 1) {
		if (i.getUint32(S, !0) !== u) {
			n.push(`"${e}" encountered invalid Central Directory entry #${t}.`);
			break;
		}
		let a = i.getUint16(S + 10, !0), o = i.getUint32(S + 20, !0), s = i.getUint32(S + 24, !0), c = i.getUint16(S + 28, !0), b = i.getUint16(S + 30, !0), C = i.getUint16(S + 32, !0), w = i.getUint32(S + 42, !0), T = S + 46, E = T + c;
		if (S = E + b + C, E > r.byteLength) break;
		let D = g.decode(r.subarray(T, E)), O = _(D);
		if (v(O)) continue;
		if (y(O)) {
			n.push(`Skipped unsafe ZIP entry "${D}" in "${e}".`);
			continue;
		}
		if (s === 0xffffffff || o === 0xffffffff) {
			n.push(`Skipped ZIP64 entry "${O}" in "${e}".`);
			continue;
		}
		let ee = h - m;
		if (s > ee) {
			n.push(`Stopped extracting "${e}": exceeded 256 MB uncompressed safety limit.`);
			break;
		}
		if (w + 30 > r.byteLength || i.getUint32(w, !0) !== d) continue;
		let te = i.getUint16(w + 26, !0), ne = i.getUint16(w + 28, !0), re = w + 30 + te + ne, k = re + o;
		if (k > r.byteLength) continue;
		let A = r.subarray(re, k), j = null;
		if (a === f) {
			let e = new Uint8Array(A.byteLength);
			e.set(A), j = e.buffer;
		} else if (a === p) {
			if (j = await x(A, ee), !j) {
				n.push(`Failed to inflate "${O}" from "${e}".`);
				continue;
			}
		} else {
			n.push(`Skipped "${O}" in "${e}": unsupported compression method (${a}).`);
			continue;
		}
		m += j.byteLength;
		let M = O.lastIndexOf("/"), N = M >= 0 ? O.slice(M + 1) : O;
		l.push({
			name: N,
			buffer: j,
			relativePath: O
		});
	}
	return l;
}
async function C(e, t) {
	let n = [];
	return {
		files: await S(e, t, n),
		warnings: n
	};
}
// src/editor/core/ShaderTypes.ts
var w = Object.freeze({
	PLASMA_WAVE: "plasmaWave",
	FRESNEL_RIM: "fresnelRim",
	GRID_HOLOGRAM: "gridHologram"
}), T = Object.freeze({
	plasmaWave: {
		id: w.PLASMA_WAVE,
		label: "Plasma Wave",
		helpers: "",
		fragmentBody: "let uv = inputData.uv;\nlet wave = sin(uv.x * 14.0 + uniforms.uTime * uniforms.uSpeed) * cos(uv.y * 14.0 - uniforms.uTime * uniforms.uSpeed);\nlet glow = 0.5 + 0.5 * wave;\nreturn vec4<f32>(uniforms.uColor.rgb * (0.35 + glow * 0.9), 1.0);",
		uniforms: [
			{
				name: "uTime",
				kind: "float",
				value: 0
			},
			{
				name: "uSpeed",
				kind: "float",
				value: 2.5
			},
			{
				name: "uColor",
				kind: "color",
				value: [
					.22,
					.74,
					.97,
					1
				]
			}
		],
		transparent: !1
	},
	fresnelRim: {
		id: w.FRESNEL_RIM,
		label: "Fresnel Rim",
		helpers: "",
		fragmentBody: "let n = normalize(inputData.vertexNormal);\nlet fresnel = pow(1.0 - abs(n.z), max(0.5, uniforms.uPower));\nlet pulse = 0.75 + 0.25 * sin(uniforms.uTime * 3.0);\nreturn vec4<f32>(uniforms.uColor.rgb * fresnel * pulse + vec3<f32>(0.08, 0.1, 0.14), 1.0);",
		uniforms: [
			{
				name: "uTime",
				kind: "float",
				value: 0
			},
			{
				name: "uPower",
				kind: "float",
				value: 2.2
			},
			{
				name: "uColor",
				kind: "color",
				value: [
					.96,
					.35,
					.52,
					1
				]
			}
		],
		transparent: !1
	},
	gridHologram: {
		id: w.GRID_HOLOGRAM,
		label: "Grid Hologram",
		helpers: "",
		fragmentBody: "let scaled = inputData.uv * uniforms.uScale;\nlet gx = abs(fract(scaled.x - 0.5) - 0.5) / max(fwidth(scaled.x), 0.001);\nlet gy = abs(fract(scaled.y - 0.5) - 0.5) / max(fwidth(scaled.y), 0.001);\nlet lineMask = 1.0 - min(min(gx, gy), 1.0);\nlet scan = 0.65 + 0.35 * sin(inputData.uv.y * 24.0 - uniforms.uTime * 5.0);\nlet alpha = clamp(lineMask * 0.85 + 0.18, 0.18, 0.95);\nreturn vec4<f32>(uniforms.uColor.rgb * scan * (0.4 + lineMask), alpha);",
		uniforms: [
			{
				name: "uTime",
				kind: "float",
				value: 0
			},
			{
				name: "uScale",
				kind: "float",
				value: 10
			},
			{
				name: "uColor",
				kind: "color",
				value: [
					.15,
					.95,
					.78,
					1
				]
			}
		],
		transparent: !0
	}
});
function E(e = w.PLASMA_WAVE, t = !1) {
	let n = T[e];
	return {
		enabled: t,
		label: n.label,
		fragmentBody: n.fragmentBody,
		helpers: n.helpers,
		uniforms: n.uniforms.map((e) => ({
			...e,
			value: Array.isArray(e.value) ? [...e.value] : e.value
		})),
		transparent: n.transparent
	};
}
// src/editor/core/LookDevTypes.ts
var D = Object.freeze({
	BACK: "back",
	FRONT: "front",
	NONE: "none"
}), O = Object.freeze({
	transparent: !1,
	castShadow: !0,
	receiveShadow: !0,
	cullMode: D.BACK,
	ignoreFrustumCulling: !1
}), ee = Object.freeze({
	LINEAR: "linear",
	KHRONOS_PBR_NEUTRAL: "khronosPBRNeutral",
	ACES_FILMIC_HILL: "ACESFilmicHill",
	ACES_FILMIC_NARKOWICZ: "ACESFilmicNarkowicz"
}), te = "__none__";
function ne(e) {
	return e === te;
}
var re = [
	"NORMAL",
	"MULTIPLY",
	"LIGHTEN",
	"SCREEN",
	"LINEAR_DODGE",
	"SUBTRACT",
	"DARKEN",
	"OVERLAY",
	"COLOR_DODGE",
	"COLOR_BURN",
	"HARD_LIGHT",
	"SOFT_LIGHT",
	"DIFFERENCE",
	"EXCLUSION",
	"DIVIDE",
	"VIVID_LIGHT",
	"LINEAR_BURN",
	"PIN_LIGHT",
	"SATURATION",
	"HUE",
	"LUMINOSITY",
	"COLOR",
	"NEGATION"
], k = new Set(re), A = Object.freeze({
	useTint: !1,
	tintHex: "#ff0000",
	tintAlpha: 1,
	tintBlendMode: "MULTIPLY"
});
function j(e) {
	if (!e) return { ...A };
	let t = e.tintAlpha, n = typeof t == "number" && Number.isFinite(t) ? Math.max(0, Math.min(1, t)) : A.tintAlpha;
	return {
		useTint: e.useTint === void 0 ? A.useTint : !!e.useTint,
		tintHex: I(e.tintHex ?? A.tintHex, A.tintHex),
		tintAlpha: n,
		tintBlendMode: typeof e.tintBlendMode == "string" && k.has(e.tintBlendMode) ? e.tintBlendMode : A.tintBlendMode
	};
}
var M = Object.freeze({
	CLAMP_TO_EDGE: "clamp-to-edge",
	REPEAT: "repeat",
	MIRROR_REPEAT: "mirror-repeat"
}), N = Object.freeze({
	LINEAR: "linear",
	NEAREST: "nearest"
}), ie = Object.freeze({
	BASE_COLOR: "baseColor",
	NORMAL: "normal",
	EMISSIVE: "emissive",
	SPECULAR: "specular",
	SPECULAR_COLOR: "specularColor"
}), P = Object.freeze({
	addressModeU: M.CLAMP_TO_EDGE,
	addressModeV: M.CLAMP_TO_EDGE,
	filter: N.LINEAR,
	mipmapFilter: N.LINEAR,
	maxAnisotropy: 1
}), F = Object.freeze({
	PBR: "pbr",
	PHONG: "phong",
	COLOR: "color",
	BITMAP: "bitmap",
	SHADER: "shader"
});
function ae(e) {
	return e === F.PHONG || e === F.COLOR || e === F.BITMAP || e === F.SHADER ? e : F.PBR;
}
var oe = Object.freeze({
	SOLID: "solid",
	SKYBOX: "skybox",
	ATMOSPHERE: "atmosphere"
});
Object.freeze([
	512,
	1024,
	2048,
	4096
]);
function I(e, t = "#ffffff") {
	let n = typeof e == "string" ? e.trim() : "", r = n.startsWith("#") ? n.slice(1) : n;
	return /^[0-9a-fA-F]{6}$/.test(r) ? `#${r.toLowerCase()}` : /^[0-9a-fA-F]{3}$/.test(r) ? `#${r[0] + r[0]}${r[1] + r[1]}${r[2] + r[2]}`.toLowerCase() : t;
}
function se(e) {
	let t = Math.round(Math.max(0, Math.min(1, e)) * 255);
	return Math.max(0, Math.min(255, t));
}
function ce(e) {
	return `#${se(e[0] ?? 1).toString(16).padStart(2, "0")}${se(e[1] ?? 1).toString(16).padStart(2, "0")}${se(e[2] ?? 1).toString(16).padStart(2, "0")}`;
}
function le(e) {
	let t = Math.max(0, Math.min(1, e));
	return t <= .0031308 ? t * 12.92 : 1.055 * t ** (1 / 2.4) - .055;
}
function L(e) {
	return ce([
		le(e[0] ?? 1),
		le(e[1] ?? 1),
		le(e[2] ?? 1)
	]);
}
function ue(e = "#5b8def", t = F.PBR) {
	return {
		materialType: ae(t),
		shininess: 32,
		baseColorHex: I(e, "#5b8def"),
		opacity: 1,
		metallicFactor: 0,
		roughnessFactor: .45,
		emissiveHex: "#000000",
		emissiveStrength: 1,
		normalScale: 1,
		occlusionStrength: 1,
		doubleSided: !1,
		unlit: !1,
		ior: 1.5,
		textureOffsetU: 0,
		textureOffsetV: 0,
		textureScaleU: 1,
		textureScaleV: 1,
		alphaBlend: 0,
		useCutOff: !1,
		cutOff: .5,
		use2PathRender: !1,
		useVertexColor: !1,
		useTint: !1,
		tintHex: "#ff0000",
		tintAlpha: 1,
		tintBlendMode: "MULTIPLY",
		useClearcoat: !1,
		clearcoatFactor: .5,
		clearcoatRoughnessFactor: .1,
		clearcoatNormalScale: 1,
		useTransmission: !1,
		transmissionFactor: .5,
		useVolume: !1,
		thicknessFactor: 0,
		attenuationDistance: 1e3,
		attenuationColorHex: "#ffffff",
		dispersion: 0,
		useDiffuseTransmission: !1,
		diffuseTransmissionFactor: 0,
		diffuseTransmissionColorHex: "#ffffff",
		useSheen: !1,
		sheenColorHex: "#ffffff",
		sheenRoughnessFactor: .4,
		useIridescence: !1,
		iridescenceFactor: .5,
		iridescenceIor: 1.3,
		iridescenceThicknessMin: 100,
		iridescenceThicknessMax: 400,
		useSpecular: !1,
		specularFactor: 1,
		specularColorHex: "#ffffff",
		useAnisotropy: !1,
		anisotropyStrength: .5,
		anisotropyRotation: 0,
		baseColorTextureId: null,
		normalTextureId: null,
		metallicRoughnessTextureId: null,
		occlusionTextureId: null,
		emissiveTextureId: null,
		clearcoatTextureId: null,
		clearcoatRoughnessTextureId: null,
		clearcoatNormalTextureId: null,
		transmissionTextureId: null,
		thicknessTextureId: null,
		diffuseTransmissionTextureId: null,
		diffuseTransmissionColorTextureId: null,
		sheenColorTextureId: null,
		sheenRoughnessTextureId: null,
		iridescenceTextureId: null,
		iridescenceThicknessTextureId: null,
		specularTextureId: null,
		specularColorTextureId: null,
		anisotropyTextureId: null
	};
}
function de() {
	return {
		skyMode: oe.SKYBOX,
		useCustomBackground: !1,
		backgroundHex: "#12151c",
		showSkybox: !0,
		iblLuminance: 25e3,
		iblIntensity: 1,
		skyboxLuminance: 25e3,
		skyboxBlur: 0,
		skyboxOpacity: 1,
		skyboxIntensity: 1,
		useSkyAtmosphere: !1,
		cloudCoverage: .4,
		cloudDensity: .7,
		cloudHeight: 5,
		cloudTimeMultiplier: 0,
		sunSize: .533,
		sunLimbDarkening: .5,
		mieAnisotropy: .8,
		multiScatteringFactor: 1,
		aerialPerspectiveDistanceScale: 100,
		aerialPerspectiveStartDepth: 0,
		toneMappingMode: ee.ACES_FILMIC_HILL,
		toneMappingContrast: 1,
		toneMappingBrightness: 0,
		useAmbientLight: !1,
		ambientColorHex: "#add8e6",
		ambientLux: 50,
		shadowBias: .005,
		shadowStrength: 1,
		shadowMapSize: 2048,
		shadowCascadeCount: 4,
		shadowMaxDistance: 200
	};
}
Object.freeze(de());
// src/editor/core/AnimationTypes.ts
var fe = Object.freeze({
	BEZIER: "bezier",
	LINEAR: "linear",
	STEP: "step"
});
Object.freeze({
	AUTO: "auto",
	ALIGNED: "aligned",
	BROKEN: "broken"
});
var R = Object.freeze({
	POS_X: "transform.x",
	POS_Y: "transform.y",
	POS_Z: "transform.z",
	ROT_X: "transform.rotationX",
	ROT_Y: "transform.rotationY",
	ROT_Z: "transform.rotationZ",
	SCALE_X: "transform.scaleX",
	SCALE_Y: "transform.scaleY",
	SCALE_Z: "transform.scaleZ",
	MAT_OPACITY: "material.opacity",
	MAT_ROUGHNESS: "material.roughness",
	MAT_METALLIC: "material.metallic",
	MAT_EMISSIVE_STRENGTH: "material.emissiveStrength",
	LIGHT_INTENSITY: "light.intensity",
	LIGHT_ELEVATION: "light.elevation",
	LIGHT_AZIMUTH: "light.azimuth",
	CAMERA_FOV: "camera.fov",
	UI2D_X: "transform2D.x",
	UI2D_Y: "transform2D.y",
	UI2D_ROT: "transform2D.rotation",
	UI2D_SCALE_X: "transform2D.scaleX",
	UI2D_SCALE_Y: "transform2D.scaleY",
	UI2D_OPACITY: "transform2D.opacity"
});
Object.freeze({
	[R.POS_X]: {
		label: "Position X",
		shortLabel: "Pos X",
		channelColor: "#f87171",
		group: "Transform"
	},
	[R.POS_Y]: {
		label: "Position Y",
		shortLabel: "Pos Y",
		channelColor: "#4ade80",
		group: "Transform"
	},
	[R.POS_Z]: {
		label: "Position Z",
		shortLabel: "Pos Z",
		channelColor: "#60a5fa",
		group: "Transform"
	},
	[R.ROT_X]: {
		label: "Rotation X",
		shortLabel: "Rot X",
		channelColor: "#f87171",
		group: "Transform"
	},
	[R.ROT_Y]: {
		label: "Rotation Y",
		shortLabel: "Rot Y",
		channelColor: "#4ade80",
		group: "Transform"
	},
	[R.ROT_Z]: {
		label: "Rotation Z",
		shortLabel: "Rot Z",
		channelColor: "#60a5fa",
		group: "Transform"
	},
	[R.SCALE_X]: {
		label: "Scale X",
		shortLabel: "Scale X",
		channelColor: "#f87171",
		group: "Transform"
	},
	[R.SCALE_Y]: {
		label: "Scale Y",
		shortLabel: "Scale Y",
		channelColor: "#4ade80",
		group: "Transform"
	},
	[R.SCALE_Z]: {
		label: "Scale Z",
		shortLabel: "Scale Z",
		channelColor: "#60a5fa",
		group: "Transform"
	},
	[R.MAT_OPACITY]: {
		label: "Material Opacity",
		shortLabel: "Opacity",
		channelColor: "#c084fc",
		group: "Material"
	},
	[R.MAT_ROUGHNESS]: {
		label: "Material Roughness",
		shortLabel: "Roughness",
		channelColor: "#a78bfa",
		group: "Material"
	},
	[R.MAT_METALLIC]: {
		label: "Material Metallic",
		shortLabel: "Metallic",
		channelColor: "#818cf8",
		group: "Material"
	},
	[R.MAT_EMISSIVE_STRENGTH]: {
		label: "Emissive Strength",
		shortLabel: "Emissive",
		channelColor: "#f472b6",
		group: "Material"
	},
	[R.LIGHT_INTENSITY]: {
		label: "Light Intensity",
		shortLabel: "Intensity",
		channelColor: "#fbbf24",
		group: "Light"
	},
	[R.LIGHT_ELEVATION]: {
		label: "Sun Elevation",
		shortLabel: "Elevation",
		channelColor: "#f59e0b",
		group: "Light"
	},
	[R.LIGHT_AZIMUTH]: {
		label: "Sun Azimuth",
		shortLabel: "Azimuth",
		channelColor: "#fcd34d",
		group: "Light"
	},
	[R.CAMERA_FOV]: {
		label: "Camera FOV",
		shortLabel: "FOV",
		channelColor: "#38bdf8",
		group: "Camera"
	},
	[R.UI2D_X]: {
		label: "2D Position X",
		shortLabel: "2D X",
		channelColor: "#f87171",
		group: "UI 2D"
	},
	[R.UI2D_Y]: {
		label: "2D Position Y",
		shortLabel: "2D Y",
		channelColor: "#4ade80",
		group: "UI 2D"
	},
	[R.UI2D_ROT]: {
		label: "2D Rotation",
		shortLabel: "2D Rot",
		channelColor: "#60a5fa",
		group: "UI 2D"
	},
	[R.UI2D_SCALE_X]: {
		label: "2D Scale X",
		shortLabel: "2D Sx",
		channelColor: "#f87171",
		group: "UI 2D"
	},
	[R.UI2D_SCALE_Y]: {
		label: "2D Scale Y",
		shortLabel: "2D Sy",
		channelColor: "#4ade80",
		group: "UI 2D"
	},
	[R.UI2D_OPACITY]: {
		label: "2D Opacity",
		shortLabel: "2D Opacity",
		channelColor: "#c084fc",
		group: "UI 2D"
	}
}), Object.freeze({
	LINEAR: "linear",
	EASE_IN: "easeIn",
	EASE_OUT: "easeOut",
	EASE_IN_OUT: "easeInOut",
	STEP: "step"
});
function pe(e) {
	return {
		id: e.id,
		time: e.time,
		value: e.value,
		interpolation: e.interpolation,
		inTangent: [e.inTangent[0], e.inTangent[1]],
		outTangent: [e.outTangent[0], e.outTangent[1]],
		tangentMode: e.tangentMode
	};
}
function me(e) {
	return {
		id: e.id,
		nodeId: e.nodeId,
		property: e.property,
		enabled: e.enabled,
		keyframes: e.keyframes.map(pe)
	};
}
function he(e) {
	return {
		id: e.id,
		name: e.name,
		duration: e.duration,
		fps: e.fps,
		loop: e.loop,
		tracks: e.tracks.map(me)
	};
}
// src/editor/core/TimelineEvaluator.ts
function ge(e, t, n, r, i, a, o, s, c) {
	let l = o - e;
	if (l <= 1e-6 || c <= e) return t;
	if (c >= o) return s;
	let u = n < e ? e : n > o ? o : n, d = i < e ? e : i > o ? o : i, f = -e + 3 * u - 3 * d + o, p = 3 * e - 6 * u + 3 * d, m = -3 * e + 3 * u, h = e - c, g = (c - e) / l, _ = 0, v = 1;
	for (let e = 0; e < 5; e += 1) {
		let e = ((f * g + p) * g + m) * g + h;
		if (e > -1e-6 && e < 1e-6) break;
		e < 0 ? _ = g : v = g;
		let t = (3 * f * g + 2 * p) * g + m;
		if (t > 1e-6) {
			let n = g - e / t;
			g = n > _ && n < v ? n : .5 * (_ + v);
		} else g = .5 * (_ + v);
	}
	let y = 1 - g, b = y * y, x = g * g;
	return b * y * t + 3 * b * g * r + 3 * y * x * a + x * g * s;
}
function _e(e, t) {
	let n = e.length;
	if (n === 0) return NaN;
	if (n === 1 || t <= e[0].time) return e[0].value;
	if (t >= e[n - 1].time) return e[n - 1].value;
	let r = 0, i = n - 1;
	for (; r + 1 < i;) {
		let n = r + i >>> 1;
		e[n].time <= t ? r = n : i = n;
	}
	let a = e[r], o = e[r + 1], s = o.time - a.time;
	if (s <= 1e-6 || a.interpolation === fe.STEP) return a.value;
	if (a.interpolation === fe.LINEAR) {
		let e = (t - a.time) / s;
		return a.value + (o.value - a.value) * e;
	}
	let c = a.outTangent[0] < 0 ? 0 : a.outTangent[0] > s ? s : a.outTangent[0], l = o.inTangent[0] > 0 ? 0 : o.inTangent[0] < -s ? -s : o.inTangent[0];
	return ge(a.time, a.value, a.time + c, a.value + a.outTangent[1], o.time + l, o.value + o.inTangent[1], o.time, o.value, t);
}
function ve(e, t) {
	return !e.enabled || e.keyframes.length === 0 ? NaN : _e(e.keyframes, t);
}
// src/runtime/RuntimeAnimationPlayer.ts
var ye = Math.PI / 180;
function be(e, t, n) {
	switch (t) {
		case R.POS_X:
			e.x = n;
			return;
		case R.POS_Y:
			e.y = n;
			return;
		case R.POS_Z:
			e.z = n;
			return;
		case R.ROT_X:
			e.rotationX = n;
			return;
		case R.ROT_Y:
			e.rotationY = n;
			return;
		case R.ROT_Z:
			e.rotationZ = n;
			return;
		case R.SCALE_X:
			e.scaleX = n;
			return;
		case R.SCALE_Y:
			e.scaleY = n;
			return;
		case R.SCALE_Z:
			e.scaleZ = n;
			return;
		case R.MAT_OPACITY:
			if (e.material) {
				let t = Math.max(0, Math.min(1, n));
				e.material.opacity = t, t < .999 && e.material.transparent === !1 && (e.material.transparent = !0);
			}
			return;
		case R.MAT_ROUGHNESS:
			if (e.material) {
				let t = Math.max(0, Math.min(1, n));
				"roughnessFactor" in e.material ? e.material.roughnessFactor = t : e.material.roughness = t;
			}
			return;
		case R.MAT_METALLIC:
			if (e.material) {
				let t = Math.max(0, Math.min(1, n));
				"metallicFactor" in e.material ? e.material.metallicFactor = t : e.material.metallic = t;
			}
			return;
		case R.MAT_EMISSIVE_STRENGTH:
			e.material && (e.material.emissiveStrength = Math.max(0, n));
			return;
		case R.LIGHT_INTENSITY: {
			let t = Math.max(0, n);
			"lux" in e ? e.lux = t : "lumen" in e ? e.lumen = t : e.intensity = t;
			return;
		}
		case R.LIGHT_ELEVATION: {
			let t = Math.max(-89, Math.min(89, n));
			if ("elevation" in e) {
				e.elevation = t;
				return;
			}
			let r = t * ye, i = Math.cos(r) * 10;
			if (e.y = Math.sin(r) * 10, typeof e.x == "number" && typeof e.z == "number") {
				let t = Math.atan2(e.z, e.x);
				e.x = Math.cos(t) * i, e.z = Math.sin(t) * i;
			}
			return;
		}
		case R.LIGHT_AZIMUTH: {
			if ("azimuth" in e) {
				e.azimuth = n;
				return;
			}
			let t = n * ye, r = typeof e.y == "number" ? e.y : 5, i = Math.hypot(e.x ?? 5, e.z ?? 5) || 5;
			e.x = Math.cos(t) * i, e.z = Math.sin(t) * i, e.y = r;
			return;
		}
		case R.CAMERA_FOV:
			e.fieldOfView = Math.max(10, Math.min(140, n));
			return;
		case R.UI2D_X:
			e.x = n;
			return;
		case R.UI2D_Y:
			e.y = n;
			return;
		case R.UI2D_ROT:
			"rotationZ" in e ? e.rotationZ = n : e.rotation = n;
			return;
		case R.UI2D_SCALE_X:
			e.scaleX = n;
			return;
		case R.UI2D_SCALE_Y:
			e.scaleY = n;
			return;
		case R.UI2D_OPACITY: {
			let t = Math.max(0, Math.min(1, n));
			e.material && typeof e.material.opacity == "number" ? e.material.opacity = t : e.opacity = t;
			return;
		}
		default: return;
	}
}
var xe = class {
	#e;
	#t = null;
	#n;
	#r = [];
	#i;
	#a = 0;
	#o = 0;
	#s = !1;
	constructor(e, t, n, r) {
		if (this.#e = e.map(he), this.#n = t, this.#i = r ?? [], this.#e.length > 0) {
			let e = n ? this.#e.find((e) => e.id === n) : this.#e[0];
			this.#c(e ?? this.#e[0]);
		}
	}
	get clips() {
		return this.#e;
	}
	get activeClip() {
		return this.#t;
	}
	get currentTime() {
		return this.#o;
	}
	get isPlaying() {
		return this.#s;
	}
	setClip(e) {
		let t = this.#e.find((t) => t.id === e || t.name === e);
		return t ? (this.#c(t), this.#o = 0, this.evaluateAt(0), !0) : !1;
	}
	play() {
		this.#t && this.#r.length !== 0 && (this.#s = !0);
	}
	pause() {
		this.#s = !1;
	}
	stop() {
		this.#s = !1, this.#o = 0, this.evaluateAt(0);
	}
	seek(e) {
		let t = this.#t;
		if (!t) return;
		let n = Math.max(0, Math.min(t.duration, Number.isFinite(e) ? e : 0));
		this.#o = n, this.evaluateAt(n);
	}
	tick(e) {
		let t = e > .1 ? .1 : e < 0 ? 0 : e;
		if (this.#i.length > 0 && t > 0) {
			this.#a += t > .05 ? .05 : t;
			for (let e = 0; e < this.#i.length; e += 1) {
				let t = this.#i[e];
				t.getUniform("uTime") !== void 0 && t.setUniform("uTime", this.#a);
			}
		}
		if (!this.#s || !this.#t) return;
		let n = this.#t.duration, r = this.#o + t;
		n > 0 && (this.#t.loop ? r >= n && (r %= n) : r >= n && (r = n, this.#s = !1)), this.#o = r, this.evaluateAt(r);
	}
	evaluateAt(e) {
		let t = this.#r;
		for (let n = 0; n < t.length; n += 1) {
			let r = t[n], i = ve(r.track, e);
			be(r.target, r.track.property, i);
		}
	}
	rebindNodes() {
		this.#t && this.#c(this.#t);
	}
	dispose() {
		this.#s = !1, this.#r.length = 0, this.#i.length = 0;
	}
	#c(e) {
		this.#t = e, this.#r.length = 0;
		for (let t = 0; t < e.tracks.length; t += 1) {
			let n = e.tracks[t];
			if (!n.enabled || n.keyframes.length === 0) continue;
			let r = this.#n.get(n.nodeId);
			r && this.#r.push({
				track: n,
				target: r
			});
		}
	}
}, Se = Object.freeze({
	"model/gltf-binary": "glb",
	"model/gltf+json": "gltf",
	"image/png": "png",
	"image/jpeg": "jpg",
	"image/webp": "webp",
	"image/ktx2": "ktx2",
	"image/vnd.radiance": "hdr"
});
function Ce(e, t) {
	if (e) {
		let t = e.split("?")[0].split("#")[0], n = t.lastIndexOf("/"), r = n >= 0 ? t.slice(n + 1) : t, i = r.lastIndexOf(".");
		if (i >= 0 && i < r.length - 1) return r.slice(i + 1).toLowerCase();
	}
	if (t) {
		let e = t.split(";")[0].trim().toLowerCase();
		if (Se[e]) return Se[e];
	}
	return "";
}
function we(e) {
	return e.byteLength >= 4 && e[0] === 103 && e[1] === 108 && e[2] === 84 && e[3] === 70 ? "glb" : "";
}
function Te(e) {
	let t = e.indexOf(",");
	if (t < 0) return null;
	let n = e.slice(5, t), r = e.slice(t + 1), i = n.includes(";base64"), a = n.split(";")[0].trim() || "application/octet-stream";
	if (i) {
		let e = atob(r), t = new ArrayBuffer(e.length), n = new Uint8Array(t);
		for (let t = 0; t < e.length; t += 1) n[t] = e.charCodeAt(t);
		return {
			blob: new Blob([t], { type: a }),
			mimeType: a,
			bytes: n,
			buffer: t
		};
	}
	let o = decodeURIComponent(r), s = new TextEncoder().encode(o), c = new ArrayBuffer(s.byteLength), l = new Uint8Array(c);
	return l.set(s), {
		blob: new Blob([c], { type: a }),
		mimeType: a,
		bytes: l,
		buffer: c
	};
}
function Ee(e, t) {
	if (!t) return e;
	let n = e.lastIndexOf("/"), r = n >= 0 ? e.slice(n + 1) : e, i = r.lastIndexOf(".");
	return (i >= 0 ? r.slice(i + 1).toLowerCase() : "") === t ? e : `${e}#.${t}`;
}
function De(e, t) {
	let n = e.lastIndexOf("/"), r = n >= 0 ? e.slice(n + 1) : e, i = r.lastIndexOf("."), a = i >= 0 ? r.slice(i + 1).toLowerCase() : "";
	return a === "glb" || a === "gltf" ? e : `${e}#.${(t ?? "").toLowerCase().endsWith(".gltf") ? "gltf" : "glb"}`;
}
// src/editor/core/PrimitiveTypes.ts
var Oe = Object.freeze({
	BOX: "box",
	SPHERE: "sphere",
	PLANE: "plane",
	GROUND: "ground"
}), z = Object.freeze({
	BOX: "box",
	SPHERE: "sphere",
	PLANE: "plane",
	GROUND: "ground",
	GROUP: "group",
	CAMERA: "camera",
	DIRECTIONAL_LIGHT: "directionalLight",
	POINT_LIGHT: "pointLight",
	SPOT_LIGHT: "spotLight",
	GLTF_MODEL: "gltfModel",
	SPRITE_3D: "sprite3D",
	SPRITE_SHEET_3D: "spriteSheet3D",
	TEXT_FIELD_3D: "textField3D",
	PARTICLE_EMITTER: "particleEmitter",
	GROUP_2D: "group2d",
	SPRITE_2D: "sprite2d",
	SPRITE_SHEET_2D: "spriteSheet2d",
	TEXT_FIELD_2D: "textField2d"
});
Object.freeze({
	GROUP: "group",
	MESH: "mesh",
	JOINT: "joint"
});
// src/editor/core/GltfHierarchyUtils.ts
var ke = "::gltf::";
function Ae(e, t) {
	return `${e}${ke}${t}`;
}
function je(e) {
	let t = [], n = (e, r, i) => {
		let a = e.children;
		if (!Array.isArray(a) || a.length === 0) return;
		let o = /* @__PURE__ */ new Map();
		for (let e = 0; e < a.length; e += 1) {
			let s = a[e], c = typeof s.name == "string" ? s.name.trim() : "", l = c.replace(/\//g, "_") || "Node", u = o.get(l) ?? 0;
			o.set(l, u + 1);
			let d = u === 0 ? l : `${l}#${u}`, f = r ? `${r}/${d}` : d, p = c || d;
			t.push({
				node: s,
				nodePath: f,
				displayName: p,
				parentPath: r,
				depth: i
			}), n(s, f, i + 1);
		}
	};
	return n(e, null, 1), t;
}
// src/editor/shader/ShaderUniformUtils.ts
var Me = /\buniforms\.([A-Za-z_][A-Za-z0-9_]*)\b/g;
function Ne(e) {
	let t = /* @__PURE__ */ new Set(), n = [], r = null;
	for (Me.lastIndex = 0; (r = Me.exec(e)) !== null;) {
		let e = r[1];
		e !== "opacity" && !t.has(e) && (t.add(e), n.push(e));
	}
	return n;
}
function Pe(e, t) {
	let n = {}, r = /* @__PURE__ */ new Set();
	for (let t = 0; t < e.length; t += 1) {
		let i = e[t], a = i.name.trim();
		a && a !== "opacity" && (i.kind === "texture" ? r.add(a) : Array.isArray(i.value) ? n[a] = [...i.value] : typeof i.value == "number" && (n[a] = i.value));
	}
	let i = Ne(t);
	for (let e = 0; e < i.length; e += 1) {
		let t = i[e];
		!(t in n) && !r.has(t) && (n[t] = t.toLowerCase().includes("color") ? [
			1,
			1,
			1,
			1
		] : 0);
	}
	return n;
}
// src/editor/core/PostEffectCatalog.ts
var B = Object.freeze({
	ADJUSTMENTS: "adjustments",
	BLUR: "blur",
	FILTER: "filter"
}), V = Object.freeze({
	BRIGHTNESS_CONTRAST: "brightnessContrast",
	COLOR_BALANCE: "colorBalance",
	COLOR_TEMPERATURE_TINT: "colorTemperatureTint",
	GRAYSCALE: "grayscale",
	HUE_SATURATION: "hueSaturation",
	INVERT: "invert",
	THRESHOLD: "threshold",
	VIBRANCE: "vibrance",
	BLUR: "blur",
	GAUSSIAN_BLUR: "gaussianBlur",
	BLUR_X: "blurX",
	BLUR_Y: "blurY",
	DIRECTIONAL_BLUR: "directionalBlur",
	RADIAL_BLUR: "radialBlur",
	ZOOM_BLUR: "zoomBlur",
	SHARPEN: "sharpen",
	CONVOLUTION: "convolution"
}), H = Object.freeze({
	NORMAL: "normal",
	SHARPEN: "sharpen",
	BLUR: "blur",
	EDGE: "edge",
	EMBOSS: "emboss"
}), Fe = [
	{
		kind: V.BRIGHTNESS_CONTRAST,
		label: "Brightness / Contrast",
		category: B.ADJUSTMENTS,
		params: [{
			key: "brightness",
			label: "Brightness",
			control: "number",
			defaultValue: 0,
			min: -150,
			max: 150,
			step: 1
		}, {
			key: "contrast",
			label: "Contrast",
			control: "number",
			defaultValue: 0,
			min: -50,
			max: 100,
			step: 1
		}]
	},
	{
		kind: V.COLOR_BALANCE,
		label: "Color Balance",
		category: B.ADJUSTMENTS,
		params: [
			{
				key: "shadowCyanRed",
				label: "Shadow C-R",
				control: "number",
				defaultValue: 0,
				min: -100,
				max: 100,
				step: 1
			},
			{
				key: "shadowMagentaGreen",
				label: "Shadow M-G",
				control: "number",
				defaultValue: 0,
				min: -100,
				max: 100,
				step: 1
			},
			{
				key: "shadowYellowBlue",
				label: "Shadow Y-B",
				control: "number",
				defaultValue: 0,
				min: -100,
				max: 100,
				step: 1
			},
			{
				key: "midtoneCyanRed",
				label: "Mid Cyan-Red",
				control: "number",
				defaultValue: 0,
				min: -100,
				max: 100,
				step: 1
			},
			{
				key: "midtoneMagentaGreen",
				label: "Mid Mag-Grn",
				control: "number",
				defaultValue: 0,
				min: -100,
				max: 100,
				step: 1
			},
			{
				key: "midtoneYellowBlue",
				label: "Mid Yel-Blu",
				control: "number",
				defaultValue: 0,
				min: -100,
				max: 100,
				step: 1
			},
			{
				key: "highlightCyanRed",
				label: "High Cyan-Red",
				control: "number",
				defaultValue: 0,
				min: -100,
				max: 100,
				step: 1
			},
			{
				key: "highlightMagentaGreen",
				label: "High Mag-Grn",
				control: "number",
				defaultValue: 0,
				min: -100,
				max: 100,
				step: 1
			},
			{
				key: "highlightYellowBlue",
				label: "High Yel-Blu",
				control: "number",
				defaultValue: 0,
				min: -100,
				max: 100,
				step: 1
			},
			{
				key: "preserveLuminosity",
				label: "Keep Luma",
				control: "boolean",
				defaultValue: !0
			}
		]
	},
	{
		kind: V.COLOR_TEMPERATURE_TINT,
		label: "Color Temp & Tint",
		category: B.ADJUSTMENTS,
		params: [
			{
				key: "amount",
				label: "Amount",
				control: "number",
				defaultValue: 1,
				min: 0,
				max: 1,
				step: .02
			},
			{
				key: "temperature",
				label: "Temperature",
				control: "number",
				defaultValue: 6500,
				min: 1e3,
				max: 2e4,
				step: 50
			},
			{
				key: "tint",
				label: "Tint",
				control: "number",
				defaultValue: 0,
				min: -100,
				max: 100,
				step: 1
			}
		]
	},
	{
		kind: V.GRAYSCALE,
		label: "Grayscale",
		category: B.ADJUSTMENTS,
		params: [{
			key: "amount",
			label: "Amount",
			control: "number",
			defaultValue: 1,
			min: 0,
			max: 1,
			step: .02
		}]
	},
	{
		kind: V.HUE_SATURATION,
		label: "Hue / Saturation",
		category: B.ADJUSTMENTS,
		params: [{
			key: "hue",
			label: "Hue",
			control: "number",
			defaultValue: 0,
			min: -180,
			max: 180,
			step: 1
		}, {
			key: "saturation",
			label: "Saturation",
			control: "number",
			defaultValue: 0,
			min: -100,
			max: 100,
			step: 1
		}]
	},
	{
		kind: V.INVERT,
		label: "Invert",
		category: B.ADJUSTMENTS,
		params: [{
			key: "amount",
			label: "Amount",
			control: "number",
			defaultValue: 1,
			min: 0,
			max: 1,
			step: .02
		}]
	},
	{
		kind: V.THRESHOLD,
		label: "Threshold",
		category: B.ADJUSTMENTS,
		params: [{
			key: "threshold",
			label: "Threshold",
			control: "number",
			defaultValue: 128,
			min: 1,
			max: 255,
			step: 1
		}]
	},
	{
		kind: V.VIBRANCE,
		label: "Vibrance",
		category: B.ADJUSTMENTS,
		params: [{
			key: "vibrance",
			label: "Vibrance",
			control: "number",
			defaultValue: 0,
			min: -100,
			max: 100,
			step: 1
		}, {
			key: "saturation",
			label: "Saturation",
			control: "number",
			defaultValue: 0,
			min: -100,
			max: 100,
			step: 1
		}]
	},
	{
		kind: V.BLUR,
		label: "Blur (Box)",
		category: B.BLUR,
		params: []
	},
	{
		kind: V.GAUSSIAN_BLUR,
		label: "Gaussian Blur",
		category: B.BLUR,
		params: [{
			key: "size",
			label: "Size",
			control: "number",
			defaultValue: 32,
			min: 0,
			max: 512,
			step: 1
		}]
	},
	{
		kind: V.BLUR_X,
		label: "Blur X",
		category: B.BLUR,
		params: [{
			key: "size",
			label: "Size",
			control: "number",
			defaultValue: 32,
			min: 0,
			max: 512,
			step: 1
		}]
	},
	{
		kind: V.BLUR_Y,
		label: "Blur Y",
		category: B.BLUR,
		params: [{
			key: "size",
			label: "Size",
			control: "number",
			defaultValue: 32,
			min: 0,
			max: 512,
			step: 1
		}]
	},
	{
		kind: V.DIRECTIONAL_BLUR,
		label: "Directional Blur",
		category: B.BLUR,
		params: [
			{
				key: "amount",
				label: "Amount",
				control: "number",
				defaultValue: 15,
				min: 0,
				max: 100,
				step: 1
			},
			{
				key: "angle",
				label: "Angle",
				control: "number",
				defaultValue: 0,
				min: 0,
				max: 360,
				step: 1
			},
			{
				key: "sampleCount",
				label: "Samples",
				control: "number",
				defaultValue: 16,
				min: 1,
				max: 100,
				step: 1
			}
		]
	},
	{
		kind: V.RADIAL_BLUR,
		label: "Radial Blur",
		category: B.BLUR,
		params: [
			{
				key: "amount",
				label: "Amount",
				control: "number",
				defaultValue: 50,
				min: 0,
				max: 150,
				step: 1
			},
			{
				key: "centerX",
				label: "Center X",
				control: "number",
				defaultValue: 0,
				min: -512,
				max: 512,
				step: 2
			},
			{
				key: "centerY",
				label: "Center Y",
				control: "number",
				defaultValue: 0,
				min: -512,
				max: 512,
				step: 2
			},
			{
				key: "sampleCount",
				label: "Samples",
				control: "number",
				defaultValue: 16,
				min: 2,
				max: 100,
				step: 1
			}
		]
	},
	{
		kind: V.ZOOM_BLUR,
		label: "Zoom Blur",
		category: B.BLUR,
		params: [
			{
				key: "amount",
				label: "Amount",
				control: "number",
				defaultValue: 10,
				min: 0,
				max: 100,
				step: 1
			},
			{
				key: "centerX",
				label: "Center X",
				control: "number",
				defaultValue: 0,
				min: -512,
				max: 512,
				step: 2
			},
			{
				key: "centerY",
				label: "Center Y",
				control: "number",
				defaultValue: 0,
				min: -512,
				max: 512,
				step: 2
			},
			{
				key: "sampleCount",
				label: "Samples",
				control: "number",
				defaultValue: 16,
				min: 1,
				max: 100,
				step: 1
			}
		]
	},
	{
		kind: V.SHARPEN,
		label: "Sharpen",
		category: B.FILTER,
		params: []
	},
	{
		kind: V.CONVOLUTION,
		label: "Convolution",
		category: B.FILTER,
		params: [{
			key: "preset",
			label: "Kernel",
			control: "select",
			defaultValue: H.EDGE,
			options: [
				{
					value: H.EDGE,
					label: "Edge"
				},
				{
					value: H.SHARPEN,
					label: "Sharpen"
				},
				{
					value: H.BLUR,
					label: "Blur"
				},
				{
					value: H.EMBOSS,
					label: "Emboss"
				},
				{
					value: H.NORMAL,
					label: "Normal (Identity)"
				}
			]
		}]
	}
];
new Map(Fe.map((e) => [e.kind, e]));
// src/editor/core/RenderDiagnosticsTypes.ts
var Ie = Object.freeze({
	NONE: "none",
	MSAA: "msaa",
	FXAA: "fxaa",
	TAA: "taa"
}), Le = Object.freeze({
	AVERAGE: 0,
	CENTER_WEIGHTED: 1,
	SPOT: 2
}), Re = Object.freeze({
	EXPONENTIAL: 0,
	EXPONENTIAL_SQUARED: 1
});
Object.freeze({
	LIT: "lit",
	UNLIT: "unlit",
	WIREFRAME: "wireframe",
	BOUNDS: "bounds",
	GBUFFER_NORMAL: "gbuffer-normal",
	GBUFFER_DEPTH: "gbuffer-depth",
	GBUFFER_MOTION: "gbuffer-motion"
}), Object.freeze({
	SINGLE: "single",
	QUAD: "quad"
}), Object.freeze({
	AXIS: "axis",
	CUBE: "cube"
});
function ze() {
	return {
		aaMode: Ie.MSAA,
		useAutoExposure: !0,
		autoExposureCompensation: 0,
		autoExposureMeteringMode: Le.CENTER_WEIGHTED,
		autoExposureMinEV100: -2,
		autoExposureMaxEV100: 16,
		autoExposureSpeedUp: 3,
		autoExposureSpeedDown: 1,
		autoExposureDebugOverlay: !1,
		useBloom: !1,
		bloomIntensity: .675,
		bloomThreshold: 1,
		bloomSoftKnee: .5,
		bloomRadius: .65,
		bloomMaxBrightness: 32,
		bloomTintHex: "#ffffff",
		useSSAO: !1,
		ssaoIntensity: 1,
		ssaoRadius: .5,
		ssaoContrast: 1,
		ssaoBias: .01,
		ssaoBiasDistanceScale: .01,
		ssaoFadeDistanceStart: 30,
		ssaoFadeDistanceRange: 50,
		ssaoUseBlur: !0,
		ssaoUseMultiBounce: !0,
		useSSR: !1,
		ssrIntensity: 1,
		ssrMaxDistance: 15,
		ssrMaxSteps: 64,
		ssrStepSize: .02,
		ssrFadeDistance: 12,
		ssrEdgeFade: .15,
		useDOF: !1,
		dofUseAutoFocus: !1,
		dofFocusDistance: 10,
		dofAperture: 2,
		dofFocalLength: 65,
		dofBladeCount: 6,
		dofBokehBrightness: 1.5,
		useFog: !1,
		fogType: Re.EXPONENTIAL,
		fogDensity: .03,
		fogNear: 5,
		fogFar: 40,
		fogMaxOpacity: 1,
		fogColorHex: "#c8d2ff",
		useHeightFog: !1,
		heightFogType: Re.EXPONENTIAL,
		heightFogDensity: .02,
		heightFogBaseHeight: 0,
		heightFogHeight: 20,
		heightFogNear: 0,
		heightFogFar: 50,
		heightFogMaxOpacity: 1,
		heightFogColorHex: "#c8d2ff",
		useLensFlare: !1,
		lensFlareIntensity: 1.1,
		lensFlareThreshold: 1.8,
		lensFlareGhostCount: 5,
		lensFlareGhostSpacing: .35,
		lensFlareGhostIntensity: .6,
		lensFlareHaloRadius: .55,
		lensFlareHaloThickness: .12,
		lensFlareHaloIntensity: .45,
		lensFlareChromaticAberration: .015,
		lensFlareBladeCount: 6,
		lensFlareStarburstIntensity: .6,
		lensFlareAnamorphicIntensity: .35,
		lensFlareLensDirtIntensity: .2,
		lensFlareBlurSize: 12,
		useLensDistortion: !1,
		lensDistortionStrength: 0,
		useVignetting: !1,
		vignettingIntensity: .4,
		useChromaticAberration: !1,
		chromaticIntensity: .3,
		chromaticStartOffset: 0,
		useFilmGrain: !1,
		filmGrainIntensity: .06,
		filmGrainResponse: 1,
		filmGrainScale: 1.6,
		filmGrainColored: .15,
		filmGrainSaturation: .3,
		generalEffects: []
	};
}
(() => {
	let e = ze();
	return Object.freeze(e.generalEffects), Object.freeze(e);
})();
// src/editor/viewport/redgpuInternalTypes.ts
function Be(e) {
	return e;
}
function Ve(e, t) {
	e.emissiveStrength = t;
}
function He(e) {
	return e;
}
function Ue(e) {
	return e;
}
function We(e) {
	return e;
}
// src/editor/viewport/ViewportSamplerBridge.ts
var Ge = new Set(Object.values(M)), Ke = new Set(Object.values(N)), qe = [
	[ie.BASE_COLOR, "baseColorTextureSampler"],
	[ie.NORMAL, "normalTextureSampler"],
	[ie.EMISSIVE, "emissiveTextureSampler"],
	[ie.SPECULAR, "KHR_specularTextureSampler"],
	[ie.SPECULAR_COLOR, "KHR_specularColorTextureSampler"]
];
function Je(e) {
	return {
		addressModeU: typeof e?.addressModeU == "string" && Ge.has(e.addressModeU) ? e.addressModeU : P.addressModeU,
		addressModeV: typeof e?.addressModeV == "string" && Ge.has(e.addressModeV) ? e.addressModeV : P.addressModeV,
		filter: typeof e?.magFilter == "string" && Ke.has(e.magFilter) ? e.magFilter : P.filter,
		mipmapFilter: typeof e?.mipmapFilter == "string" && Ke.has(e.mipmapFilter) ? e.mipmapFilter : P.mipmapFilter,
		maxAnisotropy: typeof e?.maxAnisotropy == "number" && Number.isFinite(e.maxAnisotropy) ? Math.max(1, Math.min(16, Math.round(e.maxAnisotropy))) : P.maxAnisotropy
	};
}
function Ye(e, t) {
	return e.addressModeU === t.addressModeU && e.addressModeV === t.addressModeV && e.filter === t.filter && e.mipmapFilter === t.mipmapFilter && e.maxAnisotropy === t.maxAnisotropy;
}
function Xe(e, t) {
	let n = Ge.has(t.addressModeU) ? t.addressModeU : M.CLAMP_TO_EDGE, r = Ge.has(t.addressModeV) ? t.addressModeV : M.CLAMP_TO_EDGE, i = Ke.has(t.filter) ? t.filter : N.LINEAR, a = Ke.has(t.mipmapFilter) ? t.mipmapFilter : N.LINEAR, o = i === N.LINEAR && a === N.LINEAR ? Math.max(1, Math.min(16, Math.round(t.maxAnisotropy))) : 1;
	o === 1 && e.maxAnisotropy !== 1 && (e.maxAnisotropy = 1), e.addressModeU !== n && (e.addressModeU = n), e.addressModeV !== r && (e.addressModeV = r), e.magFilter !== i && (e.magFilter = i), e.minFilter !== i && (e.minFilter = i), e.mipmapFilter !== a && (e.mipmapFilter = a), o > 1 && e.maxAnisotropy !== o && (e.maxAnisotropy = o);
}
function Ze(e) {
	let t = We(e), n;
	for (let e = 0; e < qe.length; e += 1) {
		let [r, i] = qe[e], a = t[i];
		if (!a) continue;
		let o = Je(a);
		Ye(o, P) || (n ||= {}, n[r] = o);
	}
	return n;
}
function Qe(t, n, r) {
	if (r && n.samplerOverrides === r.samplerOverrides) return;
	let i = We(t), a = i.redGPUContext;
	for (let t = 0; t < qe.length; t += 1) {
		let [r, o] = qe[t], s = n.samplerOverrides?.[r];
		if (s) {
			let t = i[o];
			if (!t) {
				if (!a) continue;
				t = We(new e.Resource.Sampler(a)), i[o] = t;
			}
			Xe(t, s);
		} else i[o] && Xe(i[o], P);
	}
}
// src/editor/viewport/ViewportMaterialExtractor.ts
function $e(e) {
	return {
		baseColorTexture: e.baseColorTexture ?? null,
		normalTexture: e.normalTexture ?? null,
		metallicRoughnessTexture: e.metallicRoughnessTexture ?? null,
		occlusionTexture: e.occlusionTexture ?? null,
		emissiveTexture: e.emissiveTexture ?? null,
		clearcoatTexture: e.KHR_clearcoatTexture ?? null,
		clearcoatRoughnessTexture: e.KHR_clearcoatRoughnessTexture ?? null,
		clearcoatNormalTexture: e.KHR_clearcoatNormalTexture ?? null,
		transmissionTexture: e.KHR_transmissionTexture ?? null,
		thicknessTexture: e.KHR_thicknessTexture ?? null,
		diffuseTransmissionTexture: e.KHR_diffuseTransmissionTexture ?? null,
		diffuseTransmissionColorTexture: e.KHR_diffuseTransmissionColorTexture ?? null,
		sheenColorTexture: e.KHR_sheenColorTexture ?? null,
		sheenRoughnessTexture: e.KHR_sheenRoughnessTexture ?? null,
		iridescenceTexture: e.KHR_iridescenceTexture ?? null,
		iridescenceThicknessTexture: e.KHR_iridescenceThicknessTexture ?? null,
		specularTexture: e.KHR_specularTexture ?? null,
		specularColorTexture: e.KHR_specularColorTexture ?? null,
		anisotropyTexture: e.KHR_anisotropyTexture ?? null
	};
}
var et = new Set(re);
function tt(e, t) {
	let n = typeof e.tint?.hex == "string" ? I(e.tint.hex, t.tintHex) : typeof e.tint?.r == "number" && typeof e.tint?.g == "number" && typeof e.tint?.b == "number" ? ce([
		e.tint.r / 255,
		e.tint.g / 255,
		e.tint.b / 255
	]) : t.tintHex, r = typeof e.tint?.a == "number" && Number.isFinite(e.tint.a) ? Math.max(0, Math.min(1, e.tint.a)) : t.tintAlpha, i = typeof e.tintBlendMode == "string" && et.has(e.tintBlendMode) ? e.tintBlendMode : t.tintBlendMode;
	return {
		useTint: typeof e.useTint == "boolean" ? e.useTint : t.useTint,
		tintHex: n,
		tintAlpha: r,
		tintBlendMode: i
	};
}
function nt(e, t) {
	return {
		useClearcoat: !!e.useKHR_materials_clearcoat,
		clearcoatFactor: typeof e.KHR_clearcoatFactor == "number" ? e.KHR_clearcoatFactor : t.clearcoatFactor,
		clearcoatRoughnessFactor: typeof e.KHR_clearcoatRoughnessFactor == "number" ? e.KHR_clearcoatRoughnessFactor : t.clearcoatRoughnessFactor,
		clearcoatNormalScale: typeof e.KHR_clearcoatNormalScale == "number" ? e.KHR_clearcoatNormalScale : t.clearcoatNormalScale,
		useTransmission: !!e.useKHR_materials_transmission,
		transmissionFactor: typeof e.KHR_transmissionFactor == "number" ? e.KHR_transmissionFactor : t.transmissionFactor,
		useVolume: !!e.useKHR_materials_volume,
		thicknessFactor: typeof e.KHR_thicknessFactor == "number" ? e.KHR_thicknessFactor : t.thicknessFactor,
		attenuationDistance: typeof e.KHR_attenuationDistance == "number" && Number.isFinite(e.KHR_attenuationDistance) ? Math.min(1e3, Math.max(.01, e.KHR_attenuationDistance)) : t.attenuationDistance,
		attenuationColorHex: Array.isArray(e.KHR_attenuationColor) && e.KHR_attenuationColor.length >= 3 ? L(e.KHR_attenuationColor) : t.attenuationColorHex,
		dispersion: typeof e.KHR_dispersion == "number" && Number.isFinite(e.KHR_dispersion) ? Math.max(0, e.KHR_dispersion) : t.dispersion,
		useDiffuseTransmission: !!e.useKHR_materials_diffuse_transmission,
		diffuseTransmissionFactor: typeof e.KHR_diffuseTransmissionFactor == "number" ? e.KHR_diffuseTransmissionFactor : t.diffuseTransmissionFactor,
		diffuseTransmissionColorHex: Array.isArray(e.KHR_diffuseTransmissionColorFactor) && e.KHR_diffuseTransmissionColorFactor.length >= 3 ? L(e.KHR_diffuseTransmissionColorFactor) : t.diffuseTransmissionColorHex,
		useSheen: !!e.useKHR_materials_sheen,
		sheenColorHex: Array.isArray(e.KHR_sheenColorFactor) && e.KHR_sheenColorFactor.length >= 3 ? L(e.KHR_sheenColorFactor) : t.sheenColorHex,
		sheenRoughnessFactor: typeof e.KHR_sheenRoughnessFactor == "number" ? e.KHR_sheenRoughnessFactor : t.sheenRoughnessFactor,
		useIridescence: !!e.useKHR_materials_iridescence,
		iridescenceFactor: typeof e.KHR_iridescenceFactor == "number" ? e.KHR_iridescenceFactor : t.iridescenceFactor,
		iridescenceIor: typeof e.KHR_iridescenceIor == "number" ? e.KHR_iridescenceIor : t.iridescenceIor,
		iridescenceThicknessMin: typeof e.KHR_iridescenceThicknessMinimum == "number" ? e.KHR_iridescenceThicknessMinimum : t.iridescenceThicknessMin,
		iridescenceThicknessMax: typeof e.KHR_iridescenceThicknessMaximum == "number" ? e.KHR_iridescenceThicknessMaximum : t.iridescenceThicknessMax,
		useSpecular: !!e.useKHR_materials_specular,
		specularFactor: typeof e.KHR_specularFactor == "number" ? e.KHR_specularFactor : t.specularFactor,
		specularColorHex: Array.isArray(e.KHR_specularColorFactor) && e.KHR_specularColorFactor.length >= 3 ? L(e.KHR_specularColorFactor) : t.specularColorHex,
		useAnisotropy: !!e.useKHR_materials_anisotropy,
		anisotropyStrength: typeof e.KHR_anisotropyStrength == "number" ? e.KHR_anisotropyStrength : t.anisotropyStrength,
		anisotropyRotation: typeof e.KHR_anisotropyRotation == "number" ? e.KHR_anisotropyRotation : t.anisotropyRotation
	};
}
function rt(e) {
	let t = ue("#ffffff"), n = We(e), r = Array.isArray(n.baseColorFactor) && n.baseColorFactor.length >= 3 ? L(n.baseColorFactor) : t.baseColorHex, i = typeof n.opacity == "number" && Number.isFinite(n.opacity) ? Math.max(0, Math.min(1, n.opacity)) : Array.isArray(n.baseColorFactor) && typeof n.baseColorFactor[3] == "number" ? Math.max(0, Math.min(1, n.baseColorFactor[3])) : t.opacity, a = Ze(e), o = typeof e.name == "string" ? e.name.trim() : "";
	return {
		...t,
		...o ? { materialName: o } : {},
		baseColorHex: r,
		opacity: i,
		metallicFactor: typeof n.metallicFactor == "number" ? n.metallicFactor : t.metallicFactor,
		roughnessFactor: typeof n.roughnessFactor == "number" ? n.roughnessFactor : t.roughnessFactor,
		emissiveHex: Array.isArray(n.emissiveFactor) && n.emissiveFactor.length >= 3 ? L(n.emissiveFactor) : t.emissiveHex,
		emissiveStrength: typeof n.emissiveStrength == "number" ? n.emissiveStrength : t.emissiveStrength,
		normalScale: typeof n.normalScale == "number" ? n.normalScale : t.normalScale,
		occlusionStrength: typeof n.occlusionStrength == "number" ? n.occlusionStrength : t.occlusionStrength,
		doubleSided: typeof n.doubleSided == "boolean" ? n.doubleSided : t.doubleSided,
		unlit: typeof n.useKHR_materials_unlit == "boolean" ? n.useKHR_materials_unlit : t.unlit,
		ior: typeof n.KHR_materials_ior == "number" ? n.KHR_materials_ior : t.ior,
		textureOffsetU: Array.isArray(n.textureOffset) && typeof n.textureOffset[0] == "number" ? n.textureOffset[0] : t.textureOffsetU,
		textureOffsetV: Array.isArray(n.textureOffset) && typeof n.textureOffset[1] == "number" ? n.textureOffset[1] : t.textureOffsetV,
		textureScaleU: Array.isArray(n.textureScale) && typeof n.textureScale[0] == "number" ? n.textureScale[0] : t.textureScaleU,
		textureScaleV: Array.isArray(n.textureScale) && typeof n.textureScale[1] == "number" ? n.textureScale[1] : t.textureScaleV,
		...a ? { samplerOverrides: a } : {},
		alphaBlend: typeof n.alphaBlend == "number" && Number.isFinite(n.alphaBlend) ? Math.max(0, Math.min(2, Math.round(n.alphaBlend))) : t.alphaBlend,
		useCutOff: typeof n.useCutOff == "boolean" ? n.useCutOff : t.useCutOff,
		cutOff: typeof n.cutOff == "number" && Number.isFinite(n.cutOff) ? Math.max(0, Math.min(1, n.cutOff)) : t.cutOff,
		use2PathRender: typeof n.use2PathRender == "boolean" ? n.use2PathRender : t.use2PathRender,
		useVertexColor: typeof n.useVertexColor == "boolean" ? n.useVertexColor : t.useVertexColor,
		...tt(n, t),
		...nt(n, t)
	};
}
// src/editor/viewport/ViewportMaterialBridge.ts
var it = null, at = "/textures/default_bitmap_uv.png", ot = /* @__PURE__ */ new WeakMap();
function st(e, t, n) {
	e && (n && t.useTint === n.useTint || (e.useTint = t.useTint), e.tint && (!n || t.tintHex !== n.tintHex || t.tintAlpha !== n.tintAlpha) && (e.tint.setColorByHEX(t.tintHex), e.tint.a = Math.max(0, Math.min(1, t.tintAlpha))), n && t.tintBlendMode === n.tintBlendMode || (e.tintBlendMode = t.tintBlendMode));
}
function ct(t) {
	let n = ot.get(t);
	return n || (n = new e.Resource.BitmapTexture(t, at), ot.set(t, n)), n;
}
function lt(t, n = "#ffffff") {
	it ||= new e.Color.ColorRGB(), it.setColorByHEX(I(t, n));
	let r = it.rgbNormalLinear;
	return [
		r[0],
		r[1],
		r[2]
	];
}
function ut(e, t, n, r, i, a) {
	let o = t.use2PathRender || t.useTransmission || i, s = n ? n.use2PathRender || n.useTransmission || a : !o;
	if (!n || t.baseColorHex !== n.baseColorHex) {
		let n = lt(t.baseColorHex);
		e.baseColorFactor = [
			n[0],
			n[1],
			n[2],
			1
		];
	}
	n && t.opacity === n.opacity || (e.opacity = t.opacity);
	let c = r || t.opacity < .999 || t.alphaBlend === 2 || i, l = n ? r || n.opacity < .999 || n.alphaBlend === 2 || a : !c;
	n && c === l || (e.transparent = c), n && t.metallicFactor === n.metallicFactor || (e.metallicFactor = t.metallicFactor), n && t.roughnessFactor === n.roughnessFactor || (e.roughnessFactor = t.roughnessFactor), n && t.emissiveHex === n.emissiveHex || (e.emissiveFactor = lt(t.emissiveHex, "#000000")), n && t.emissiveStrength === n.emissiveStrength || Ve(e, t.emissiveStrength), n && t.normalScale === n.normalScale || (e.normalScale = t.normalScale), n && t.occlusionStrength === n.occlusionStrength || (e.occlusionStrength = t.occlusionStrength), n && t.doubleSided === n.doubleSided || (e.doubleSided = t.doubleSided), n && t.unlit === n.unlit || (e.useKHR_materials_unlit = t.unlit), n && t.ior === n.ior || (e.KHR_materials_ior = t.ior), n && t.textureOffsetU === n.textureOffsetU && t.textureOffsetV === n.textureOffsetV || (e.textureOffset = [t.textureOffsetU, t.textureOffsetV]), n && t.textureScaleU === n.textureScaleU && t.textureScaleV === n.textureScaleV || (e.textureScale = [t.textureScaleU, t.textureScaleV]), n && t.alphaBlend === n.alphaBlend || (e.alphaBlend = t.alphaBlend), n && t.useCutOff === n.useCutOff || (e.useCutOff = t.useCutOff), n && t.cutOff === n.cutOff || (e.cutOff = t.cutOff), n && o === s || (e.use2PathRender = o, e.dirtyPipeline = !0), n && t.useVertexColor === n.useVertexColor || (e.useVertexColor = t.useVertexColor), n && t.useTint === n.useTint || (e.useTint = t.useTint), e.tint && (!n || t.tintHex !== n.tintHex || t.tintAlpha !== n.tintAlpha) && (e.tint.setColorByHEX(I(t.tintHex, "#ff0000")), e.tint.a = t.tintAlpha), n && t.tintBlendMode === n.tintBlendMode || (e.tintBlendMode = t.tintBlendMode);
}
function dt(e, t, n, r, i) {
	n && t.useClearcoat === n.useClearcoat || (e.useKHR_materials_clearcoat = t.useClearcoat), n && t.useClearcoat === n.useClearcoat && t.clearcoatFactor === n.clearcoatFactor || (e.KHR_clearcoatFactor = t.useClearcoat ? t.clearcoatFactor : 0), n && t.clearcoatRoughnessFactor === n.clearcoatRoughnessFactor || (e.KHR_clearcoatRoughnessFactor = t.clearcoatRoughnessFactor), n && t.clearcoatNormalScale === n.clearcoatNormalScale || (e.KHR_clearcoatNormalScale = t.clearcoatNormalScale), n && t.useTransmission === n.useTransmission || (e.useKHR_materials_transmission = t.useTransmission), n && t.useTransmission === n.useTransmission && t.transmissionFactor === n.transmissionFactor || (e.KHR_transmissionFactor = t.useTransmission ? t.transmissionFactor : 0), n && r === i || (e.useKHR_materials_volume = r), n && r === i && t.thicknessFactor === n.thicknessFactor || (e.KHR_thicknessFactor = r ? t.thicknessFactor : 0), n && t.attenuationDistance === n.attenuationDistance || (e.KHR_attenuationDistance = t.attenuationDistance), n && t.attenuationColorHex === n.attenuationColorHex || (e.KHR_attenuationColor = lt(t.attenuationColorHex)), n && r === i && t.dispersion === n.dispersion || (e.KHR_dispersion = r ? t.dispersion : 0), n && t.useDiffuseTransmission === n.useDiffuseTransmission || (e.useKHR_materials_diffuse_transmission = t.useDiffuseTransmission), n && t.useDiffuseTransmission === n.useDiffuseTransmission && t.diffuseTransmissionFactor === n.diffuseTransmissionFactor || (e.KHR_diffuseTransmissionFactor = t.useDiffuseTransmission ? t.diffuseTransmissionFactor : 0), n && t.diffuseTransmissionColorHex === n.diffuseTransmissionColorHex || (e.KHR_diffuseTransmissionColorFactor = lt(t.diffuseTransmissionColorHex)), n && t.useSheen === n.useSheen || (e.useKHR_materials_sheen = t.useSheen), n && t.sheenColorHex === n.sheenColorHex || (e.KHR_sheenColorFactor = lt(t.sheenColorHex, "#000000")), n && t.sheenRoughnessFactor === n.sheenRoughnessFactor || (e.KHR_sheenRoughnessFactor = t.sheenRoughnessFactor), n && t.useIridescence === n.useIridescence || (e.useKHR_materials_iridescence = t.useIridescence), n && t.useIridescence === n.useIridescence && t.iridescenceFactor === n.iridescenceFactor || (e.KHR_iridescenceFactor = t.useIridescence ? t.iridescenceFactor : 0), n && t.iridescenceIor === n.iridescenceIor || (e.KHR_iridescenceIor = t.iridescenceIor), n && t.iridescenceThicknessMin === n.iridescenceThicknessMin || (e.KHR_iridescenceThicknessMinimum = t.iridescenceThicknessMin), n && t.iridescenceThicknessMin === n.iridescenceThicknessMin && t.iridescenceThicknessMax === n.iridescenceThicknessMax || (e.KHR_iridescenceThicknessMaximum = Math.max(t.iridescenceThicknessMin, t.iridescenceThicknessMax)), n && t.useSpecular === n.useSpecular || (e.useKHR_materials_specular = t.useSpecular), n && t.specularFactor === n.specularFactor || (e.KHR_specularFactor = t.specularFactor), n && t.specularColorHex === n.specularColorHex || (e.KHR_specularColorFactor = lt(t.specularColorHex)), n && t.useAnisotropy === n.useAnisotropy || (e.useKHR_materials_anisotropy = t.useAnisotropy), n && t.useAnisotropy === n.useAnisotropy && t.anisotropyStrength === n.anisotropyStrength || (e.KHR_anisotropyStrength = t.useAnisotropy ? t.anisotropyStrength : 0), n && t.anisotropyRotation === n.anisotropyRotation || (e.KHR_anisotropyRotation = t.anisotropyRotation);
}
function ft(e, t, n, r, i) {
	let a = (e, t) => Ue(ne(e) ? null : r(e) ?? t ?? null);
	if (n && t.baseColorTextureId === n.baseColorTextureId || (e.baseColorTexture = a(t.baseColorTextureId, i?.baseColorTexture)), !n || t.normalTextureId !== n.normalTextureId) {
		let n = a(t.normalTextureId, i?.normalTexture);
		e.normalTexture = n, e.useNormalTexture = !!n;
	}
	let o = !n || t.metallicRoughnessTextureId !== n.metallicRoughnessTextureId, s = !n || t.occlusionTextureId !== n.occlusionTextureId;
	(o || s) && (o && (e.metallicRoughnessTexture = a(t.metallicRoughnessTextureId, i?.metallicRoughnessTexture)), s && (e.occlusionTexture = a(t.occlusionTextureId, i?.occlusionTexture)), (e.metallicRoughnessTexture || e.occlusionTexture) && e.setupPackORMTexture().catch(() => {})), n && t.emissiveTextureId === n.emissiveTextureId || (e.emissiveTexture = a(t.emissiveTextureId, i?.emissiveTexture));
	let c = !n || t.clearcoatTextureId !== n.clearcoatTextureId, l = !n || t.clearcoatRoughnessTextureId !== n.clearcoatRoughnessTextureId, u = !n || t.transmissionTextureId !== n.transmissionTextureId, d = !n || t.thicknessTextureId !== n.thicknessTextureId;
	(c || l || u || d) && (c && (e.KHR_clearcoatTexture = a(t.clearcoatTextureId, i?.clearcoatTexture)), l && (e.KHR_clearcoatRoughnessTexture = a(t.clearcoatRoughnessTextureId, i?.clearcoatRoughnessTexture)), u && (e.KHR_transmissionTexture = a(t.transmissionTextureId, i?.transmissionTexture)), d && (e.KHR_thicknessTexture = a(t.thicknessTextureId, i?.thicknessTexture)), (e.KHR_clearcoatTexture || e.KHR_clearcoatRoughnessTexture || e.KHR_transmissionTexture || e.KHR_thicknessTexture) && e.setupPackedKHR_clearcoatTexture_transmission().catch(() => {})), n && t.clearcoatNormalTextureId === n.clearcoatNormalTextureId || (e.KHR_clearcoatNormalTexture = a(t.clearcoatNormalTextureId, i?.clearcoatNormalTexture));
	let f = !n || t.diffuseTransmissionTextureId !== n.diffuseTransmissionTextureId, p = !n || t.diffuseTransmissionColorTextureId !== n.diffuseTransmissionColorTextureId;
	(f || p) && (f && (e.KHR_diffuseTransmissionTexture = a(t.diffuseTransmissionTextureId, i?.diffuseTransmissionTexture)), p && (e.KHR_diffuseTransmissionColorTexture = a(t.diffuseTransmissionColorTextureId, i?.diffuseTransmissionColorTexture)), (e.KHR_diffuseTransmissionTexture || e.KHR_diffuseTransmissionColorTexture) && e.setupPackedKHR_diffuse_transmission().catch(() => {}));
	let m = !n || t.sheenColorTextureId !== n.sheenColorTextureId, h = !n || t.sheenRoughnessTextureId !== n.sheenRoughnessTextureId;
	(m || h) && (m && (e.KHR_sheenColorTexture = a(t.sheenColorTextureId, i?.sheenColorTexture)), h && (e.KHR_sheenRoughnessTexture = a(t.sheenRoughnessTextureId, i?.sheenRoughnessTexture)), (e.KHR_sheenColorTexture || e.KHR_sheenRoughnessTexture) && e.setupPackedKHR_sheen().catch(() => {}));
	let g = !n || t.iridescenceTextureId !== n.iridescenceTextureId, _ = !n || t.iridescenceThicknessTextureId !== n.iridescenceThicknessTextureId;
	(g || _) && (g && (e.KHR_iridescenceTexture = a(t.iridescenceTextureId, i?.iridescenceTexture)), _ && (e.KHR_iridescenceThicknessTexture = a(t.iridescenceThicknessTextureId, i?.iridescenceThicknessTexture)), (e.KHR_iridescenceTexture || e.KHR_iridescenceThicknessTexture) && e.setupPackedKHR_iridescence().catch(() => {})), n && t.specularTextureId === n.specularTextureId || (e.KHR_specularTexture = a(t.specularTextureId, i?.specularTexture)), n && t.specularColorTextureId === n.specularColorTextureId || (e.KHR_specularColorTexture = a(t.specularColorTextureId, i?.specularColorTexture)), n && t.anisotropyTextureId === n.anisotropyTextureId || (e.KHR_anisotropyTexture = a(t.anisotropyTextureId, i?.anisotropyTexture));
}
function pt(t, n, r) {
	let i = n ?? E(w.PLASMA_WAVE, !0), a = (n) => {
		let i = Pe(n.uniforms, n.fragmentBody), a = {}, o = !1;
		for (let e = 0; e < n.uniforms.length; e += 1) {
			let i = n.uniforms[e];
			if (i.kind !== "texture") continue;
			let s = i.name.trim();
			if (!s) continue;
			let c = typeof i.value == "string" ? i.value : null;
			a[s] = r ? r(c) ?? ct(t) : ct(t), o = !0;
		}
		return new e.Material.ShaderMaterial(t, {
			label: n.label || "CustomShader",
			fragmentBody: n.fragmentBody,
			...n.helpers.trim() ? { helpers: n.helpers.trim() } : {},
			uniforms: i,
			...o ? { textures: a } : {},
			transparent: n.transparent
		});
	};
	try {
		return a(i);
	} catch {
		return a(E(w.PLASMA_WAVE, !0));
	}
}
function mt(t, n, r = "#5b8def", i, a) {
	switch (n) {
		case F.PHONG: return new e.Material.PhongMaterial(t, I(r, "#60a5fa"));
		case F.COLOR: return new e.Material.ColorMaterial(t, I(r, "#f59e0b"));
		case F.BITMAP: return new e.Material.BitmapMaterial(t);
		case F.SHADER: return pt(t, i, a);
		default: return new e.Material.PBRMaterial(t);
	}
}
function ht(e, t, n, r) {
	r && t.opacity === r.opacity || (e.opacity = t.opacity);
	let i = n || t.opacity < .999 || t.alphaBlend === 2;
	r && e.transparent === i || (e.transparent = i), r && t.useTint === r.useTint || (e.useTint = t.useTint), t.useTint && e.tint && (!r || !r.useTint || t.tintHex !== r.tintHex || t.tintAlpha !== r.tintAlpha) && (e.tint.setColorByHEX(I(t.tintHex, "#ff0000")), e.tint.a = Math.max(0, Math.min(1, t.tintAlpha))), r && t.tintBlendMode === r.tintBlendMode || (e.tintBlendMode = t.tintBlendMode);
}
function gt(e, t) {
	e && t && (e.addressModeU = t.addressModeU, e.addressModeV = t.addressModeV, e.minFilter = t.filter, e.magFilter = t.filter, e.mipmapFilter = t.mipmapFilter, e.maxAnisotropy = t.maxAnisotropy);
}
function _t(t, n, r, i, a = !1, o) {
	let s = n.materialName?.trim();
	if (s && (t.name = s), t instanceof e.Material.ShaderMaterial) {
		let e = n.customShader;
		if (e) {
			for (let n = 0; n < e.uniforms.length; n += 1) {
				let i = e.uniforms[n], a = i.name.trim();
				if (a && a !== "opacity") {
					if (i.kind === "texture") {
						let e = r(typeof i.value == "string" ? i.value : null) ?? ct(t.redGPUContext);
						t.setTexture(a, e);
					} else (typeof i.value == "number" || Array.isArray(i.value)) && t.setUniform(a, i.value);
				}
			}
			let n = a || !!e.transparent;
			t.transparent !== n && (t.transparent = n);
		}
		return;
	}
	if (t instanceof e.Material.PBRMaterial) {
		vt(t, n, r, i, a, o);
		return;
	}
	let c = o ?? null, l = (e, t) => ne(e) ? null : e ? r(e) : t ?? null;
	ht(t, n, a, c), t instanceof e.Material.ColorMaterial ? c && n.baseColorHex === c.baseColorHex || t.color.setColorByHEX(I(n.baseColorHex, "#f59e0b")) : t instanceof e.Material.BitmapMaterial ? (c && n.baseColorTextureId === c.baseColorTextureId || (t.diffuseTexture = l(n.baseColorTextureId, i?.baseColorTexture) ?? ct(t.redGPUContext)), c && n.textureOffsetU === c.textureOffsetU && n.textureOffsetV === c.textureOffsetV || (t.textureOffset = [n.textureOffsetU, n.textureOffsetV]), c && n.textureScaleU === c.textureScaleU && n.textureScaleV === c.textureScaleV || (t.textureScale = [n.textureScaleU, n.textureScaleV]), c && n.samplerOverrides?.baseColor === c.samplerOverrides?.baseColor || gt(t.diffuseTextureSampler, n.samplerOverrides?.baseColor)) : t instanceof e.Material.PhongMaterial && (c && n.baseColorHex === c.baseColorHex || t.color.setColorByHEX(I(n.baseColorHex, "#60a5fa")), c && n.shininess === c.shininess || (t.shininess = Math.max(1, Math.min(256, n.shininess))), c && n.specularColorHex === c.specularColorHex || t.specularColor.setColorByHEX(I(n.specularColorHex, "#ffffff")), c && n.specularFactor === c.specularFactor || (t.specularStrength = Math.max(0, n.specularFactor)), c && n.emissiveHex === c.emissiveHex || t.emissiveColor.setColorByHEX(I(n.emissiveHex, "#000000")), c && n.emissiveStrength === c.emissiveStrength || (t.emissiveStrength = Math.max(0, n.emissiveStrength)), c && n.normalScale === c.normalScale || (t.normalScale = n.normalScale), c && n.baseColorTextureId === c.baseColorTextureId || (t.diffuseTexture = l(n.baseColorTextureId, i?.baseColorTexture)), c && n.normalTextureId === c.normalTextureId || (t.normalTexture = l(n.normalTextureId, i?.normalTexture)), c && n.specularTextureId === c.specularTextureId || (t.specularTexture = l(n.specularTextureId, i?.specularTexture)), c && n.emissiveTextureId === c.emissiveTextureId || (t.emissiveTexture = l(n.emissiveTextureId, i?.emissiveTexture)), c && n.occlusionTextureId === c.occlusionTextureId || (t.aoTexture = l(n.occlusionTextureId, i?.occlusionTexture)), c && n.textureOffsetU === c.textureOffsetU && n.textureOffsetV === c.textureOffsetV || (t.textureOffset = [n.textureOffsetU, n.textureOffsetV]), c && n.textureScaleU === c.textureScaleU && n.textureScaleV === c.textureScaleV || (t.textureScale = [n.textureScaleU, n.textureScaleV]), c && n.samplerOverrides?.baseColor === c.samplerOverrides?.baseColor || gt(t.diffuseTextureSampler, n.samplerOverrides?.baseColor), c && n.samplerOverrides?.normal === c.samplerOverrides?.normal || gt(t.normalTextureSampler, n.samplerOverrides?.normal), c && n.samplerOverrides?.specular === c.samplerOverrides?.specular || gt(t.specularTextureSampler, n.samplerOverrides?.specular), c && n.samplerOverrides?.emissive === c.samplerOverrides?.emissive || gt(t.emissiveTextureSampler, n.samplerOverrides?.emissive));
}
function vt(e, t, n, r, i = !1, a) {
	let o = a ?? null, s = t.useTransmission && t.useVolume, c = o ? o.useTransmission && o.useVolume : !s;
	ut(e, t, o, i, s, c), dt(e, t, o, s, c), ft(e, t, o, n, r), Qe(e, t, o);
}
// src/runtime/RuntimeMaterialFactory.ts
function yt(e, t, n) {
	let r = n.shared?.pbr ?? n.pbr, i = n.customShader?.enabled ? n.customShader : void 0, a = r ? {
		...r,
		...i ? {
			materialType: F.SHADER,
			customShader: i
		} : {}
	} : {
		...ue(n.colorHex ?? "#c0c8d6"),
		...i ? {
			materialType: F.SHADER,
			customShader: i
		} : {}
	}, o = ae(a.materialType), s = (e) => t.acquire(e) || (o === F.BITMAP || o === F.SHADER ? t.getFallbackTexture() : null), c = mt(e, o, a.baseColorHex, a.customShader, s);
	return _t(c, a, s, n.embeddedFallback, !!n.forceTransparent, null), c;
}
function bt(e, t, n) {
	typeof n == "boolean" && (e.visible = n);
	let r = Be(e), i = t?.castShadow ?? O.castShadow, a = t?.receiveShadow ?? O.receiveShadow, o = t?.ignoreFrustumCulling ?? O.ignoreFrustumCulling, s = t?.cullMode ?? O.cullMode;
	r.castShadow = i, r.receiveShadow = a, r.ignoreFrustumCulling = o, r.material && typeof t?.transparent == "boolean" && (r.material.transparent = t.transparent), r.primitiveState && (r.primitiveState.cullMode = s);
}
// src/runtime/RuntimeGltfOverrideApplier.ts
function xt(t, n) {
	let r = [t];
	for (; r.length > 0;) {
		let t = r.pop();
		if (!t || typeof t != "object") continue;
		t instanceof e.Display.Mesh && bt(t, n);
		let i = t;
		if (Array.isArray(i.children)) for (let e = 0; e < i.children.length; e += 1) {
			let t = i.children[e];
			t && typeof t == "object" && r.push(t);
		}
	}
}
function St(t, n, r, i, a, o, s, c, l) {
	xt(r, s);
	let u = je(r);
	for (let r = 0; r < u.length; r += 1) {
		let s = u[r], d = Ae(n, s.nodePath);
		o.set(d, s.node);
		let f = c?.[s.nodePath];
		if (!f) continue;
		let p = s.node;
		if (f.transform && (p.x = f.transform.x, p.y = f.transform.y, p.z = f.transform.z, p.rotationX = f.transform.rotationX, p.rotationY = f.transform.rotationY, p.rotationZ = f.transform.rotationZ, p.scaleX = f.transform.scaleX, p.scaleY = f.transform.scaleY, p.scaleZ = f.transform.scaleZ), typeof f.visible == "boolean" && (p.visible = f.visible), s.node instanceof e.Display.Mesh) {
			let n = f.sharedMaterialId ? a[f.sharedMaterialId] : void 0;
			if (n || f.pbr) {
				let r = s.node.material, a = r instanceof e.Material.PBRMaterial, o = a ? $e(r) : void 0, c = a ? rt(r) : ue(), u = n ? { ...n.pbr } : {
					...c,
					...f.pbr
				}, d = ae(u.materialType);
				if (!n && a && d === F.PBR) _t(r, u, (e) => i.acquire(e), o, !!f.meshRenderState?.transparent, null);
				else {
					let r = yt(t, i, {
						pbr: u,
						shared: n,
						forceTransparent: f.meshRenderState?.transparent,
						embeddedFallback: n ? void 0 : o
					});
					l && r instanceof e.Material.ShaderMaterial && l.push(r), s.node.material = r;
				}
			}
			f.meshRenderState && bt(s.node, f.meshRenderState, f.visible);
		}
	}
}
// src/editor/core/ParticleTypes.ts
var Ct = Object.freeze({
	ADDITIVE: "additive",
	ALPHA: "alpha",
	PREMULTIPLIED: "premultiplied"
}), wt = Object.freeze({
	BILLBOARD: "billboard",
	STRETCHED_BILLBOARD: "stretchedBillboard",
	MESH: "mesh"
}), Tt = Object.freeze({
	WORLD: "world",
	LOCAL: "local"
}), Et = Object.freeze({
	POINT: "point",
	BOX: "box",
	SPHERE: "sphere",
	HEMISPHERE: "hemisphere",
	CONE: "cone",
	CIRCLE: "circle",
	CYLINDER: "cylinder",
	MESH: "mesh"
}), Dt = Object.freeze({
	NONE: "none",
	PLANE: "plane"
}), Ot = Object.freeze({
	BOX: "box",
	SPHERE: "sphere",
	CYLINDER: "cylinder",
	TORUS: "torus"
}), U = Object.freeze({
	SOFT_GLOW: "softGlow",
	SMOKE_PUFF: "smokePuff",
	SPARK_CORE: "sparkCore",
	DROPLET: "droplet",
	SNOWFLAKE: "snowflake",
	RING_GLOW: "ringGlow"
}), kt = new Set(Object.values(Ct)), At = new Set(Object.values(wt)), jt = new Set(Object.values(Tt)), Mt = new Set(Object.values(Et)), Nt = new Set(Object.values(Dt)), Pt = new Set(Object.values(Ot)), Ft = new Set(Object.values(U));
function W(e, t, n, r) {
	return Number.isFinite(e) ? Math.max(n, Math.min(r, e)) : t;
}
function G(e, t, n) {
	return Number.isFinite(e) ? Math.max(n, e) : t;
}
function K(e, t) {
	return Number.isFinite(e) ? e : t;
}
function It(e) {
	if (!Array.isArray(e) || e.length === 0) return [{
		time: 0,
		color: [
			1,
			1,
			1,
			1
		]
	}, {
		time: 1,
		color: [
			1,
			1,
			1,
			0
		]
	}];
	let t = [];
	for (let n = 0; n < e.length; n += 1) {
		let r = e[n];
		!r || !Array.isArray(r.color) || r.color.length < 4 || t.push({
			time: W(r.time, 0, 0, 1),
			color: [
				W(r.color[0], 1, 0, 1),
				W(r.color[1], 1, 0, 1),
				W(r.color[2], 1, 0, 1),
				W(r.color[3], 1, 0, 1)
			]
		});
	}
	return t.length === 0 ? [{
		time: 0,
		color: [
			1,
			1,
			1,
			1
		]
	}, {
		time: 1,
		color: [
			1,
			1,
			1,
			0
		]
	}] : t;
}
function Lt() {
	return {
		maxParticles: 2e3,
		simulationSpace: Tt.WORLD,
		renderMode: wt.BILLBOARD,
		meshPrimitive: Ot.BOX,
		lifetimeMin: 1.5,
		lifetimeMax: 3,
		speedMin: 2,
		speedMax: 5,
		startSizeMin: .4,
		startSizeMax: .9,
		endSizeMin: 0,
		endSizeMax: .1,
		startRotationMin: -Math.PI,
		startRotationMax: Math.PI,
		angularVelocityMin: -2,
		angularVelocityMax: 2,
		startAlpha: 1,
		endAlpha: 0,
		stretchLengthScale: 1,
		stretchSpeedScale: .3,
		gravityX: 0,
		gravityY: -4,
		gravityZ: 0,
		drag: .2,
		textureAssetId: null,
		builtinTexture: U.SOFT_GLOW,
		blendMode: Ct.ADDITIVE,
		softParticleDistance: 0,
		rate: 120,
		duration: 5,
		loop: !0,
		shapeType: Et.POINT,
		boxWidth: 4,
		boxHeight: 4,
		boxDepth: 4,
		radius: 2,
		innerRadius: 0,
		angle: 25,
		height: 3,
		emitFromShell: !1,
		randomizeDirection: 0,
		shapeMeshPrimitive: Ot.SPHERE,
		colorOverLifetimeEnabled: !1,
		colorStops: [{
			time: 0,
			color: [
				1,
				1,
				1,
				1
			]
		}, {
			time: 1,
			color: [
				1,
				1,
				1,
				0
			]
		}],
		flipbookColumns: 1,
		flipbookRows: 1,
		flipbookCycles: 1,
		flipbookUseFrameBlend: !0,
		curlNoiseStrength: 0,
		curlNoiseFrequency: .35,
		curlNoiseScrollSpeed: .4,
		useWind: !1,
		windMultiplier: 1,
		collisionMode: Dt.NONE,
		collisionPlaneY: 0,
		collisionBounce: .5,
		collisionFriction: .2,
		collisionLifeLoss: 0
	};
}
function Rt(e) {
	let t = Lt(), n = G(e.lifetimeMin ?? t.lifetimeMin, t.lifetimeMin, .001), r = Math.max(n, G(e.lifetimeMax ?? t.lifetimeMax, t.lifetimeMax, .001)), i = K(e.speedMin ?? t.speedMin, t.speedMin), a = Math.max(i, K(e.speedMax ?? t.speedMax, t.speedMax)), o = G(e.startSizeMin ?? t.startSizeMin, t.startSizeMin, 0), s = Math.max(o, G(e.startSizeMax ?? t.startSizeMax, t.startSizeMax, 0)), c = G(e.endSizeMin ?? t.endSizeMin, t.endSizeMin, 0), l = Math.max(c, G(e.endSizeMax ?? t.endSizeMax, t.endSizeMax, 0)), u = K(e.startRotationMin ?? t.startRotationMin, t.startRotationMin), d = Math.max(u, K(e.startRotationMax ?? t.startRotationMax, t.startRotationMax)), f = K(e.angularVelocityMin ?? t.angularVelocityMin, t.angularVelocityMin), p = Math.max(f, K(e.angularVelocityMax ?? t.angularVelocityMax, t.angularVelocityMax)), m = G(e.radius ?? t.radius, t.radius, 0);
	return {
		maxParticles: Math.round(W(e.maxParticles ?? t.maxParticles, t.maxParticles, 1, 5e5)),
		simulationSpace: typeof e.simulationSpace == "string" && jt.has(e.simulationSpace) ? e.simulationSpace : t.simulationSpace,
		renderMode: typeof e.renderMode == "string" && At.has(e.renderMode) ? e.renderMode : t.renderMode,
		meshPrimitive: typeof e.meshPrimitive == "string" && Pt.has(e.meshPrimitive) ? e.meshPrimitive : t.meshPrimitive,
		lifetimeMin: n,
		lifetimeMax: r,
		speedMin: i,
		speedMax: a,
		startSizeMin: o,
		startSizeMax: s,
		endSizeMin: c,
		endSizeMax: l,
		startRotationMin: u,
		startRotationMax: d,
		angularVelocityMin: f,
		angularVelocityMax: p,
		startAlpha: W(e.startAlpha ?? t.startAlpha, t.startAlpha, 0, 1),
		endAlpha: W(e.endAlpha ?? t.endAlpha, t.endAlpha, 0, 1),
		stretchLengthScale: G(e.stretchLengthScale ?? t.stretchLengthScale, t.stretchLengthScale, 0),
		stretchSpeedScale: G(e.stretchSpeedScale ?? t.stretchSpeedScale, t.stretchSpeedScale, 0),
		gravityX: K(e.gravityX ?? t.gravityX, t.gravityX),
		gravityY: K(e.gravityY ?? t.gravityY, t.gravityY),
		gravityZ: K(e.gravityZ ?? t.gravityZ, t.gravityZ),
		drag: G(e.drag ?? t.drag, t.drag, 0),
		textureAssetId: typeof e.textureAssetId == "string" && e.textureAssetId.length > 0 ? e.textureAssetId : null,
		builtinTexture: typeof e.builtinTexture == "string" && Ft.has(e.builtinTexture) ? e.builtinTexture : t.builtinTexture,
		blendMode: typeof e.blendMode == "string" && kt.has(e.blendMode) ? e.blendMode : t.blendMode,
		softParticleDistance: G(e.softParticleDistance ?? t.softParticleDistance, t.softParticleDistance, 0),
		rate: G(e.rate ?? t.rate, t.rate, 0),
		duration: G(e.duration ?? t.duration, t.duration, .001),
		loop: e.loop === void 0 ? t.loop : !!e.loop,
		shapeType: typeof e.shapeType == "string" && Mt.has(e.shapeType) ? e.shapeType : t.shapeType,
		boxWidth: G(e.boxWidth ?? t.boxWidth, t.boxWidth, 0),
		boxHeight: G(e.boxHeight ?? t.boxHeight, t.boxHeight, 0),
		boxDepth: G(e.boxDepth ?? t.boxDepth, t.boxDepth, 0),
		radius: m,
		innerRadius: W(e.innerRadius ?? t.innerRadius, t.innerRadius, 0, m),
		angle: W(e.angle ?? t.angle, t.angle, 0, 89),
		height: G(e.height ?? t.height, t.height, 0),
		emitFromShell: e.emitFromShell === void 0 ? t.emitFromShell : !!e.emitFromShell,
		randomizeDirection: W(e.randomizeDirection ?? t.randomizeDirection, t.randomizeDirection, 0, 1),
		shapeMeshPrimitive: typeof e.shapeMeshPrimitive == "string" && Pt.has(e.shapeMeshPrimitive) ? e.shapeMeshPrimitive : t.shapeMeshPrimitive,
		colorOverLifetimeEnabled: e.colorOverLifetimeEnabled === void 0 ? t.colorOverLifetimeEnabled : !!e.colorOverLifetimeEnabled,
		colorStops: It(e.colorStops),
		flipbookColumns: Math.round(W(e.flipbookColumns ?? t.flipbookColumns, t.flipbookColumns, 1, 64)),
		flipbookRows: Math.round(W(e.flipbookRows ?? t.flipbookRows, t.flipbookRows, 1, 64)),
		flipbookCycles: G(e.flipbookCycles ?? t.flipbookCycles, t.flipbookCycles, .01),
		flipbookUseFrameBlend: e.flipbookUseFrameBlend === void 0 ? t.flipbookUseFrameBlend : !!e.flipbookUseFrameBlend,
		curlNoiseStrength: G(e.curlNoiseStrength ?? t.curlNoiseStrength, t.curlNoiseStrength, 0),
		curlNoiseFrequency: G(e.curlNoiseFrequency ?? t.curlNoiseFrequency, t.curlNoiseFrequency, .001),
		curlNoiseScrollSpeed: K(e.curlNoiseScrollSpeed ?? t.curlNoiseScrollSpeed, t.curlNoiseScrollSpeed),
		useWind: e.useWind === void 0 ? t.useWind : !!e.useWind,
		windMultiplier: G(e.windMultiplier ?? t.windMultiplier, t.windMultiplier, 0),
		collisionMode: typeof e.collisionMode == "string" && Nt.has(e.collisionMode) ? e.collisionMode : t.collisionMode,
		collisionPlaneY: K(e.collisionPlaneY ?? t.collisionPlaneY, t.collisionPlaneY),
		collisionBounce: W(e.collisionBounce ?? t.collisionBounce, t.collisionBounce, 0, 1),
		collisionFriction: W(e.collisionFriction ?? t.collisionFriction, t.collisionFriction, 0, 1),
		collisionLifeLoss: W(e.collisionLifeLoss ?? t.collisionLifeLoss, t.collisionLifeLoss, 0, 1)
	};
}
// src/editor/core/RuntimeSimulationTypes.ts
function q(e, t, n) {
	if (!Number.isFinite(e)) return t;
	let r = Math.round(e);
	return r < t ? t : r > n ? n : r;
}
function zt(e, t, n, r) {
	let i = q(e, 1, 32), a = q(t, 1, 32), o = Math.max(0, i * a - 1);
	return {
		segmentW: i,
		segmentH: a,
		startIndex: q(n, 0, o),
		endIndex: typeof r == "number" && Number.isFinite(r) ? q(r, 0, o) : o
	};
}
function Bt() {
	return {
		textureAssetId: null,
		useBillboard: !0,
		usePixelSize: !1,
		worldSize: 1,
		pixelSize: 128,
		...A
	};
}
function Vt(e) {
	return {
		...e,
		...j(e)
	};
}
function Ht() {
	return {
		textureAssetId: null,
		segmentW: 4,
		segmentH: 2,
		startIndex: 0,
		endIndex: 7,
		loop: !0,
		frameRate: 12,
		useBillboard: !0,
		usePixelSize: !1,
		worldSize: 1,
		pixelSize: 128,
		...A
	};
}
function Ut(e) {
	let t = zt(e.segmentW, e.segmentH, e.startIndex, e.endIndex);
	return {
		textureAssetId: e.textureAssetId,
		segmentW: t.segmentW,
		segmentH: t.segmentH,
		startIndex: t.startIndex,
		endIndex: t.endIndex,
		loop: !!e.loop,
		frameRate: q(e.frameRate, 0, 240),
		useBillboard: !!e.useBillboard,
		usePixelSize: !!e.usePixelSize,
		worldSize: e.worldSize,
		pixelSize: e.pixelSize,
		...j(e)
	};
}
function Wt(e, t, n, r) {
	return Number.isFinite(e) ? e < t ? t : e > n ? n : e : r;
}
function Gt() {
	return {
		text: "Text 3D",
		fontFamily: "Arial",
		fontSize: 72,
		fontWeight: "normal",
		fontStyle: "normal",
		color: "#ffffff",
		background: "#111827",
		backgroundOpacity: 0,
		borderWidth: 0,
		borderColor: "#ffffff",
		padding: 0,
		borderRadius: 0,
		letterSpacing: 0,
		lineHeight: 1.4,
		textAlign: "center",
		useBillboard: !0,
		usePixelSize: !1,
		worldSize: 1,
		...A
	};
}
function Kt(e) {
	if (Array.isArray(e) && e.length >= 4) {
		let t = q(Number(e[0]), 0, 64), n = q(Number(e[1]), 0, 64), r = q(Number(e[2]), 0, 64), i = q(Number(e[3]), 0, 64);
		return t === n && n === r && r === i ? t : [
			t,
			n,
			r,
			i
		];
	}
	return q(typeof e == "number" ? e : 0, 0, 64);
}
function qt(e) {
	if (!Array.isArray(e)) return q(e, 0, 64);
	let t = q(e[0], 0, 64), n = q(e[1], 0, 64), r = q(e[2], 0, 64), i = q(e[3], 0, 64);
	return t === n && n === r && r === i ? t : `${t}px ${n}px ${r}px ${i}px`;
}
function Jt(e, t) {
	let n = q(e, 0, 16);
	return n <= 0 ? "" : `${n}px solid ${typeof t == "string" && t.trim().length > 0 ? t.trim() : "#ffffff"}`;
}
function Yt(e) {
	let t = e.fontWeight === "bold" ? "bold" : "normal", n = e.fontStyle === "italic" ? "italic" : "normal", r = e.textAlign === "left" || e.textAlign === "right" ? e.textAlign : "center";
	return {
		text: typeof e.text == "string" ? e.text : "Text 3D",
		fontFamily: typeof e.fontFamily == "string" && e.fontFamily.trim().length > 0 ? e.fontFamily.trim() : "Arial",
		fontSize: q(e.fontSize, 8, 256),
		fontWeight: t,
		fontStyle: n,
		color: typeof e.color == "string" && e.color.trim().length > 0 ? e.color : "#ffffff",
		background: typeof e.background == "string" && e.background.trim().length > 0 ? e.background : "#111827",
		backgroundOpacity: Wt(e.backgroundOpacity, 0, 1, 0),
		borderWidth: q(typeof e.borderWidth == "number" ? e.borderWidth : 0, 0, 16),
		borderColor: typeof e.borderColor == "string" && e.borderColor.trim().length > 0 ? e.borderColor : "#ffffff",
		padding: q(e.padding, 0, 128),
		borderRadius: Kt(e.borderRadius),
		letterSpacing: Wt(e.letterSpacing, -4, 24, 0),
		lineHeight: Wt(e.lineHeight, .8, 3, 1.4),
		textAlign: r,
		useBillboard: !!e.useBillboard,
		usePixelSize: !!e.usePixelSize,
		worldSize: Wt(e.worldSize, .01, 500, 1),
		...j(e)
	};
}
function Xt(e) {
	return e.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/\r?\n/g, "<br/>");
}
function Zt(e, t) {
	let n = Wt(t, 0, 1, 0);
	if (n <= .001) return "transparent";
	let r = e.trim().replace(/^#/, ""), i = 17, a = 24, o = 39;
	if (r.length === 6) {
		let e = Number.parseInt(r, 16);
		Number.isFinite(e) && (i = e >> 16 & 255, a = e >> 8 & 255, o = e & 255);
	} else if (r.length === 3) {
		let e = Number.parseInt(r[0] + r[0], 16), t = Number.parseInt(r[1] + r[1], 16), n = Number.parseInt(r[2] + r[2], 16);
		Number.isFinite(e) && Number.isFinite(t) && Number.isFinite(n) && (i = e, a = t, o = n);
	}
	return `rgba(${i}, ${a}, ${o}, ${Number(n.toFixed(3))})`;
}
// src/editor/viewport/ParticleBuiltinTextureFactory.ts
var Qt = 128, $t = /* @__PURE__ */ new WeakMap();
function J(e) {
	return e < 0 ? 0 : e > 1 ? 1 : e;
}
function Y(e, t, n) {
	let r = J((n - e) / (t - e));
	return r * r * (3 - 2 * r);
}
function en(e, t) {
	let n = Math.imul(e, 374761393) + Math.imul(t, 668265263);
	return n = Math.imul(n ^ n >>> 13, 0x4bf19f61), n ^= n >>> 16, (n >>> 0) * 23283064365386963e-26;
}
function tn(e, t) {
	let n = Math.floor(e), r = Math.floor(t), i = e - n, a = t - r, o = i * i * (3 - 2 * i), s = a * a * (3 - 2 * a), c = en(n, r), l = en(n + 1, r), u = en(n, r + 1), d = en(n + 1, r + 1);
	return c + (l - c) * o + (u - c) * s + (c - l - u + d) * o * s;
}
function nn(e, t) {
	let n = 0, r = .52, i = 1;
	for (let a = 0; a < 4; a += 1) n += tn(e * i, t * i) * r, i *= 2.03, r *= .5;
	return n;
}
function rn(e, t) {
	let n = Math.hypot(e, t);
	if (n >= 1) return 0;
	let r = Y(.68, 0, n), i = (1 - n) ** 1.45;
	return J(r * .65 + i * .55);
}
function an(e, t) {
	let n = Math.hypot(e, t);
	if (n >= 1) return 0;
	let r = Y(.98, .22, n), i = nn(e * 2.6 + 4.7, t * 2.6 + 8.3), a = Y(.62, .05, Math.hypot(e - .16, t + .12)), o = Y(.58, .05, Math.hypot(e + .2, t - .08)), s = Y(.55, .05, Math.hypot(e + .04, t + .2));
	return J(r * (.42 + .58 * Math.max(a, Math.max(o, s))) * (.58 + .62 * i) * 1.15);
}
function on(e, t) {
	let n = Math.hypot(e, t);
	return n >= 1 ? 0 : J(Y(.42, .14, n) + (1 - n) ** 2.4 * .55);
}
function sn(e, t) {
	let n = e * (1.35 + Math.max(0, -t) * .65), r = t * 1.05, i = Math.hypot(n, r);
	if (i >= 1) return 0;
	let a = Y(.92, .25, i), o = Y(.45, 0, i) * .35;
	return J(a * .9 + o);
}
function cn(e, t) {
	let n = Math.hypot(e, t);
	if (n >= 1) return 0;
	let r = Math.abs(((Math.atan2(t, e) + Math.PI) % (Math.PI / 3) + Math.PI / 3) % (Math.PI / 3) - Math.PI / 6), i = Math.sin(r) * n, a = Y(.095, .025, i) * Y(.92, .18, n), o = Math.abs(n - .52), s = Y(.14, .03, Math.abs(i - o * .85)) * Y(.22, .04, o) * Y(.85, .3, n), c = Y(.32, .05, n), l = (1 - n) ** 2.2 * .28;
	return J(Math.max(a, Math.max(s * .85, c)) + l);
}
function ln(e, t) {
	let n = Math.hypot(e, t);
	if (n >= 1) return 0;
	let r = Y(.24, .03, Math.abs(n - .6)), i = Y(.55, 0, n) * .28, a = Y(1, .78, n);
	return J((r + i) * a);
}
function un(e, t = Qt) {
	let n = new Uint8Array(t * t * 4), r = (t - 1) * .5;
	for (let i = 0; i < t; i += 1) {
		let a = (i - r) / r;
		for (let o = 0; o < t; o += 1) {
			let s = (o - r) / r, c = 0;
			c = e === U.SMOKE_PUFF ? an(s, a) : e === U.SPARK_CORE ? on(s, a) : e === U.DROPLET ? sn(s, a) : e === U.SNOWFLAKE ? cn(s, a) : e === U.RING_GLOW ? ln(s, a) : rn(s, a);
			let l = (i * t + o) * 4;
			n[l] = 255, n[l + 1] = 255, n[l + 2] = 255, n[l + 3] = Math.round(c * 255);
		}
	}
	return n;
}
function dn(t, n) {
	let r = $t.get(t);
	r || (r = /* @__PURE__ */ new Map(), $t.set(t, r));
	let i = r.get(n);
	if (i) return i;
	let a = un(n, Qt), o = new e.Resource.DataTexture(t, a, Qt, Qt, {
		format: "rgba8unorm",
		useMipmap: !1,
		label: `EDITOR_BUILTIN_PARTICLE_${n.toUpperCase()}`
	});
	return r.set(n, o), o;
}
// src/runtime/RuntimeTextureResolver.ts
var fn = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=", pn = null, mn = /* @__PURE__ */ new Map();
function hn() {
	if (pn) return pn;
	if (typeof document > "u") return fn;
	let e = document.createElement("canvas");
	e.width = 256, e.height = 256;
	let t = e.getContext("2d");
	if (!t) return fn;
	let n = [
		[
			0,
			0,
			"#4f74d8",
			"#3e5eb8"
		],
		[
			128,
			0,
			"#3da88a",
			"#2e8870"
		],
		[
			0,
			128,
			"#c89232",
			"#a87624"
		],
		[
			128,
			128,
			"#9848b8",
			"#783494"
		]
	];
	for (let e = 0; e < n.length; e += 1) {
		let [r, i, a, o] = n[e];
		for (let e = 0; e < 4; e += 1) for (let n = 0; n < 4; n += 1) t.fillStyle = (n + e) % 2 == 0 ? a : o, t.fillRect(r + n * 32, i + e * 32, 32, 32);
	}
	return pn = e.toDataURL("image/png"), pn;
}
function gn(e, t) {
	let n = Math.max(1, Math.min(16, Math.round(e) || 5)), r = Math.max(1, Math.min(16, Math.round(t) || 3)), i = `${n}x${r}`, a = mn.get(i);
	if (a) return a;
	if (typeof document > "u") return fn;
	let o = document.createElement("canvas");
	o.width = n * 128, o.height = r * 128;
	let s = o.getContext("2d");
	if (!s) return fn;
	let c = n * r;
	s.clearRect(0, 0, o.width, o.height);
	for (let e = 0; e < c; e += 1) {
		let t = e % n, r = Math.floor(e / n), i = t * 128 + 64, a = r * 128 + 64, o = 46.08;
		s.beginPath(), s.arc(i, a, o, 0, Math.PI * 2), s.fillStyle = "#111622", s.fill(), s.beginPath(), s.arc(i, a, o, 0, Math.PI * 2), s.lineWidth = 8, s.strokeStyle = "rgba(255,255,255,0.18)", s.stroke();
		let l = (e + 1) / c, u = -Math.PI * .5, d = u + l * Math.PI * 2;
		s.beginPath(), s.arc(i, a, o, u, d), s.lineWidth = 8, s.lineCap = "round", s.strokeStyle = "#ef476f", s.stroke(), s.fillStyle = "#ffffff", s.font = "700 44px Inter, sans-serif", s.textAlign = "center", s.textBaseline = "middle", s.fillText(String(e + 1), i, a + 2);
	}
	let l = o.toDataURL("image/png");
	return mn.set(i, l), l;
}
var _n = class {
	#e;
	#t;
	#n = /* @__PURE__ */ new Map();
	#r = null;
	constructor(e, t) {
		this.#e = e, this.#t = t;
	}
	resolveUrl(e) {
		return e ? this.#t.get(e) ?? null : null;
	}
	acquire(t) {
		if (!t) return null;
		let n = this.#n.get(t);
		if (n) return n;
		let r = this.#t.get(t);
		if (!r) return null;
		let i = new e.Resource.BitmapTexture(this.#e, r);
		return this.#n.set(t, i), i;
	}
	getFallbackTexture() {
		return this.#r ||= new e.Resource.BitmapTexture(this.#e, hn()), this.#r;
	}
	acquireOrFallback(e) {
		return this.acquire(e) ?? this.getFallbackTexture();
	}
	dispose() {
		this.#n.clear(), this.#r = null;
	}
}, vn = /* @__PURE__ */ new WeakMap();
function yn(t, n) {
	let r = vn.get(t);
	r || (r = /* @__PURE__ */ new Map(), vn.set(t, r));
	let i = r.get(n);
	if (i) return i;
	let a;
	return a = n === Ot.SPHERE ? new e.Primitive.Sphere(t, .5, 16, 12) : n === Ot.CYLINDER ? new e.Primitive.Cylinder(t, .35, .35, .8, 14, 1) : n === Ot.TORUS ? new e.Primitive.Torus(t, .45, .16, 14, 10) : new e.Primitive.Box(t, .7, .7, .7), r.set(n, a), a;
}
function bn(t, n, r, i) {
	let a = i ? Vt(i) : Bt(), o = n.acquireOrFallback(a.textureAssetId), s = new e.Material.BitmapMaterial(t, o);
	st(s, a, null);
	let c = new e.Display.Sprite3D(t, s);
	return c.name = r, c.useBillboard = a.useBillboard, c.usePixelSize = a.usePixelSize, c.worldSize = a.worldSize, c.pixelSize = a.pixelSize, c;
}
function xn(t, n, r, i) {
	let a = i ? Ut(i) : Ht(), o = n.resolveUrl(a.textureAssetId) ?? gn(a.segmentW, a.segmentH), s = new e.Display.SpriteSheetInfo(t, o, a.segmentW, a.segmentH, {
		startIndex: a.startIndex,
		endIndex: a.endIndex,
		loop: a.loop,
		frameRate: a.frameRate
	}), c = new e.Display.SpriteSheet3D(t, s);
	return c.name = r, c.useBillboard = a.useBillboard, c.usePixelSize = a.usePixelSize, c.worldSize = a.worldSize, c.pixelSize = a.pixelSize, st(c.material, a, null), c.play(), c;
}
function Sn(t, n, r) {
	let i = r ? Yt(r) : Gt(), a = new e.Display.TextField3D(t, Xt(i.text));
	return a.name = n, a.fontFamily = i.fontFamily, a.fontSize = i.fontSize, a.fontWeight = i.fontWeight, a.fontStyle = i.fontStyle, a.color = i.color, a.background = Zt(i.background, i.backgroundOpacity), a.border = Jt(i.borderWidth, i.borderColor), a.padding = i.padding, a.borderRadius = qt(i.borderRadius), a.letterSpacing = i.letterSpacing, a.lineHeight = i.lineHeight, a.textAlign = i.textAlign, a.useBillboard = i.useBillboard, a.usePixelSize = i.usePixelSize, a.worldSize = i.worldSize, st(a.material, i, null), a;
}
function Cn(t, n, r, i) {
	let a = i ? Rt(i) : Lt(), o = new e.Display.ParticleEmitter(t, {
		maxParticles: a.maxParticles,
		simulationSpace: a.simulationSpace
	});
	return o.name = r, a.renderMode === wt.MESH && (o.geometry = yn(t, a.meshPrimitive)), o.renderMode = a.renderMode, o.lifetimeRange = [a.lifetimeMin, a.lifetimeMax], o.speedRange = [a.speedMin, a.speedMax], o.startSizeRange = [a.startSizeMin, a.startSizeMax], o.endSizeRange = [a.endSizeMin, a.endSizeMax], o.startRotationRange = [a.startRotationMin, a.startRotationMax], o.angularVelocityRange = [a.angularVelocityMin, a.angularVelocityMax], o.startAlpha = a.startAlpha, o.endAlpha = a.endAlpha, o.stretchLengthScale = a.stretchLengthScale, o.stretchSpeedScale = a.stretchSpeedScale, o.gravity = [
		a.gravityX,
		a.gravityY,
		a.gravityZ
	], o.drag = a.drag, o.material instanceof e.Display.ParticleMaterial && (o.material.diffuseTexture = n.acquire(a.textureAssetId) ?? dn(t, a.builtinTexture), o.material.blendMode = a.blendMode, o.softParticleDistance = a.softParticleDistance), o.emission.rate = a.rate, o.emission.duration = a.duration, o.emission.loop = a.loop, o.shape.type = a.shapeType, o.shape.boxSize = [
		a.boxWidth,
		a.boxHeight,
		a.boxDepth
	], o.shape.radius = a.radius, o.shape.innerRadius = a.innerRadius, o.shape.angle = a.angle, o.shape.height = a.height, o.shape.emitFromShell = a.emitFromShell, o.shape.randomizeDirection = a.randomizeDirection, a.shapeType === Et.MESH && o.shape.setSourceGeometry(yn(t, a.shapeMeshPrimitive)), a.colorOverLifetimeEnabled && a.colorStops.length > 0 && o.colorOverLifetime.setGradient(a.colorStops), o.colorOverLifetime.enabled = a.colorOverLifetimeEnabled, o.flipbook.set(a.flipbookColumns, a.flipbookRows, a.flipbookUseFrameBlend, a.flipbookCycles), o.forces.curlNoiseStrength = a.curlNoiseStrength, o.forces.curlNoiseFrequency = a.curlNoiseFrequency, o.forces.curlNoiseScrollSpeed = a.curlNoiseScrollSpeed, o.forces.useWind = a.useWind, o.forces.windMultiplier = a.windMultiplier, o.collision.mode = a.collisionMode, o.collision.planeY = a.collisionPlaneY, o.collision.bounce = a.collisionBounce, o.collision.friction = a.collisionFriction, o.collision.lifeLoss = a.collisionLifeLoss, o.play(), o;
}
// src/runtime/RuntimeNodeFactory.ts
var wn = Math.PI / 180, Tn = /* @__PURE__ */ new Float32Array(3);
function En(e, t, n, r) {
	let i = e * wn, a = t * wn, o = n * wn, s = Math.cos(i), c = Math.sin(i), l = Math.cos(a), u = Math.sin(a), d = Math.cos(o), f = Math.sin(o), p = -d, m = f, h = p * s - 0 * c, g = p * c + 0 * s, _ = m * l + g * u, v = h, y = -m * u + g * l, b = Math.hypot(_, v, y) || 1;
	r[0] = _ / b, r[1] = v / b, r[2] = y / b;
}
function Dn(t, n, r) {
	if (r === z.GROUND || n === Oe.GROUND) return new e.Primitive.Ground(t, 10, 10, 1, 1);
	switch (n) {
		case Oe.SPHERE: return new e.Primitive.Sphere(t, .75, 24, 16);
		case Oe.PLANE: return new e.Primitive.Plane(t, 2, 2);
		case Oe.BOX:
		default: return new e.Primitive.Box(t, 1, 1, 1);
	}
}
function X(e, t) {
	let n = t.transform;
	e.x = n.x, e.y = n.y, e.z = n.z, e.rotationX = n.rotationX, e.rotationY = n.rotationY, e.rotationZ = n.rotationZ, e.scaleX = n.scaleX, e.scaleY = n.scaleY, e.scaleZ = n.scaleZ;
}
function On(t, n, r, i, a, o, s) {
	let c = r.sharedMaterials ?? {}, l = null, u = [], d = [], f = [], p = (m, h, g, _, v, y, b, x) => {
		let S = m.geometryId ? r.assets.geometries[m.geometryId] : void 0, C = m.materialId ? r.assets.materials[m.materialId] : void 0, w = m, T = m.meshRenderState || typeof w.castShadow == "boolean" || typeof w.receiveShadow == "boolean" ? {
			...typeof w.castShadow == "boolean" ? { castShadow: w.castShadow } : {},
			...typeof w.receiveShadow == "boolean" ? { receiveShadow: w.receiveShadow } : {},
			...m.meshRenderState
		} : void 0, E = m.nodeKind ?? S?.primitiveKind ?? (m.type === "group" ? z.GROUP : z.BOX), D = g + m.transform.x, O = _ + m.transform.y, ee = v + m.transform.z, te = y + m.transform.rotationX, ne = b + m.transform.rotationY, re = x + m.transform.rotationZ, k = null;
		if (E === z.DIRECTIONAL_LIGHT) {
			let t = m.light?.colorHex ?? "#ffffff", r = new e.Light.DirectionalLight([
				-1,
				-2,
				-1
			], t, m.light?.intensity ?? 1.5);
			r.color.setColorByHEX(t), m.light && (typeof m.light.intensity == "number" && (r.lux = m.light.intensity), typeof m.light.elevation == "number" && (r.elevation = m.light.elevation), typeof m.light.azimuth == "number" && (r.azimuth = m.light.azimuth)), m.visible === !1 && (r.lux = 0), n.lightManager.addDirectionalLight(r), i.set(m.id, r);
		} else if (E === z.POINT_LIGHT) {
			let t = m.light?.colorHex ?? "#ffffff", r = new e.Light.PointLight(t, m.light?.intensity ?? 2);
			r.color.setColorByHEX(t), r.x = D, r.y = O, r.z = ee, m.light && (typeof m.light.intensity == "number" && (r.lumen = m.light.intensity), typeof m.light.radius == "number" && (r.radius = m.light.radius)), m.visible === !1 && (r.lumen = 0), n.lightManager.addPointLight(r), i.set(m.id, r);
		} else if (E === z.SPOT_LIGHT) {
			let t = m.light?.colorHex ?? "#ffffff", r = new e.Light.SpotLight(t, m.light?.intensity ?? 3);
			r.color.setColorByHEX(t), r.x = D, r.y = O, r.z = ee, En(te, ne, re, Tn), r.directionX = Tn[0], r.directionY = Tn[1], r.directionZ = Tn[2], m.light && (typeof m.light.intensity == "number" && (r.lumen = m.light.intensity), typeof m.light.radius == "number" && (r.radius = m.light.radius), typeof m.light.innerCutoff == "number" && (r.innerCutoff = m.light.innerCutoff), typeof m.light.outerCutoff == "number" && (r.outerCutoff = Math.max(typeof m.light.innerCutoff == "number" ? m.light.innerCutoff : 0, m.light.outerCutoff))), m.visible === !1 && (r.lumen = 0), n.lightManager.addSpotLight(r), i.set(m.id, r);
		} else {
			if (m.modelAssetId) {
				let n = new e.Display.Mesh(t);
				n.name = m.name, X(n, m), typeof m.visible == "boolean" && (n.visible = m.visible), h.addChild(n), i.set(m.id, n);
				let l = a.get(m.modelAssetId);
				if (l) {
					let a = De(l, r.assets?.gltfModels?.[m.modelAssetId]?.name);
					new e.GLTFLoader(t, a, (e) => {
						e.resultMesh && (n.addChild(e.resultMesh), St(t, m.id, e.resultMesh, o, c, i, T, m.gltfSubnodeOverrides, d), s?.());
					}, void 0, (e) => {
						console.error(`[RedGPU Runtime] Failed to load GLTF model "${m.name}":`, e);
					});
				}
				k = n;
			} else if (E === z.CAMERA) {
				let n = new e.Display.Mesh(t);
				n.name = m.name, X(n, m), typeof m.visible == "boolean" && (n.visible = m.visible), h.addChild(n), i.set(m.id, n), u.push(m.id), !l && m.camera && (l = {
					node: m,
					camera: m.camera
				}), k = n;
			} else if (E === z.GROUP) {
				let n = new e.Display.Mesh(t);
				n.name = m.name, X(n, m), typeof m.visible == "boolean" && (n.visible = m.visible), h.addChild(n), i.set(m.id, n), k = n;
			} else if (E === z.SPRITE_3D) {
				let e = bn(t, o, m.name, m.sprite);
				X(e, m), bt(e, T, m.visible), h.addChild(e), i.set(m.id, e), k = e;
			} else if (E === z.SPRITE_SHEET_3D) {
				let e = xn(t, o, m.name, m.spriteSheet);
				X(e, m), bt(e, T, m.visible), h.addChild(e), i.set(m.id, e), k = e;
			} else if (E === z.TEXT_FIELD_3D) {
				let e = Sn(t, m.name, m.textField);
				X(e, m), typeof m.visible == "boolean" && (e.visible = m.visible), h.addChild(e), i.set(m.id, e), f.push(e), k = e;
			} else if (E === z.PARTICLE_EMITTER) {
				let e = Cn(t, o, m.name, m.particle);
				X(e, m), typeof m.visible == "boolean" && (e.visible = m.visible), h.addChild(e), i.set(m.id, e), f.push(e), k = e;
			} else {
				let n = Dn(t, S?.primitiveKind ?? Oe.BOX, E), r = m.sharedMaterialId ? c[m.sharedMaterialId] : void 0, a = !r && w.textureAssetId && C?.pbr && !C.pbr.baseColorTextureId ? {
					...C.pbr,
					baseColorTextureId: w.textureAssetId
				} : C?.pbr, s = yt(t, o, {
					colorHex: C?.colorHex ?? m.colorHex ?? "#c0c8d6",
					pbr: a,
					shared: r,
					customShader: m.customShader,
					forceTransparent: T?.transparent
				});
				s instanceof e.Material.ShaderMaterial && d.push(s);
				let l = new e.Display.Mesh(t, n, s);
				l.name = m.name, X(l, m), bt(l, T, m.visible), h.addChild(l), i.set(m.id, l), k = l;
			}
			if (k && Array.isArray(m.children)) for (let e = 0; e < m.children.length; e += 1) p(m.children[e], k, D, O, ee, te, ne, re);
		}
	};
	for (let e = 0; e < r.nodes.length; e += 1) p(r.nodes[e], n, 0, 0, 0, 0, 0, 0);
	return {
		firstCamera: l,
		cameraNodeIds: u,
		shaderMaterials: d,
		disposables: f
	};
}
// src/runtime/RuntimePostEffectApplier.ts
function Z(e, t, n) {
	return Number.isFinite(e) ? e < t ? t : e > n ? n : e : t;
}
function kn(t, n) {
	switch (n) {
		case V.BRIGHTNESS_CONTRAST: return new e.PostEffect.BrightnessContrast(t);
		case V.COLOR_BALANCE: return new e.PostEffect.ColorBalance(t);
		case V.COLOR_TEMPERATURE_TINT: return new e.PostEffect.ColorTemperatureTint(t);
		case V.GRAYSCALE: return new e.PostEffect.Grayscale(t);
		case V.HUE_SATURATION: return new e.PostEffect.HueSaturation(t);
		case V.INVERT: return new e.PostEffect.Invert(t);
		case V.THRESHOLD: return new e.PostEffect.Threshold(t);
		case V.VIBRANCE: return new e.PostEffect.Vibrance(t);
		case V.BLUR: return new e.PostEffect.Blur(t);
		case V.GAUSSIAN_BLUR: return new e.PostEffect.GaussianBlur(t);
		case V.BLUR_X: return new e.PostEffect.BlurX(t);
		case V.BLUR_Y: return new e.PostEffect.BlurY(t);
		case V.DIRECTIONAL_BLUR: return new e.PostEffect.DirectionalBlur(t);
		case V.RADIAL_BLUR: return new e.PostEffect.RadialBlur(t);
		case V.ZOOM_BLUR: return new e.PostEffect.ZoomBlur(t);
		case V.SHARPEN: return new e.PostEffect.Sharpen(t);
		case V.CONVOLUTION: return new e.PostEffect.Convolution(t);
		default: return null;
	}
}
function An(t, n) {
	if (n.kind === V.CONVOLUTION && t instanceof e.PostEffect.Convolution) {
		let r = n.params.preset;
		t.kernel = r === H.NORMAL ? e.PostEffect.Convolution.NORMAL : r === H.SHARPEN ? e.PostEffect.Convolution.SHARPEN : r === H.BLUR ? e.PostEffect.Convolution.BLUR : r === H.EMBOSS ? e.PostEffect.Convolution.EMBOSS : e.PostEffect.Convolution.EDGE;
		return;
	}
	let r = We(t), i = n.params;
	for (let e in i) e !== "preset" && (r[e] = i[e]);
}
function jn(e, t, n) {
	let r = ze(), i = n ? {
		...r,
		...n
	} : r, a = e.antialiasingManager;
	a && (i.aaMode === Ie.MSAA ? a.useMSAA = !0 : (a.useMSAA &&= !1, i.aaMode === Ie.TAA ? a.useTAA = !0 : i.aaMode === Ie.FXAA ? a.useFXAA = !0 : (a.useTAA = !1, a.useFXAA = !1)));
	let o = t.builtInEffectManager;
	if (!o) return;
	let s = t.camera;
	s && typeof s.useAutoExposure == "boolean" && (s.useAutoExposure = !0);
	let c = o.autoExposure;
	if (c) {
		let e = i.autoExposureMinEV100, t = Math.max(e, i.autoExposureMaxEV100);
		c.exposureCompensation = i.autoExposureCompensation, c.meteringMode = i.autoExposureMeteringMode, c.minEV100 = e, c.maxEV100 = t, c.adaptationSpeedUp = Math.max(0, i.autoExposureSpeedUp), c.adaptationSpeedDown = Math.max(0, i.autoExposureSpeedDown), c.useDebugOverlay = i.autoExposureDebugOverlay;
	}
	o.useBloom = i.useBloom, i.useBloom && o.bloom && (o.bloom.threshold = Z(i.bloomThreshold, 0, 20), o.bloom.softKnee = Z(i.bloomSoftKnee, 0, 1), o.bloom.intensity = Z(i.bloomIntensity, 0, 10), o.bloom.radius = Z(i.bloomRadius, 0, 1), o.bloom.maxBrightness = Z(i.bloomMaxBrightness, 1, 200), o.bloom.tint.setColorByHEX(i.bloomTintHex)), o.useSSAO = i.useSSAO, i.useSSAO && o.ssao && (o.ssao.radius = Z(i.ssaoRadius, .01, 5), o.ssao.intensity = Z(i.ssaoIntensity, 0, 10), o.ssao.contrast = Z(i.ssaoContrast, .5, 4), o.ssao.bias = Z(i.ssaoBias, 0, .1), o.ssao.biasDistanceScale = Z(i.ssaoBiasDistanceScale, 0, .5), o.ssao.fadeDistanceStart = Z(i.ssaoFadeDistanceStart, 1, 200), o.ssao.fadeDistanceRange = Z(i.ssaoFadeDistanceRange, 1, 100), o.ssao.useBlur = i.ssaoUseBlur, o.ssao.useMultiBounce = i.ssaoUseMultiBounce), o.useSSR = i.useSSR, i.useSSR && o.ssr && (o.ssr.reflectionIntensity = Z(i.ssrIntensity, 0, 10), o.ssr.maxDistance = Z(i.ssrMaxDistance, 1, 200), o.ssr.maxSteps = Math.round(Z(i.ssrMaxSteps, 1, 512)), o.ssr.stepSize = Z(i.ssrStepSize, .001, 5), o.ssr.fadeDistance = Z(i.ssrFadeDistance, 1, 100), o.ssr.edgeFade = Z(i.ssrEdgeFade, 0, .5)), o.useDOF = i.useDOF, i.useDOF && o.dof && (o.dof.useAutoFocus = i.dofUseAutoFocus, o.dof.focusDistance = Z(i.dofFocusDistance, .1, 1e4), o.dof.aperture = Z(i.dofAperture, .5, 32), o.dof.focalLength = Z(i.dofFocalLength, 12, 300), o.dof.bladeCount = Math.round(Z(i.dofBladeCount, 0, 9)), o.dof.bokehBrightness = Z(i.dofBokehBrightness, 0, 5)), o.useFog = i.useFog, i.useFog && o.fog && (o.fog.fogType = +(i.fogType === 1), o.fog.density = Z(i.fogDensity, 0, 1), o.fog.nearDistance = Math.max(0, i.fogNear), o.fog.farDistance = Math.max(i.fogNear + .1, i.fogFar), o.fog.maxOpacity = Z(i.fogMaxOpacity, 0, 1), o.fog.fogColor.setColorByHEX(i.fogColorHex)), o.useHeightFog = i.useHeightFog, i.useHeightFog && o.heightFog && (o.heightFog.fogType = +(i.heightFogType === 1), o.heightFog.density = Z(i.heightFogDensity, 0, 5), o.heightFog.baseHeight = i.heightFogBaseHeight, o.heightFog.height = Math.max(.1, i.heightFogHeight), o.heightFog.nearDistance = Math.max(0, i.heightFogNear), o.heightFog.farDistance = Math.max(i.heightFogNear + .1, i.heightFogFar), o.heightFog.maxOpacity = Z(i.heightFogMaxOpacity, 0, 1), o.heightFog.fogColor.setColorByHEX(i.heightFogColorHex)), o.useLensFlare = i.useLensFlare, i.useLensFlare && o.lensFlare && (o.lensFlare.intensity = Z(i.lensFlareIntensity, 0, 10), o.lensFlare.threshold = Z(i.lensFlareThreshold, .1, 20), o.lensFlare.ghostCount = Math.round(Z(i.lensFlareGhostCount, 0, 12)), o.lensFlare.ghostSpacing = Z(i.lensFlareGhostSpacing, .05, 1), o.lensFlare.ghostIntensity = Z(i.lensFlareGhostIntensity, 0, 5), o.lensFlare.haloRadius = Z(i.lensFlareHaloRadius, .1, .9), o.lensFlare.haloThickness = Z(i.lensFlareHaloThickness, .02, .5), o.lensFlare.haloIntensity = Z(i.lensFlareHaloIntensity, 0, 5), o.lensFlare.chromaticAberration = Z(i.lensFlareChromaticAberration, 0, .1), o.lensFlare.bladeCount = Math.round(Z(i.lensFlareBladeCount, 4, 12)), o.lensFlare.starburstIntensity = Z(i.lensFlareStarburstIntensity, 0, 5), o.lensFlare.anamorphicIntensity = Z(i.lensFlareAnamorphicIntensity, 0, 5), o.lensFlare.lensDirtIntensity = Z(i.lensFlareLensDirtIntensity, 0, 2), o.lensFlare.blurSize = Z(i.lensFlareBlurSize, 1, 64)), o.useLensDistortion = i.useLensDistortion, i.useLensDistortion && o.lensDistortion && (o.lensDistortion.distortion = i.lensDistortionStrength), o.useVignetting = i.useVignetting, i.useVignetting && o.vignetting && (o.vignetting.intensity = Math.max(0, i.vignettingIntensity)), o.useChromaticAberration = i.useChromaticAberration, i.useChromaticAberration && o.chromaticAberration && (o.chromaticAberration.intensity = Math.max(0, i.chromaticIntensity), o.chromaticAberration.startOffset = Z(i.chromaticStartOffset, 0, 1)), o.useFilmGrain = i.useFilmGrain, i.useFilmGrain && o.filmGrain && (o.filmGrain.filmGrainIntensity = Math.max(0, i.filmGrainIntensity), o.filmGrain.filmGrainResponse = Math.max(0, i.filmGrainResponse), o.filmGrain.filmGrainScale = Math.max(0, i.filmGrainScale), o.filmGrain.coloredGrain = Z(i.filmGrainColored, 0, 1), o.filmGrain.grainSaturation = Math.max(0, i.filmGrainSaturation));
	let l = t.postEffectManager;
	if (l && Array.isArray(i.generalEffects)) {
		l.removeAllEffect();
		for (let t = 0; t < i.generalEffects.length; t += 1) {
			let n = i.generalEffects[t];
			if (!n.enabled) continue;
			let r = kn(e, n.kind);
			r && (An(r, n), l.addEffect(r));
		}
	}
}
function Mn(e, t) {
	if (!t || !e.windManager) return;
	let n = e.windManager;
	typeof t.enabled == "boolean" && (n.enabled = t.enabled), typeof t.directionAngle == "number" && (n.directionAngle = t.directionAngle), typeof t.speed == "number" && (n.speed = Math.max(0, t.speed)), typeof t.strength == "number" && (n.strength = Math.max(0, t.strength));
}
// src/editor/core/UI2DTypes.ts
var Q = Object.freeze({
	TOP_LEFT: "topLeft",
	TOP_CENTER: "topCenter",
	TOP_RIGHT: "topRight",
	MIDDLE_LEFT: "middleLeft",
	CENTER: "center",
	MIDDLE_RIGHT: "middleRight",
	BOTTOM_LEFT: "bottomLeft",
	BOTTOM_CENTER: "bottomCenter",
	BOTTOM_RIGHT: "bottomRight"
}), Nn = Object.freeze({
	NORMAL: "NORMAL",
	MULTIPLY: "MULTIPLY",
	LIGHTEN: "LIGHTEN",
	SCREEN: "SCREEN",
	LINEAR_DODGE: "LINEAR_DODGE",
	SUBTRACT: "SUBTRACT",
	DIFFERENCE: "DIFFERENCE",
	EXCLUSION: "EXCLUSION"
}), Pn = new Set(Object.values(Q)), Fn = new Set(Object.values(Nn));
function $(e, t) {
	return typeof e == "number" && Number.isFinite(e) ? e : t;
}
function In(e, t, n, r) {
	let i = $(e, t);
	return i < n ? n : i > r ? r : i;
}
function Ln(e, t, n, r) {
	return Math.round(In(e, t, n, r));
}
function Rn(e, t, n, r) {
	let i = Math.max(0, $(t, 0)), a = Math.max(0, $(n, 0)), o = .5, s = .5, c = e.anchor;
	c === Q.TOP_LEFT ? (o = 0, s = 0) : c === Q.TOP_CENTER ? (o = .5, s = 0) : c === Q.TOP_RIGHT ? (o = 1, s = 0) : c === Q.MIDDLE_LEFT ? (o = 0, s = .5) : c === Q.CENTER ? (o = .5, s = .5) : c === Q.MIDDLE_RIGHT ? (o = 1, s = .5) : c === Q.BOTTOM_LEFT ? (o = 0, s = 1) : c === Q.BOTTOM_CENTER ? (o = .5, s = 1) : c === Q.BOTTOM_RIGHT && (o = 1, s = 1), r[0] = i * o + e.offsetX, r[1] = a * s + e.offsetY;
}
function zn() {
	return {
		anchor: Q.CENTER,
		offsetX: 0,
		offsetY: 0,
		rotation: 0,
		scaleX: 1,
		scaleY: 1,
		pivotX: 0,
		pivotY: 0
	};
}
function Bn(e) {
	let t = zn();
	return e ? {
		anchor: typeof e.anchor == "string" && Pn.has(e.anchor) ? e.anchor : t.anchor,
		offsetX: $(e.offsetX, t.offsetX),
		offsetY: $(e.offsetY, t.offsetY),
		rotation: $(e.rotation, t.rotation),
		scaleX: $(e.scaleX, t.scaleX),
		scaleY: $(e.scaleY, t.scaleY),
		pivotX: $(e.pivotX, t.pivotX),
		pivotY: $(e.pivotY, t.pivotY)
	} : t;
}
function Vn() {
	return {
		width: 160,
		height: 160,
		colorHex: "#3b82f6",
		opacity: 1,
		blendMode: Nn.NORMAL,
		textureAssetId: null,
		...A
	};
}
function Hn(e) {
	let t = Vn();
	return e ? {
		width: In(e.width, t.width, 1, 8192),
		height: In(e.height, t.height, 1, 8192),
		colorHex: I(e.colorHex ?? t.colorHex, t.colorHex),
		opacity: In(e.opacity, t.opacity, 0, 1),
		blendMode: typeof e.blendMode == "string" && Fn.has(e.blendMode) ? e.blendMode : t.blendMode,
		textureAssetId: typeof e.textureAssetId == "string" && e.textureAssetId.length > 0 ? e.textureAssetId : null,
		...j(e)
	} : t;
}
function Un() {
	return {
		textureAssetId: null,
		segmentW: 4,
		segmentH: 2,
		startIndex: 0,
		endIndex: 7,
		loop: !0,
		frameRate: 12,
		opacity: 1,
		blendMode: Nn.NORMAL,
		...A
	};
}
function Wn(e) {
	let t = Un();
	if (!e) return t;
	let n = Ln(e.segmentW, t.segmentW, 1, 32), r = Ln(e.segmentH, t.segmentH, 1, 32), i = Math.max(0, n * r - 1), a = Ln(e.startIndex, t.startIndex, 0, i), o = typeof e.endIndex == "number" && Number.isFinite(e.endIndex) ? Ln(e.endIndex, i, 0, i) : i;
	return {
		textureAssetId: typeof e.textureAssetId == "string" && e.textureAssetId.length > 0 ? e.textureAssetId : null,
		segmentW: n,
		segmentH: r,
		startIndex: a,
		endIndex: o,
		loop: e.loop === void 0 ? t.loop : !!e.loop,
		frameRate: Ln(e.frameRate, t.frameRate, 0, 240),
		opacity: In(e.opacity, t.opacity, 0, 1),
		blendMode: typeof e.blendMode == "string" && Fn.has(e.blendMode) ? e.blendMode : t.blendMode,
		...j(e)
	};
}
function Gn() {
	let { useBillboard: e, usePixelSize: t, worldSize: n, ...r } = Gt();
	return {
		...r,
		text: "UI Label",
		fontSize: 20,
		useSmoothing: !0,
		blendMode: Nn.NORMAL,
		...A
	};
}
function Kn(e) {
	let t = Gn();
	if (!e) return t;
	let { useBillboard: n, usePixelSize: r, worldSize: i, ...a } = Yt({
		...Gt(),
		...e
	});
	return {
		...a,
		useSmoothing: e.useSmoothing === void 0 ? t.useSmoothing : !!e.useSmoothing,
		blendMode: typeof e.blendMode == "string" && Fn.has(e.blendMode) ? e.blendMode : t.blendMode,
		...j(e)
	};
}
// src/runtime/RuntimeUI2DFactory.ts
var qn = /* @__PURE__ */ new Float32Array(2);
function Jn(e) {
	return e.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\r?\n/g, "<br/>");
}
function Yn(e) {
	return Array.isArray(e) ? `${e[0]}px ${e[1]}px ${e[2]}px ${e[3]}px` : `${e}px`;
}
function Xn(t) {
	t.material && (t.material.transparent = !1), t.depthStencilState && (t.depthStencilState.depthWriteEnabled = !1, t.depthStencilState.depthCompare = e.GPU_COMPARE_FUNCTION.ALWAYS);
}
function Zn(e, t) {
	e.text = Jn(t.text), e.fontFamily = t.fontFamily, e.fontSize = t.fontSize, e.fontWeight = t.fontWeight, e.fontStyle = t.fontStyle, e.color = t.color;
	let n = Math.max(0, Math.min(1, t.backgroundOpacity));
	if (n <= 0 || t.background === "transparent") e.background = "transparent";
	else {
		let r = t.background.replace("#", ""), i = parseInt(r.slice(0, 2), 16) || 0, a = parseInt(r.slice(2, 4), 16) || 0, o = parseInt(r.slice(4, 6), 16) || 0;
		e.background = n >= .999 ? t.background : `rgba(${i}, ${a}, ${o}, ${n.toFixed(2)})`;
	}
	e.border = t.borderWidth > 0 ? `${t.borderWidth}px solid ${t.borderColor}` : "", e.padding = t.padding, e.borderRadius = Yn(t.borderRadius), e.textAlign = t.textAlign, e.letterSpacing = t.letterSpacing, e.lineHeight = t.lineHeight, e.useSmoothing = t.useSmoothing, e.blendMode = t.blendMode, st(e.material, t, null);
}
function Qn(t, n, r, i) {
	if (!Array.isArray(n) || n.length === 0) return null;
	let a = new e.Display.Scene();
	a.useBackgroundColor = !1;
	let o = new e.Display.View2D(t, a);
	t.addView(o);
	let s = t.htmlCanvas, c = () => {
		let e = s?.getBoundingClientRect();
		return {
			w: e && e.width > 0 ? e.width : window.innerWidth || 1280,
			h: e && e.height > 0 ? e.height : window.innerHeight || 720
		};
	}, l = [], u = [], d = c(), f = (n, a, o) => {
		let s = Bn(n.transform2D), c = null;
		if (n.nodeKind === z.GROUP_2D) c = new e.Display.Group2D(n.name);
		else if (n.nodeKind === z.SPRITE_2D) {
			let r = Hn(n.sprite2D), a = i.acquire(r.textureAssetId), o = a ? new e.Material.BitmapMaterial(t, a) : new e.Material.ColorMaterial(t, r.colorHex);
			o.opacity = r.opacity, st(o, r, null);
			let s = new e.Display.Sprite2D(t, o);
			s.name = n.name, s.setSize(r.width, r.height), s.blendMode = r.blendMode, Xn(s), c = s;
		} else if (n.nodeKind === z.SPRITE_SHEET_2D) {
			let r = Wn(n.spriteSheet2D), a = i.resolveUrl(r.textureAssetId) ?? gn(r.segmentW, r.segmentH), o = new e.Display.SpriteSheetInfo(t, a, r.segmentW, r.segmentH, {
				startIndex: r.startIndex,
				endIndex: r.endIndex,
				loop: r.loop,
				frameRate: r.frameRate
			}), s = new e.Display.SpriteSheet2D(t, o);
			s.name = n.name, s.material.opacity = r.opacity, st(s.material, r, null), s.blendMode = r.blendMode, Xn(s), s.play(), c = s;
		} else if (n.nodeKind === z.TEXT_FIELD_2D) {
			let r = Kn(n.textField2D), i = new e.Display.TextField2D(t, r.useSmoothing);
			i.name = n.name, Zn(i, r), Xn(i), u.push(i), c = i;
		}
		if (c && (o ? (Rn(s, d.w, d.h, qn), c.x = qn[0], c.y = qn[1], l.push({
			node: c,
			transform: s
		})) : (c.x = s.offsetX, c.y = s.offsetY), c.rotation = s.rotation, c.scaleX = s.scaleX, c.scaleY = s.scaleY, c.pivotX = s.pivotX, c.pivotY = s.pivotY, typeof n.visible == "boolean" && (c.visible = n.visible), He(a).addChild(c), r.set(n.id, c), Array.isArray(n.children))) for (let e = 0; e < n.children.length; e += 1) f(n.children[e], c, !1);
	};
	for (let e = 0; e < n.length; e += 1) f(n[e], a, !0);
	let p = null;
	return typeof ResizeObserver == "function" && s && l.length > 0 && (p = new ResizeObserver(() => {
		let e = c();
		for (let t = 0; t < l.length; t += 1) {
			let n = l[t];
			Rn(n.transform, e.w, e.h, qn), n.node.x = qn[0], n.node.y = qn[1];
		}
	}), p.observe(s)), {
		view2D: o,
		scene2D: a,
		dispose() {
			p &&= (p.disconnect(), null);
			for (let e = 0; e < u.length; e += 1) u[e].destroy();
			u.length = 0, l.length = 0, t.removeView(o);
		}
	};
}
// src/runtime/loadRedGPUScene.ts
var $n = new TextDecoder("utf-8");
function er(e, t) {
	return e.assets?.gltfModels?.[t]?.name ?? e.assets?.textures?.[t]?.name ?? e.assets?.hdrEnvironments?.[t]?.name;
}
function tr(e) {
	return e.byteLength >= 4 && e[0] === 80 && e[1] === 75 && e[2] === 3 && e[3] === 4;
}
async function nr(e, t) {
	let n = /* @__PURE__ */ new Map(), r = /* @__PURE__ */ new Map(), i = [];
	if (typeof e == "object" && !(e instanceof URL) && !(e instanceof Blob)) return rr(e, t, n), {
		sceneData: e,
		assetUrlMap: n,
		assetBufferMap: r,
		objectUrls: i
	};
	let a;
	if (e instanceof Blob) a = await e.arrayBuffer();
	else {
		let t = await fetch(e);
		if (!t.ok) throw Error(`Failed to fetch RedGPU scene (${t.status} ${t.statusText})`);
		a = await t.arrayBuffer();
	}
	let o = new Uint8Array(a);
	if (tr(o)) {
		let e = await C("scene.redgpu", a), t = e.files.find((e) => (e.relativePath ?? e.name) === "scene.redgpu.json");
		if (!t) throw Error("Invalid .redgpu package: missing scene.redgpu.json");
		let o = JSON.parse($n.decode(t.buffer)), s = e.files.find((e) => (e.relativePath ?? e.name) === "manifest.json");
		if (s) {
			let t = JSON.parse($n.decode(s.buffer)), a = /* @__PURE__ */ new Map();
			for (let t = 0; t < e.files.length; t += 1) {
				let n = e.files[t];
				a.set(n.relativePath ?? n.name, n.buffer);
			}
			let c = t.assets ?? [];
			for (let e = 0; e < c.length; e += 1) {
				let t = c[e], s = a.get(t.path);
				if (!s) continue;
				r.set(t.assetId, s);
				let l = URL.createObjectURL(new Blob([s], { type: t.mimeType || "application/octet-stream" }));
				i.push(l);
				let u = we(new Uint8Array(s)) || Ce(t.path || er(o, t.assetId), t.mimeType);
				n.set(t.assetId, Ee(l, u));
			}
		}
		return {
			sceneData: o,
			assetUrlMap: n,
			assetBufferMap: r,
			objectUrls: i
		};
	}
	let s = JSON.parse($n.decode(o));
	return rr(s, t, n), {
		sceneData: s,
		assetUrlMap: n,
		assetBufferMap: r,
		objectUrls: i
	};
}
function rr(e, t, n) {
	if (!t) return;
	let r = t.endsWith("/") ? t : `${t}/`, i = [
		e.assets?.textures,
		e.assets?.gltfModels,
		e.assets?.hdrEnvironments
	];
	for (let e = 0; e < i.length; e += 1) {
		let t = i[e];
		if (t) for (let [e, i] of Object.entries(t)) {
			let t = i.name.replace(/[<>:"/\\|?*\u0000-\u001f\s]+/g, "_").slice(0, 80), a = t.length > 0 ? t : "asset.bin";
			n.set(e, `${r}${e}_${a}`);
		}
	}
}
async function ir(t, n, r, i, a, o) {
	let s = i.environment;
	if (s && r.toneMappingManager && (s.toneMappingMode && (r.toneMappingManager.mode = s.toneMappingMode), typeof s.toneMappingContrast == "number" && (r.toneMappingManager.contrast = s.toneMappingContrast), typeof s.toneMappingBrightness == "number" && (r.toneMappingManager.brightness = s.toneMappingBrightness)), s && n.lightManager) {
		let t = s.useAmbientLight ?? !0, r = t ? s.ambientLux ?? .35 : 0, i = +!!t, a = s.ambientColorHex ?? "#ffffff";
		if (n.lightManager.ambientLight) n.lightManager.ambientLight.color.setColorByHEX(a), n.lightManager.ambientLight.lux = r, n.lightManager.ambientLight.intensityMultiplier = i;
		else {
			let t = new e.Light.AmbientLight(a, r);
			t.intensityMultiplier = i, n.lightManager.ambientLight = t;
		}
	}
	let l = n.shadowManager?.directionalShadowManager;
	s && l && (typeof s.shadowBias == "number" && (l.bias = s.shadowBias), typeof s.shadowStrength == "number" && (l.strength = s.shadowStrength), typeof s.shadowMapSize == "number" && (l.shadowDepthTextureSize = s.shadowMapSize), typeof s.shadowCascadeCount == "number" && (l.cascadeCount = s.shadowCascadeCount), typeof s.shadowMaxDistance == "number" && (l.maxShadowDistance = s.shadowMaxDistance)), t.backgroundColor = new e.Color.ColorRGBA(0, 0, 0, 0);
	let u = s?.useCustomBackground && s.backgroundHex ? s.backgroundHex : "#11151d";
	n.backgroundColor.setColorByHEX(u), n.useBackgroundColor = !0;
	let d = i.environmentAssetId;
	if (d) {
		let n = o.get(d) ?? null;
		if (!n) {
			let e = a.get(d);
			if (e) try {
				let t = await fetch(e);
				t.ok && (n = await t.arrayBuffer());
			} catch (e) {
				console.error("[RedGPU Runtime] Failed to fetch HDR environment:", e);
			}
		}
		if (n) {
			let i = c(n);
			if (i) {
				let n = new e.Resource.IBL(t, i);
				typeof s?.iblLuminance == "number" && (n.luminance = s.iblLuminance), typeof s?.iblIntensity == "number" && (n.intensityMultiplier = s.iblIntensity), r.ibl = n;
				let a = s?.skyMode ?? oe.SKYBOX, o = s?.showSkybox ?? !0;
				if (a === oe.SKYBOX && o) {
					let i = new e.Display.SkyBox(t, n.environmentTexture);
					typeof s?.skyboxLuminance == "number" && (i.luminance = s.skyboxLuminance), typeof s?.skyboxBlur == "number" && (i.blur = s.skyboxBlur), typeof s?.skyboxOpacity == "number" && (i.opacity = s.skyboxOpacity), typeof s?.skyboxIntensity == "number" && (i.intensityMultiplier = s.skyboxIntensity), r.skybox = i;
				}
			}
		}
	}
	let f = null;
	if (s?.skyMode === oe.ATMOSPHERE) {
		let n = new e.Display.SkyAtmosphere(t);
		typeof s.cloudCoverage == "number" && (n.cloudCoverage = s.cloudCoverage), typeof s.cloudDensity == "number" && (n.cloudDensity = s.cloudDensity), typeof s.cloudHeight == "number" && (n.cloudHeight = s.cloudHeight), typeof s.cloudTimeMultiplier == "number" && (n.cloudTimeMultiplier = s.cloudTimeMultiplier), typeof s.sunSize == "number" && (n.sunSize = s.sunSize), typeof s.sunLimbDarkening == "number" && (n.sunLimbDarkening = s.sunLimbDarkening), typeof s.mieAnisotropy == "number" && (n.mieAnisotropy = s.mieAnisotropy), typeof s.multiScatteringFactor == "number" && (n.multiScatteringFactor = s.multiScatteringFactor), typeof s.aerialPerspectiveDistanceScale == "number" && (n.aerialPerspectiveDistanceScale = s.aerialPerspectiveDistanceScale), typeof s.aerialPerspectiveStartDepth == "number" && (n.aerialPerspectiveStartDepth = s.aerialPerspectiveStartDepth), r.skyAtmosphere = n, f = n;
	}
	return f;
}
async function ar(t, n, r) {
	let { sceneData: i, assetUrlMap: a, assetBufferMap: o, objectUrls: s } = await nr(n, r?.assetBaseUrl);
	if (r?.assetUrlOverrides) for (let [e, t] of Object.entries(r.assetUrlOverrides)) {
		let n = er(i, e);
		if (t.startsWith("data:") && typeof URL.createObjectURL == "function") {
			let r = Te(t);
			if (r) {
				o.set(e, r.buffer);
				let t = URL.createObjectURL(r.blob);
				s.push(t);
				let i = we(r.bytes) || Ce(n, r.mimeType);
				a.set(e, Ee(t, i));
				continue;
			}
		}
		let r = Ce(n);
		a.set(e, t.startsWith("blob:") ? Ee(t, r) : t);
	}
	let c = r?.view?.scene ?? new e.Display.Scene(), l = r?.view;
	if (!l) {
		let n = new e.Camera.OrbitController(t);
		n.distance = 12, n.tilt = -28, n.pan = 35, l = new e.Display.View3D(t, c, n);
		let r = l.rawCamera;
		r && (r.fieldOfView = 60, r.nearClipping = .02, r.farClipping = 2500), t.addView(l);
	}
	let u = new _n(t, a), d = /* @__PURE__ */ new Map(), f = /* @__PURE__ */ new Map(), p = null, m = !1, { firstCamera: h, cameraNodeIds: g, shaderMaterials: _, disposables: v } = On(t, c, i, d, a, u, () => {
		if (!m) {
			for (let [e, t] of d.entries()) f.has(e) || f.set(e, t);
			p?.rebindNodes();
		}
	});
	if (!r?.view && h) {
		let e = l.rawCamera;
		e && (typeof h.camera.fov == "number" && (e.fieldOfView = h.camera.fov), typeof h.camera.near == "number" && (e.nearClipping = h.camera.near), typeof h.camera.far == "number" && (e.farClipping = h.camera.far));
	}
	let y = await ir(t, c, l, i, a, o);
	jn(t, l, i.postEffect), Mn(c, i.wind);
	let b = i.ui2d && i.ui2d.length > 0 ? Qn(t, i.ui2d, d, u) : null;
	for (let [e, t] of d.entries()) f.set(e, t);
	if (l.rawCamera) for (let e = 0; e < g.length; e += 1) f.set(g[e], l.rawCamera);
	let x = new xe(i.animations ?? [], f, i.activeAnimationId, _);
	return p = x, (r?.autoPlayAnimation ?? !0) && x.clips.length > 0 && x.play(), {
		scene: c,
		view: l,
		...b ? { view2D: b.view2D } : {},
		sceneData: i,
		nodesById: d,
		animation: x,
		dispose() {
			if (!m) {
				m = !0, x.dispose(), b?.dispose();
				for (let e = 0; e < v.length; e += 1) v[e].destroy();
				v.length = 0, u.dispose(), y && y.destroy();
				for (let e = 0; e < s.length; e += 1) URL.revokeObjectURL(s[e]);
				s.length = 0;
			}
		}
	};
}
export { xe as RuntimeAnimationPlayer, ar as loadRedGPUScene };
