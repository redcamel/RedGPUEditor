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
// src/editor/core/ShaderTypes.ts
var l = Object.freeze({
	PLASMA_WAVE: "plasmaWave",
	FRESNEL_RIM: "fresnelRim",
	GRID_HOLOGRAM: "gridHologram"
}), u = Object.freeze({
	plasmaWave: {
		id: l.PLASMA_WAVE,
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
		id: l.FRESNEL_RIM,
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
		id: l.GRID_HOLOGRAM,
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
function d(e = l.PLASMA_WAVE, t = !1) {
	let n = u[e];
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
// src/editor/core/numberClampUtils.ts
function f(e, t) {
	return typeof e == "number" && Number.isFinite(e) ? e : t;
}
function p(e, t, n, r) {
	let i = f(e, t);
	return i < n ? n : i > r ? r : i;
}
function m(e, t, n) {
	let r = f(e, t);
	return r < n ? n : r;
}
function h(e, t, n, r) {
	return Math.round(p(e, t, n, r));
}
// src/editor/core/LookDevTypes.ts
var g = Object.freeze({
	BACK: "back",
	FRONT: "front",
	NONE: "none"
}), _ = Object.freeze({
	transparent: !1,
	castShadow: !0,
	receiveShadow: !0,
	cullMode: g.BACK,
	ignoreFrustumCulling: !1
}), v = Object.freeze({
	LINEAR: "linear",
	KHRONOS_PBR_NEUTRAL: "khronosPBRNeutral",
	ACES_FILMIC_HILL: "ACESFilmicHill",
	ACES_FILMIC_NARKOWICZ: "ACESFilmicNarkowicz"
}), y = "__none__";
function b(e) {
	return e === y;
}
var x = [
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
], S = new Set(x), C = Object.freeze({
	useTint: !1,
	tintHex: "#ff0000",
	tintAlpha: 1,
	tintBlendMode: "MULTIPLY"
});
function w(e) {
	if (!e) return { ...C };
	let t = e.tintAlpha, n = typeof t == "number" && Number.isFinite(t) ? Math.max(0, Math.min(1, t)) : C.tintAlpha;
	return {
		useTint: e.useTint === void 0 ? C.useTint : !!e.useTint,
		tintHex: M(e.tintHex ?? C.tintHex, C.tintHex),
		tintAlpha: n,
		tintBlendMode: typeof e.tintBlendMode == "string" && S.has(e.tintBlendMode) ? e.tintBlendMode : C.tintBlendMode
	};
}
var T = Object.freeze({
	CLAMP_TO_EDGE: "clamp-to-edge",
	REPEAT: "repeat",
	MIRROR_REPEAT: "mirror-repeat"
}), E = Object.freeze({
	LINEAR: "linear",
	NEAREST: "nearest"
}), D = Object.freeze({
	BASE_COLOR: "baseColor",
	NORMAL: "normal",
	EMISSIVE: "emissive",
	SPECULAR: "specular",
	SPECULAR_COLOR: "specularColor"
}), O = Object.freeze({
	addressModeU: T.CLAMP_TO_EDGE,
	addressModeV: T.CLAMP_TO_EDGE,
	filter: E.LINEAR,
	mipmapFilter: E.LINEAR,
	maxAnisotropy: 1
}), k = Object.freeze({
	PBR: "pbr",
	PHONG: "phong",
	COLOR: "color",
	BITMAP: "bitmap",
	SHADER: "shader"
});
function A(e) {
	return e === k.PHONG || e === k.COLOR || e === k.BITMAP || e === k.SHADER ? e : k.PBR;
}
var j = Object.freeze({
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
function M(e, t = "#ffffff") {
	let n = typeof e == "string" ? e.trim() : "", r = n.startsWith("#") ? n.slice(1) : n;
	return /^[0-9a-fA-F]{6}$/.test(r) ? `#${r.toLowerCase()}` : /^[0-9a-fA-F]{3}$/.test(r) ? `#${r[0] + r[0]}${r[1] + r[1]}${r[2] + r[2]}`.toLowerCase() : t;
}
function N(e) {
	let t = Math.round(Math.max(0, Math.min(1, e)) * 255);
	return Math.max(0, Math.min(255, t));
}
function ee(e) {
	return `#${N(e[0] ?? 1).toString(16).padStart(2, "0")}${N(e[1] ?? 1).toString(16).padStart(2, "0")}${N(e[2] ?? 1).toString(16).padStart(2, "0")}`;
}
function P(e) {
	let t = Math.max(0, Math.min(1, e));
	return t <= .0031308 ? t * 12.92 : 1.055 * t ** (1 / 2.4) - .055;
}
function F(e) {
	return ee([
		P(e[0] ?? 1),
		P(e[1] ?? 1),
		P(e[2] ?? 1)
	]);
}
function I(e = "#5b8def", t = k.PBR) {
	return {
		materialType: A(t),
		shininess: 32,
		baseColorHex: M(e, "#5b8def"),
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
function te(e, t) {
	return e === "directionalLight" ? {
		kind: e,
		colorHex: M(t ?? "#ffffff", "#ffffff"),
		intensity: 1e5,
		radius: 10,
		innerCutoff: 15,
		outerCutoff: 30,
		elevation: 50,
		azimuth: 35,
		enableDebugger: !0
	} : e === "spotLight" ? {
		kind: e,
		colorHex: M(t ?? "#ffffff", "#ffffff"),
		intensity: 1500,
		radius: 15,
		innerCutoff: 18,
		outerCutoff: 32,
		elevation: 45,
		azimuth: 0,
		enableDebugger: !0
	} : {
		kind: "pointLight",
		colorHex: M(t ?? "#fff4cc", "#fff4cc"),
		intensity: 1200,
		radius: 10,
		innerCutoff: 15,
		outerCutoff: 30,
		elevation: 45,
		azimuth: 0,
		enableDebugger: !0
	};
}
function ne(e, t) {
	return e === 512 || e === 1024 || e === 2048 || e === 4096 ? e : t;
}
function re() {
	return {
		skyMode: j.SKYBOX,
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
		toneMappingMode: v.ACES_FILMIC_HILL,
		toneMappingContrast: 1,
		toneMappingBrightness: 0,
		useAmbientLight: !1,
		ambientColorHex: "#add8e6",
		ambientLux: 50,
		shadowBias: 15e-5,
		shadowStrength: 1,
		shadowMapSize: 2048,
		shadowCascadeCount: 4,
		shadowMaxDistance: 200
	};
}
Object.freeze(re());
function ie(e) {
	let t = re(), n = e.skyMode === j.SOLID || e.skyMode === j.SKYBOX || e.skyMode === j.ATMOSPHERE ? e.skyMode : void 0, r;
	r = e.useSkyAtmosphere === !0 && (!n || n === t.skyMode) ? j.ATMOSPHERE : n || t.skyMode;
	let i = r === j.ATMOSPHERE;
	return {
		...t,
		...e,
		skyMode: r,
		useSkyAtmosphere: i,
		useCustomBackground: !!(e.useCustomBackground ?? t.useCustomBackground),
		backgroundHex: M(e.backgroundHex ?? t.backgroundHex, t.backgroundHex),
		showSkybox: e.showSkybox !== !1,
		iblLuminance: p(e.iblLuminance, t.iblLuminance, 0, 5e5),
		iblIntensity: p(e.iblIntensity, t.iblIntensity, 0, 20),
		skyboxLuminance: p(e.skyboxLuminance, t.skyboxLuminance, 0, 5e5),
		skyboxBlur: p(e.skyboxBlur, t.skyboxBlur, 0, 1),
		skyboxOpacity: p(e.skyboxOpacity, t.skyboxOpacity, 0, 1),
		skyboxIntensity: p(e.skyboxIntensity, t.skyboxIntensity, 0, 20),
		cloudCoverage: p(e.cloudCoverage, t.cloudCoverage, 0, 1),
		cloudDensity: p(e.cloudDensity, t.cloudDensity, 0, 1),
		cloudHeight: p(e.cloudHeight, t.cloudHeight, .1, 20),
		cloudTimeMultiplier: p(e.cloudTimeMultiplier, t.cloudTimeMultiplier, -50, 50),
		sunSize: p(e.sunSize, t.sunSize, .01, 10),
		sunLimbDarkening: p(e.sunLimbDarkening, t.sunLimbDarkening, 0, 10),
		mieAnisotropy: p(e.mieAnisotropy, t.mieAnisotropy, 0, .999),
		multiScatteringFactor: p(e.multiScatteringFactor, t.multiScatteringFactor, 0, 10),
		aerialPerspectiveDistanceScale: p(e.aerialPerspectiveDistanceScale, t.aerialPerspectiveDistanceScale, 1, 1e3),
		aerialPerspectiveStartDepth: p(e.aerialPerspectiveStartDepth, t.aerialPerspectiveStartDepth, 0, 100),
		useAmbientLight: e.useAmbientLight === !0,
		ambientColorHex: M(e.ambientColorHex ?? t.ambientColorHex, t.ambientColorHex),
		ambientLux: p(e.ambientLux, t.ambientLux, 0, 1e5),
		shadowBias: p(e.shadowBias, t.shadowBias, 0, 1),
		shadowStrength: p(e.shadowStrength, t.shadowStrength, 0, 1),
		shadowMapSize: ne(e.shadowMapSize, t.shadowMapSize),
		shadowCascadeCount: Math.round(p(e.shadowCascadeCount, t.shadowCascadeCount, 1, 4)),
		shadowMaxDistance: p(e.shadowMaxDistance, t.shadowMaxDistance, 1, 1e3)
	};
}
// src/runtime/appliers/LightAndEnvApplier.ts
function ae(e, t, n) {
	if (t.color.setColorByHEX(n.colorHex), e === "directionalLight") {
		let e = t;
		e.lux = n.intensity, e.elevation = n.elevation, e.azimuth = n.azimuth;
	} else if (e === "pointLight") {
		let e = t;
		e.lumen = n.intensity, e.radius = n.radius;
	} else {
		let e = t;
		e.lumen = n.intensity, e.radius = n.radius, e.innerCutoff = n.innerCutoff, e.outerCutoff = Math.max(n.innerCutoff, n.outerCutoff);
	}
}
function oe(e, t) {
	e.toneMappingManager && (e.toneMappingManager.mode = t.toneMappingMode, e.toneMappingManager.contrast = t.toneMappingContrast, e.toneMappingManager.brightness = t.toneMappingBrightness);
}
function se(t, n) {
	if (!t.lightManager) return;
	let r = n.useAmbientLight ? n.ambientLux : 0, i = +!!n.useAmbientLight;
	if (t.lightManager.ambientLight) t.lightManager.ambientLight.color.setColorByHEX(n.ambientColorHex), t.lightManager.ambientLight.lux = r, t.lightManager.ambientLight.intensityMultiplier = i;
	else {
		let a = new e.Light.AmbientLight(n.ambientColorHex, r);
		a.intensityMultiplier = i, t.lightManager.ambientLight = a;
	}
}
function ce(e, t) {
	let n = e.shadowManager?.directionalShadowManager;
	n && (n.bias = t.shadowBias, n.strength = t.shadowStrength, n.shadowDepthTextureSize !== t.shadowMapSize && (n.shadowDepthTextureSize = t.shadowMapSize), n.cascadeCount !== t.shadowCascadeCount && (n.cascadeCount = t.shadowCascadeCount), n.maxShadowDistance !== t.shadowMaxDistance && (n.maxShadowDistance = t.shadowMaxDistance));
}
function le(e, t) {
	e.luminance = t.skyboxLuminance, e.blur = t.skyboxBlur, e.opacity = t.skyboxOpacity, e.intensityMultiplier = t.skyboxIntensity;
}
function ue(e, t) {
	e.cloudCoverage = t.cloudCoverage, e.cloudDensity = t.cloudDensity, e.cloudHeight = t.cloudHeight, e.cloudTimeMultiplier = t.cloudTimeMultiplier, e.sunSize = t.sunSize, e.sunLimbDarkening = t.sunLimbDarkening, e.mieAnisotropy = t.mieAnisotropy, e.multiScatteringFactor = t.multiScatteringFactor, e.aerialPerspectiveDistanceScale = t.aerialPerspectiveDistanceScale, e.aerialPerspectiveStartDepth = t.aerialPerspectiveStartDepth;
}
function de(e, t) {
	if (!t || !e.windManager) return;
	let n = e.windManager;
	typeof t.enabled == "boolean" && (n.enabled = t.enabled), typeof t.directionAngle == "number" && (n.directionAngle = t.directionAngle), typeof t.speed == "number" && (n.speed = Math.max(0, t.speed)), typeof t.strength == "number" && (n.strength = Math.max(0, t.strength));
}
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
var L = Object.freeze({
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
	[L.POS_X]: {
		label: "Position X",
		shortLabel: "Pos X",
		channelColor: "#f87171",
		group: "Transform"
	},
	[L.POS_Y]: {
		label: "Position Y",
		shortLabel: "Pos Y",
		channelColor: "#4ade80",
		group: "Transform"
	},
	[L.POS_Z]: {
		label: "Position Z",
		shortLabel: "Pos Z",
		channelColor: "#60a5fa",
		group: "Transform"
	},
	[L.ROT_X]: {
		label: "Rotation X",
		shortLabel: "Rot X",
		channelColor: "#f87171",
		group: "Transform"
	},
	[L.ROT_Y]: {
		label: "Rotation Y",
		shortLabel: "Rot Y",
		channelColor: "#4ade80",
		group: "Transform"
	},
	[L.ROT_Z]: {
		label: "Rotation Z",
		shortLabel: "Rot Z",
		channelColor: "#60a5fa",
		group: "Transform"
	},
	[L.SCALE_X]: {
		label: "Scale X",
		shortLabel: "Scale X",
		channelColor: "#f87171",
		group: "Transform"
	},
	[L.SCALE_Y]: {
		label: "Scale Y",
		shortLabel: "Scale Y",
		channelColor: "#4ade80",
		group: "Transform"
	},
	[L.SCALE_Z]: {
		label: "Scale Z",
		shortLabel: "Scale Z",
		channelColor: "#60a5fa",
		group: "Transform"
	},
	[L.MAT_OPACITY]: {
		label: "Material Opacity",
		shortLabel: "Opacity",
		channelColor: "#c084fc",
		group: "Material"
	},
	[L.MAT_ROUGHNESS]: {
		label: "Material Roughness",
		shortLabel: "Roughness",
		channelColor: "#a78bfa",
		group: "Material"
	},
	[L.MAT_METALLIC]: {
		label: "Material Metallic",
		shortLabel: "Metallic",
		channelColor: "#818cf8",
		group: "Material"
	},
	[L.MAT_EMISSIVE_STRENGTH]: {
		label: "Emissive Strength",
		shortLabel: "Emissive",
		channelColor: "#f472b6",
		group: "Material"
	},
	[L.LIGHT_INTENSITY]: {
		label: "Light Intensity",
		shortLabel: "Intensity",
		channelColor: "#fbbf24",
		group: "Light"
	},
	[L.LIGHT_ELEVATION]: {
		label: "Sun Elevation",
		shortLabel: "Elevation",
		channelColor: "#f59e0b",
		group: "Light"
	},
	[L.LIGHT_AZIMUTH]: {
		label: "Sun Azimuth",
		shortLabel: "Azimuth",
		channelColor: "#fcd34d",
		group: "Light"
	},
	[L.CAMERA_FOV]: {
		label: "Camera FOV",
		shortLabel: "FOV",
		channelColor: "#38bdf8",
		group: "Camera"
	},
	[L.UI2D_X]: {
		label: "2D Position X",
		shortLabel: "2D X",
		channelColor: "#f87171",
		group: "UI 2D"
	},
	[L.UI2D_Y]: {
		label: "2D Position Y",
		shortLabel: "2D Y",
		channelColor: "#4ade80",
		group: "UI 2D"
	},
	[L.UI2D_ROT]: {
		label: "2D Rotation",
		shortLabel: "2D Rot",
		channelColor: "#60a5fa",
		group: "UI 2D"
	},
	[L.UI2D_SCALE_X]: {
		label: "2D Scale X",
		shortLabel: "2D Sx",
		channelColor: "#f87171",
		group: "UI 2D"
	},
	[L.UI2D_SCALE_Y]: {
		label: "2D Scale Y",
		shortLabel: "2D Sy",
		channelColor: "#4ade80",
		group: "UI 2D"
	},
	[L.UI2D_OPACITY]: {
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
function be(e) {
	throw Error(`Unhandled AnimationPropertyPath in RuntimeAnimationPlayer: ${String(e)}`);
}
function xe(e, t, n) {
	switch (t) {
		case L.POS_X:
			e.x = n;
			return;
		case L.POS_Y:
			e.y = n;
			return;
		case L.POS_Z:
			e.z = n;
			return;
		case L.ROT_X:
			e.rotationX = n;
			return;
		case L.ROT_Y:
			e.rotationY = n;
			return;
		case L.ROT_Z:
			e.rotationZ = n;
			return;
		case L.SCALE_X:
			e.scaleX = n;
			return;
		case L.SCALE_Y:
			e.scaleY = n;
			return;
		case L.SCALE_Z:
			e.scaleZ = n;
			return;
		case L.MAT_OPACITY:
			if (e.material) {
				let t = Math.max(0, Math.min(1, n));
				e.material.opacity = t, t < .999 && e.material.transparent === !1 && (e.material.transparent = !0);
			}
			return;
		case L.MAT_ROUGHNESS:
			if (e.material) {
				let t = Math.max(0, Math.min(1, n));
				"roughnessFactor" in e.material ? e.material.roughnessFactor = t : e.material.roughness = t;
			}
			return;
		case L.MAT_METALLIC:
			if (e.material) {
				let t = Math.max(0, Math.min(1, n));
				"metallicFactor" in e.material ? e.material.metallicFactor = t : e.material.metallic = t;
			}
			return;
		case L.MAT_EMISSIVE_STRENGTH:
			e.material && (e.material.emissiveStrength = Math.max(0, n));
			return;
		case L.LIGHT_INTENSITY: {
			let t = Math.max(0, n);
			"lux" in e ? e.lux = t : "lumen" in e ? e.lumen = t : e.intensity = t;
			return;
		}
		case L.LIGHT_ELEVATION: {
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
		case L.LIGHT_AZIMUTH: {
			if ("azimuth" in e) {
				e.azimuth = n;
				return;
			}
			let t = n * ye, r = typeof e.y == "number" ? e.y : 5, i = Math.hypot(e.x ?? 5, e.z ?? 5) || 5;
			e.x = Math.cos(t) * i, e.z = Math.sin(t) * i, e.y = r;
			return;
		}
		case L.CAMERA_FOV:
			e.fieldOfView = Math.max(10, Math.min(140, n));
			return;
		case L.UI2D_X:
			e.x = n;
			return;
		case L.UI2D_Y:
			e.y = n;
			return;
		case L.UI2D_ROT:
			"rotationZ" in e ? e.rotationZ = n : e.rotation = n;
			return;
		case L.UI2D_SCALE_X:
			e.scaleX = n;
			return;
		case L.UI2D_SCALE_Y:
			e.scaleY = n;
			return;
		case L.UI2D_OPACITY: {
			let t = Math.max(0, Math.min(1, n));
			e.material && typeof e.material.opacity == "number" ? e.material.opacity = t : e.opacity = t;
			return;
		}
		default:
			be(t);
			return;
	}
}
var Se = class {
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
			xe(r.target, r.track.property, i);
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
}, Ce = Object.freeze({
	"model/gltf-binary": "glb",
	"model/gltf+json": "gltf",
	"image/png": "png",
	"image/jpeg": "jpg",
	"image/webp": "webp",
	"image/ktx2": "ktx2",
	"image/vnd.radiance": "hdr"
});
function we(e, t) {
	if (e) {
		let t = e.split("?")[0].split("#")[0], n = t.lastIndexOf("/"), r = n >= 0 ? t.slice(n + 1) : t, i = r.lastIndexOf(".");
		if (i >= 0 && i < r.length - 1) return r.slice(i + 1).toLowerCase();
	}
	if (t) {
		let e = t.split(";")[0].trim().toLowerCase();
		if (Ce[e]) return Ce[e];
	}
	return "";
}
function Te(e) {
	return e.byteLength >= 4 && e[0] === 103 && e[1] === 108 && e[2] === 84 && e[3] === 70 ? "glb" : "";
}
function Ee(e) {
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
function De(e, t) {
	if (!t) return e;
	let n = e.lastIndexOf("/"), r = n >= 0 ? e.slice(n + 1) : e, i = r.lastIndexOf(".");
	return (i >= 0 ? r.slice(i + 1).toLowerCase() : "") === t ? e : `${e}#.${t}`;
}
function Oe(e) {
	let t = e.replace(/[<>:"/\\|?*\u0000-\u001f\s]+/g, "_").slice(0, 80);
	return t.length > 0 ? t : "asset.bin";
}
function ke(e, t) {
	let n = e.lastIndexOf("/"), r = n >= 0 ? e.slice(n + 1) : e, i = r.lastIndexOf("."), a = i >= 0 ? r.slice(i + 1).toLowerCase() : "";
	return a === "glb" || a === "gltf" ? e : `${e}#.${(t ?? "").toLowerCase().endsWith(".gltf") ? "gltf" : "glb"}`;
}
// src/editor/core/PrimitiveTypes.ts
var R = Object.freeze({
	BOX: "box",
	SPHERE: "sphere",
	PLANE: "plane",
	GROUND: "ground",
	CYLINDER: "cylinder",
	CONE: "cone",
	CAPSULE: "capsule",
	TORUS: "torus",
	ROUNDED_BOX: "roundedBox"
}), z = Object.freeze({
	BOX: "box",
	SPHERE: "sphere",
	PLANE: "plane",
	GROUND: "ground",
	CYLINDER: "cylinder",
	CONE: "cone",
	CAPSULE: "capsule",
	TORUS: "torus",
	ROUNDED_BOX: "roundedBox",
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
}), new Set(Object.values(R));
// src/editor/core/ParticleTypes.ts
var Ae = Object.freeze({
	ADDITIVE: "additive",
	ALPHA: "alpha",
	PREMULTIPLIED: "premultiplied"
}), je = Object.freeze({
	BILLBOARD: "billboard",
	STRETCHED_BILLBOARD: "stretchedBillboard",
	MESH: "mesh"
}), Me = Object.freeze({
	WORLD: "world",
	LOCAL: "local"
}), Ne = Object.freeze({
	POINT: "point",
	BOX: "box",
	SPHERE: "sphere",
	HEMISPHERE: "hemisphere",
	CONE: "cone",
	CIRCLE: "circle",
	CYLINDER: "cylinder",
	MESH: "mesh"
}), Pe = Object.freeze({
	NONE: "none",
	PLANE: "plane"
}), B = Object.freeze({
	BOX: "box",
	SPHERE: "sphere",
	CYLINDER: "cylinder",
	TORUS: "torus"
}), V = Object.freeze({
	SOFT_GLOW: "softGlow",
	SMOKE_PUFF: "smokePuff",
	SPARK_CORE: "sparkCore",
	DROPLET: "droplet",
	SNOWFLAKE: "snowflake",
	RING_GLOW: "ringGlow"
}), Fe = new Set(Object.values(Ae)), Ie = new Set(Object.values(je)), Le = new Set(Object.values(Me)), Re = new Set(Object.values(Ne)), ze = new Set(Object.values(Pe)), Be = new Set(Object.values(B)), Ve = new Set(Object.values(V));
function He(e) {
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
			time: p(r.time, 0, 0, 1),
			color: [
				p(r.color[0], 1, 0, 1),
				p(r.color[1], 1, 0, 1),
				p(r.color[2], 1, 0, 1),
				p(r.color[3], 1, 0, 1)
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
function Ue() {
	return {
		maxParticles: 2e3,
		simulationSpace: Me.WORLD,
		renderMode: je.BILLBOARD,
		meshPrimitive: B.BOX,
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
		builtinTexture: V.SOFT_GLOW,
		blendMode: Ae.ADDITIVE,
		softParticleDistance: 0,
		rate: 120,
		duration: 5,
		loop: !0,
		shapeType: Ne.POINT,
		boxWidth: 4,
		boxHeight: 4,
		boxDepth: 4,
		radius: 2,
		innerRadius: 0,
		angle: 25,
		height: 3,
		emitFromShell: !1,
		randomizeDirection: 0,
		shapeMeshPrimitive: B.SPHERE,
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
		collisionMode: Pe.NONE,
		collisionPlaneY: 0,
		collisionBounce: .5,
		collisionFriction: .2,
		collisionLifeLoss: 0
	};
}
function We(e) {
	let t = Ue(), n = m(e.lifetimeMin ?? t.lifetimeMin, t.lifetimeMin, .001), r = Math.max(n, m(e.lifetimeMax ?? t.lifetimeMax, t.lifetimeMax, .001)), i = f(e.speedMin ?? t.speedMin, t.speedMin), a = Math.max(i, f(e.speedMax ?? t.speedMax, t.speedMax)), o = m(e.startSizeMin ?? t.startSizeMin, t.startSizeMin, 0), s = Math.max(o, m(e.startSizeMax ?? t.startSizeMax, t.startSizeMax, 0)), c = m(e.endSizeMin ?? t.endSizeMin, t.endSizeMin, 0), l = Math.max(c, m(e.endSizeMax ?? t.endSizeMax, t.endSizeMax, 0)), u = f(e.startRotationMin ?? t.startRotationMin, t.startRotationMin), d = Math.max(u, f(e.startRotationMax ?? t.startRotationMax, t.startRotationMax)), h = f(e.angularVelocityMin ?? t.angularVelocityMin, t.angularVelocityMin), g = Math.max(h, f(e.angularVelocityMax ?? t.angularVelocityMax, t.angularVelocityMax)), _ = m(e.radius ?? t.radius, t.radius, 0);
	return {
		maxParticles: Math.round(p(e.maxParticles ?? t.maxParticles, t.maxParticles, 1, 5e5)),
		simulationSpace: typeof e.simulationSpace == "string" && Le.has(e.simulationSpace) ? e.simulationSpace : t.simulationSpace,
		renderMode: typeof e.renderMode == "string" && Ie.has(e.renderMode) ? e.renderMode : t.renderMode,
		meshPrimitive: typeof e.meshPrimitive == "string" && Be.has(e.meshPrimitive) ? e.meshPrimitive : t.meshPrimitive,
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
		angularVelocityMin: h,
		angularVelocityMax: g,
		startAlpha: p(e.startAlpha ?? t.startAlpha, t.startAlpha, 0, 1),
		endAlpha: p(e.endAlpha ?? t.endAlpha, t.endAlpha, 0, 1),
		stretchLengthScale: m(e.stretchLengthScale ?? t.stretchLengthScale, t.stretchLengthScale, 0),
		stretchSpeedScale: m(e.stretchSpeedScale ?? t.stretchSpeedScale, t.stretchSpeedScale, 0),
		gravityX: f(e.gravityX ?? t.gravityX, t.gravityX),
		gravityY: f(e.gravityY ?? t.gravityY, t.gravityY),
		gravityZ: f(e.gravityZ ?? t.gravityZ, t.gravityZ),
		drag: m(e.drag ?? t.drag, t.drag, 0),
		textureAssetId: typeof e.textureAssetId == "string" && e.textureAssetId.length > 0 ? e.textureAssetId : null,
		builtinTexture: typeof e.builtinTexture == "string" && Ve.has(e.builtinTexture) ? e.builtinTexture : t.builtinTexture,
		blendMode: typeof e.blendMode == "string" && Fe.has(e.blendMode) ? e.blendMode : t.blendMode,
		softParticleDistance: m(e.softParticleDistance ?? t.softParticleDistance, t.softParticleDistance, 0),
		rate: m(e.rate ?? t.rate, t.rate, 0),
		duration: m(e.duration ?? t.duration, t.duration, .001),
		loop: e.loop === void 0 ? t.loop : !!e.loop,
		shapeType: typeof e.shapeType == "string" && Re.has(e.shapeType) ? e.shapeType : t.shapeType,
		boxWidth: m(e.boxWidth ?? t.boxWidth, t.boxWidth, 0),
		boxHeight: m(e.boxHeight ?? t.boxHeight, t.boxHeight, 0),
		boxDepth: m(e.boxDepth ?? t.boxDepth, t.boxDepth, 0),
		radius: _,
		innerRadius: p(e.innerRadius ?? t.innerRadius, t.innerRadius, 0, _),
		angle: p(e.angle ?? t.angle, t.angle, 0, 89),
		height: m(e.height ?? t.height, t.height, 0),
		emitFromShell: e.emitFromShell === void 0 ? t.emitFromShell : !!e.emitFromShell,
		randomizeDirection: p(e.randomizeDirection ?? t.randomizeDirection, t.randomizeDirection, 0, 1),
		shapeMeshPrimitive: typeof e.shapeMeshPrimitive == "string" && Be.has(e.shapeMeshPrimitive) ? e.shapeMeshPrimitive : t.shapeMeshPrimitive,
		colorOverLifetimeEnabled: e.colorOverLifetimeEnabled === void 0 ? t.colorOverLifetimeEnabled : !!e.colorOverLifetimeEnabled,
		colorStops: He(e.colorStops),
		flipbookColumns: Math.round(p(e.flipbookColumns ?? t.flipbookColumns, t.flipbookColumns, 1, 64)),
		flipbookRows: Math.round(p(e.flipbookRows ?? t.flipbookRows, t.flipbookRows, 1, 64)),
		flipbookCycles: m(e.flipbookCycles ?? t.flipbookCycles, t.flipbookCycles, .01),
		flipbookUseFrameBlend: e.flipbookUseFrameBlend === void 0 ? t.flipbookUseFrameBlend : !!e.flipbookUseFrameBlend,
		curlNoiseStrength: m(e.curlNoiseStrength ?? t.curlNoiseStrength, t.curlNoiseStrength, 0),
		curlNoiseFrequency: m(e.curlNoiseFrequency ?? t.curlNoiseFrequency, t.curlNoiseFrequency, .001),
		curlNoiseScrollSpeed: f(e.curlNoiseScrollSpeed ?? t.curlNoiseScrollSpeed, t.curlNoiseScrollSpeed),
		useWind: e.useWind === void 0 ? t.useWind : !!e.useWind,
		windMultiplier: m(e.windMultiplier ?? t.windMultiplier, t.windMultiplier, 0),
		collisionMode: typeof e.collisionMode == "string" && ze.has(e.collisionMode) ? e.collisionMode : t.collisionMode,
		collisionPlaneY: f(e.collisionPlaneY ?? t.collisionPlaneY, t.collisionPlaneY),
		collisionBounce: p(e.collisionBounce ?? t.collisionBounce, t.collisionBounce, 0, 1),
		collisionFriction: p(e.collisionFriction ?? t.collisionFriction, t.collisionFriction, 0, 1),
		collisionLifeLoss: p(e.collisionLifeLoss ?? t.collisionLifeLoss, t.collisionLifeLoss, 0, 1)
	};
}
// src/runtime/appliers/PrimitiveGeometryFactory.ts
var Ge = /* @__PURE__ */ new WeakMap();
function Ke(t, n, r) {
	if (r === z.GROUND || n === R.GROUND) return new e.Primitive.Ground(t, 10, 10, 1, 1);
	switch (n) {
		case R.SPHERE: return new e.Primitive.Sphere(t, .75, 24, 16);
		case R.PLANE: return new e.Primitive.Plane(t, 2, 2);
		case R.CYLINDER: return new e.Primitive.Cylinder(t, .5, .5, 1, 24, 1);
		case R.CONE: return new e.Primitive.Cone(t, .5, 1, 24, 1, !0);
		case R.CAPSULE: return new e.Primitive.Capsule(t, .35, .8, 24, 1, 10);
		case R.TORUS: return new e.Primitive.Torus(t, .5, .18, 24, 16);
		case R.ROUNDED_BOX: return new e.Primitive.RoundedBox(t, 1, 1, 1, 1, 1, 1, .1, 4);
		case R.BOX:
		default: return new e.Primitive.Box(t, 1, 1, 1);
	}
}
function qe(t, n) {
	let r = Ge.get(t);
	r || (r = /* @__PURE__ */ new Map(), Ge.set(t, r));
	let i = r.get(n);
	if (i) return i;
	let a;
	return a = n === B.SPHERE ? new e.Primitive.Sphere(t, .5, 16, 12) : n === B.CYLINDER ? new e.Primitive.Cylinder(t, .35, .35, .8, 14, 1) : n === B.TORUS ? new e.Primitive.Torus(t, .45, .16, 14, 10) : new e.Primitive.Box(t, .7, .7, .7), r.set(n, a), a;
}
// src/editor/core/GltfHierarchyUtils.ts
var Je = "::gltf::";
function Ye(e, t) {
	return `${e}${Je}${t}`;
}
function Xe(e) {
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
// src/editor/core/ShaderUniformUtils.ts
var Ze = /\buniforms\.([A-Za-z_][A-Za-z0-9_]*)\b/g;
function Qe(e) {
	let t = /* @__PURE__ */ new Set(), n = [], r = null;
	for (Ze.lastIndex = 0; (r = Ze.exec(e)) !== null;) {
		let e = r[1];
		e !== "opacity" && !t.has(e) && (t.add(e), n.push(e));
	}
	return n;
}
function $e(e, t) {
	let n = {}, r = /* @__PURE__ */ new Set();
	for (let t = 0; t < e.length; t += 1) {
		let i = e[t], a = i.name.trim();
		a && a !== "opacity" && (i.kind === "texture" ? r.add(a) : Array.isArray(i.value) ? n[a] = [...i.value] : typeof i.value == "number" && (n[a] = i.value));
	}
	let i = Qe(t);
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
var H = Object.freeze({
	ADJUSTMENTS: "adjustments",
	BLUR: "blur",
	FILTER: "filter"
}), U = Object.freeze({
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
}), W = Object.freeze({
	NORMAL: "normal",
	SHARPEN: "sharpen",
	BLUR: "blur",
	EDGE: "edge",
	EMBOSS: "emboss"
}), et = [
	{
		kind: U.BRIGHTNESS_CONTRAST,
		label: "Brightness / Contrast",
		category: H.ADJUSTMENTS,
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
		kind: U.COLOR_BALANCE,
		label: "Color Balance",
		category: H.ADJUSTMENTS,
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
		kind: U.COLOR_TEMPERATURE_TINT,
		label: "Color Temp & Tint",
		category: H.ADJUSTMENTS,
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
		kind: U.GRAYSCALE,
		label: "Grayscale",
		category: H.ADJUSTMENTS,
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
		kind: U.HUE_SATURATION,
		label: "Hue / Saturation",
		category: H.ADJUSTMENTS,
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
		kind: U.INVERT,
		label: "Invert",
		category: H.ADJUSTMENTS,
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
		kind: U.THRESHOLD,
		label: "Threshold",
		category: H.ADJUSTMENTS,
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
		kind: U.VIBRANCE,
		label: "Vibrance",
		category: H.ADJUSTMENTS,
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
		kind: U.BLUR,
		label: "Blur (Box)",
		category: H.BLUR,
		params: []
	},
	{
		kind: U.GAUSSIAN_BLUR,
		label: "Gaussian Blur",
		category: H.BLUR,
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
		kind: U.BLUR_X,
		label: "Blur X",
		category: H.BLUR,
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
		kind: U.BLUR_Y,
		label: "Blur Y",
		category: H.BLUR,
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
		kind: U.DIRECTIONAL_BLUR,
		label: "Directional Blur",
		category: H.BLUR,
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
		kind: U.RADIAL_BLUR,
		label: "Radial Blur",
		category: H.BLUR,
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
		kind: U.ZOOM_BLUR,
		label: "Zoom Blur",
		category: H.BLUR,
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
		kind: U.SHARPEN,
		label: "Sharpen",
		category: H.FILTER,
		params: []
	},
	{
		kind: U.CONVOLUTION,
		label: "Convolution",
		category: H.FILTER,
		params: [{
			key: "preset",
			label: "Kernel",
			control: "select",
			defaultValue: W.EDGE,
			options: [
				{
					value: W.EDGE,
					label: "Edge"
				},
				{
					value: W.SHARPEN,
					label: "Sharpen"
				},
				{
					value: W.BLUR,
					label: "Blur"
				},
				{
					value: W.EMBOSS,
					label: "Emboss"
				},
				{
					value: W.NORMAL,
					label: "Normal (Identity)"
				}
			]
		}]
	}
];
new Map(et.map((e) => [e.kind, e]));
// src/editor/core/RenderDiagnosticsTypes.ts
var tt = Object.freeze({
	NONE: "none",
	MSAA: "msaa",
	FXAA: "fxaa",
	TAA: "taa"
}), nt = Object.freeze({
	AVERAGE: 0,
	CENTER_WEIGHTED: 1,
	SPOT: 2
}), rt = Object.freeze({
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
function it() {
	return {
		aaMode: tt.MSAA,
		useAutoExposure: !0,
		autoExposureCompensation: 0,
		autoExposureMeteringMode: nt.CENTER_WEIGHTED,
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
		fogType: rt.EXPONENTIAL,
		fogDensity: .03,
		fogNear: 5,
		fogFar: 40,
		fogMaxOpacity: 1,
		fogColorHex: "#c8d2ff",
		useHeightFog: !1,
		heightFogType: rt.EXPONENTIAL,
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
	let e = it();
	return Object.freeze(e.generalEffects), Object.freeze(e);
})();
// src/editor/viewport/redgpuInternalTypes.ts
function at(e) {
	return e;
}
function ot(e, t) {
	e.emissiveStrength = t;
}
function st(e) {
	return e;
}
function ct(e) {
	return e;
}
function lt(e) {
	return e;
}
// src/editor/viewport/material/ViewportSamplerBridge.ts
var ut = new Set(Object.values(T)), dt = new Set(Object.values(E)), ft = [
	[D.BASE_COLOR, "baseColorTextureSampler"],
	[D.NORMAL, "normalTextureSampler"],
	[D.EMISSIVE, "emissiveTextureSampler"],
	[D.SPECULAR, "KHR_specularTextureSampler"],
	[D.SPECULAR_COLOR, "KHR_specularColorTextureSampler"]
];
function pt(e) {
	return {
		addressModeU: typeof e?.addressModeU == "string" && ut.has(e.addressModeU) ? e.addressModeU : O.addressModeU,
		addressModeV: typeof e?.addressModeV == "string" && ut.has(e.addressModeV) ? e.addressModeV : O.addressModeV,
		filter: typeof e?.magFilter == "string" && dt.has(e.magFilter) ? e.magFilter : O.filter,
		mipmapFilter: typeof e?.mipmapFilter == "string" && dt.has(e.mipmapFilter) ? e.mipmapFilter : O.mipmapFilter,
		maxAnisotropy: typeof e?.maxAnisotropy == "number" && Number.isFinite(e.maxAnisotropy) ? Math.max(1, Math.min(16, Math.round(e.maxAnisotropy))) : O.maxAnisotropy
	};
}
function mt(e, t) {
	return e.addressModeU === t.addressModeU && e.addressModeV === t.addressModeV && e.filter === t.filter && e.mipmapFilter === t.mipmapFilter && e.maxAnisotropy === t.maxAnisotropy;
}
function ht(e, t) {
	let n = ut.has(t.addressModeU) ? t.addressModeU : T.CLAMP_TO_EDGE, r = ut.has(t.addressModeV) ? t.addressModeV : T.CLAMP_TO_EDGE, i = dt.has(t.filter) ? t.filter : E.LINEAR, a = dt.has(t.mipmapFilter) ? t.mipmapFilter : E.LINEAR, o = i === E.LINEAR && a === E.LINEAR ? Math.max(1, Math.min(16, Math.round(t.maxAnisotropy))) : 1;
	o === 1 && e.maxAnisotropy !== 1 && (e.maxAnisotropy = 1), e.addressModeU !== n && (e.addressModeU = n), e.addressModeV !== r && (e.addressModeV = r), e.magFilter !== i && (e.magFilter = i), e.minFilter !== i && (e.minFilter = i), e.mipmapFilter !== a && (e.mipmapFilter = a), o > 1 && e.maxAnisotropy !== o && (e.maxAnisotropy = o);
}
function gt(e) {
	let t = lt(e), n;
	for (let e = 0; e < ft.length; e += 1) {
		let [r, i] = ft[e], a = t[i];
		if (!a) continue;
		let o = pt(a);
		mt(o, O) || (n ||= {}, n[r] = o);
	}
	return n;
}
function _t(t, n, r) {
	if (r && n.samplerOverrides === r.samplerOverrides) return;
	let i = lt(t), a = i.redGPUContext;
	for (let t = 0; t < ft.length; t += 1) {
		let [r, o] = ft[t], s = n.samplerOverrides?.[r];
		if (s) {
			let t = i[o];
			if (!t) {
				if (!a) continue;
				t = lt(new e.Resource.Sampler(a)), i[o] = t;
			}
			ht(t, s);
		} else i[o] && ht(i[o], O);
	}
}
// src/editor/viewport/material/ViewportMaterialExtractor.ts
function vt(e) {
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
var yt = new Set(x);
function bt(e, t) {
	let n = typeof e.tint?.hex == "string" ? M(e.tint.hex, t.tintHex) : typeof e.tint?.r == "number" && typeof e.tint?.g == "number" && typeof e.tint?.b == "number" ? ee([
		e.tint.r / 255,
		e.tint.g / 255,
		e.tint.b / 255
	]) : t.tintHex, r = typeof e.tint?.a == "number" && Number.isFinite(e.tint.a) ? Math.max(0, Math.min(1, e.tint.a)) : t.tintAlpha, i = typeof e.tintBlendMode == "string" && yt.has(e.tintBlendMode) ? e.tintBlendMode : t.tintBlendMode;
	return {
		useTint: typeof e.useTint == "boolean" ? e.useTint : t.useTint,
		tintHex: n,
		tintAlpha: r,
		tintBlendMode: i
	};
}
function xt(e, t) {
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
		attenuationColorHex: Array.isArray(e.KHR_attenuationColor) && e.KHR_attenuationColor.length >= 3 ? F(e.KHR_attenuationColor) : t.attenuationColorHex,
		dispersion: typeof e.KHR_dispersion == "number" && Number.isFinite(e.KHR_dispersion) ? Math.max(0, e.KHR_dispersion) : t.dispersion,
		useDiffuseTransmission: !!e.useKHR_materials_diffuse_transmission,
		diffuseTransmissionFactor: typeof e.KHR_diffuseTransmissionFactor == "number" ? e.KHR_diffuseTransmissionFactor : t.diffuseTransmissionFactor,
		diffuseTransmissionColorHex: Array.isArray(e.KHR_diffuseTransmissionColorFactor) && e.KHR_diffuseTransmissionColorFactor.length >= 3 ? F(e.KHR_diffuseTransmissionColorFactor) : t.diffuseTransmissionColorHex,
		useSheen: !!e.useKHR_materials_sheen,
		sheenColorHex: Array.isArray(e.KHR_sheenColorFactor) && e.KHR_sheenColorFactor.length >= 3 ? F(e.KHR_sheenColorFactor) : t.sheenColorHex,
		sheenRoughnessFactor: typeof e.KHR_sheenRoughnessFactor == "number" ? e.KHR_sheenRoughnessFactor : t.sheenRoughnessFactor,
		useIridescence: !!e.useKHR_materials_iridescence,
		iridescenceFactor: typeof e.KHR_iridescenceFactor == "number" ? e.KHR_iridescenceFactor : t.iridescenceFactor,
		iridescenceIor: typeof e.KHR_iridescenceIor == "number" ? e.KHR_iridescenceIor : t.iridescenceIor,
		iridescenceThicknessMin: typeof e.KHR_iridescenceThicknessMinimum == "number" ? e.KHR_iridescenceThicknessMinimum : t.iridescenceThicknessMin,
		iridescenceThicknessMax: typeof e.KHR_iridescenceThicknessMaximum == "number" ? e.KHR_iridescenceThicknessMaximum : t.iridescenceThicknessMax,
		useSpecular: !!e.useKHR_materials_specular,
		specularFactor: typeof e.KHR_specularFactor == "number" ? e.KHR_specularFactor : t.specularFactor,
		specularColorHex: Array.isArray(e.KHR_specularColorFactor) && e.KHR_specularColorFactor.length >= 3 ? F(e.KHR_specularColorFactor) : t.specularColorHex,
		useAnisotropy: !!e.useKHR_materials_anisotropy,
		anisotropyStrength: typeof e.KHR_anisotropyStrength == "number" ? e.KHR_anisotropyStrength : t.anisotropyStrength,
		anisotropyRotation: typeof e.KHR_anisotropyRotation == "number" ? e.KHR_anisotropyRotation : t.anisotropyRotation
	};
}
function St(e) {
	let t = I("#ffffff"), n = lt(e), r = Array.isArray(n.baseColorFactor) && n.baseColorFactor.length >= 3 ? F(n.baseColorFactor) : t.baseColorHex, i = typeof n.opacity == "number" && Number.isFinite(n.opacity) ? Math.max(0, Math.min(1, n.opacity)) : Array.isArray(n.baseColorFactor) && typeof n.baseColorFactor[3] == "number" ? Math.max(0, Math.min(1, n.baseColorFactor[3])) : t.opacity, a = gt(e), o = typeof e.name == "string" ? e.name.trim() : "";
	return {
		...t,
		...o ? { materialName: o } : {},
		baseColorHex: r,
		opacity: i,
		metallicFactor: typeof n.metallicFactor == "number" ? n.metallicFactor : t.metallicFactor,
		roughnessFactor: typeof n.roughnessFactor == "number" ? n.roughnessFactor : t.roughnessFactor,
		emissiveHex: Array.isArray(n.emissiveFactor) && n.emissiveFactor.length >= 3 ? F(n.emissiveFactor) : t.emissiveHex,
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
		...bt(n, t),
		...xt(n, t)
	};
}
// src/editor/viewport/material/ViewportMaterialBridge.ts
var Ct = null, wt = "/textures/default_bitmap_uv.png", Tt = /* @__PURE__ */ new WeakMap();
function G(e, t, n) {
	e && (n && t.useTint === n.useTint || (e.useTint = t.useTint), e.tint && (!n || t.tintHex !== n.tintHex || t.tintAlpha !== n.tintAlpha) && (e.tint.setColorByHEX(t.tintHex), e.tint.a = Math.max(0, Math.min(1, t.tintAlpha))), n && t.tintBlendMode === n.tintBlendMode || (e.tintBlendMode = t.tintBlendMode));
}
function Et(t) {
	let n = Tt.get(t);
	return n || (n = new e.Resource.BitmapTexture(t, wt), Tt.set(t, n)), n;
}
function K(t, n = "#ffffff") {
	Ct ||= new e.Color.ColorRGB(), Ct.setColorByHEX(M(t, n));
	let r = Ct.rgbNormalLinear;
	return [
		r[0],
		r[1],
		r[2]
	];
}
function Dt(e, t, n, r, i, a) {
	let o = t.use2PathRender || t.useTransmission || i, s = n ? n.use2PathRender || n.useTransmission || a : !o;
	if (!n || t.baseColorHex !== n.baseColorHex) {
		let n = K(t.baseColorHex);
		e.baseColorFactor = [
			n[0],
			n[1],
			n[2],
			1
		];
	}
	n && t.opacity === n.opacity || (e.opacity = t.opacity);
	let c = r || t.opacity < .999 || t.alphaBlend === 2 || i, l = n ? r || n.opacity < .999 || n.alphaBlend === 2 || a : !c;
	n && c === l || (e.transparent = c), n && t.metallicFactor === n.metallicFactor || (e.metallicFactor = t.metallicFactor), n && t.roughnessFactor === n.roughnessFactor || (e.roughnessFactor = t.roughnessFactor), n && t.emissiveHex === n.emissiveHex || (e.emissiveFactor = K(t.emissiveHex, "#000000")), n && t.emissiveStrength === n.emissiveStrength || ot(e, t.emissiveStrength), n && t.normalScale === n.normalScale || (e.normalScale = t.normalScale), n && t.occlusionStrength === n.occlusionStrength || (e.occlusionStrength = t.occlusionStrength), n && t.doubleSided === n.doubleSided || (e.doubleSided = t.doubleSided), n && t.unlit === n.unlit || (e.useKHR_materials_unlit = t.unlit), n && t.ior === n.ior || (e.KHR_materials_ior = t.ior), n && t.textureOffsetU === n.textureOffsetU && t.textureOffsetV === n.textureOffsetV || (e.textureOffset = [t.textureOffsetU, t.textureOffsetV]), n && t.textureScaleU === n.textureScaleU && t.textureScaleV === n.textureScaleV || (e.textureScale = [t.textureScaleU, t.textureScaleV]), n && t.alphaBlend === n.alphaBlend || (e.alphaBlend = t.alphaBlend), n && t.useCutOff === n.useCutOff || (e.useCutOff = t.useCutOff), n && t.cutOff === n.cutOff || (e.cutOff = t.cutOff), n && o === s || (e.use2PathRender = o, e.dirtyPipeline = !0), n && t.useVertexColor === n.useVertexColor || (e.useVertexColor = t.useVertexColor), n && t.useTint === n.useTint || (e.useTint = t.useTint), e.tint && (!n || t.tintHex !== n.tintHex || t.tintAlpha !== n.tintAlpha) && (e.tint.setColorByHEX(M(t.tintHex, "#ff0000")), e.tint.a = t.tintAlpha), n && t.tintBlendMode === n.tintBlendMode || (e.tintBlendMode = t.tintBlendMode);
}
function Ot(e, t, n, r, i) {
	n && t.useClearcoat === n.useClearcoat || (e.useKHR_materials_clearcoat = t.useClearcoat), n && t.useClearcoat === n.useClearcoat && t.clearcoatFactor === n.clearcoatFactor || (e.KHR_clearcoatFactor = t.useClearcoat ? t.clearcoatFactor : 0), n && t.clearcoatRoughnessFactor === n.clearcoatRoughnessFactor || (e.KHR_clearcoatRoughnessFactor = t.clearcoatRoughnessFactor), n && t.clearcoatNormalScale === n.clearcoatNormalScale || (e.KHR_clearcoatNormalScale = t.clearcoatNormalScale), n && t.useTransmission === n.useTransmission || (e.useKHR_materials_transmission = t.useTransmission), n && t.useTransmission === n.useTransmission && t.transmissionFactor === n.transmissionFactor || (e.KHR_transmissionFactor = t.useTransmission ? t.transmissionFactor : 0), n && r === i || (e.useKHR_materials_volume = r), n && r === i && t.thicknessFactor === n.thicknessFactor || (e.KHR_thicknessFactor = r ? t.thicknessFactor : 0), n && t.attenuationDistance === n.attenuationDistance || (e.KHR_attenuationDistance = t.attenuationDistance), n && t.attenuationColorHex === n.attenuationColorHex || (e.KHR_attenuationColor = K(t.attenuationColorHex)), n && r === i && t.dispersion === n.dispersion || (e.KHR_dispersion = r ? t.dispersion : 0), n && t.useDiffuseTransmission === n.useDiffuseTransmission || (e.useKHR_materials_diffuse_transmission = t.useDiffuseTransmission), n && t.useDiffuseTransmission === n.useDiffuseTransmission && t.diffuseTransmissionFactor === n.diffuseTransmissionFactor || (e.KHR_diffuseTransmissionFactor = t.useDiffuseTransmission ? t.diffuseTransmissionFactor : 0), n && t.diffuseTransmissionColorHex === n.diffuseTransmissionColorHex || (e.KHR_diffuseTransmissionColorFactor = K(t.diffuseTransmissionColorHex)), n && t.useSheen === n.useSheen || (e.useKHR_materials_sheen = t.useSheen), n && t.sheenColorHex === n.sheenColorHex || (e.KHR_sheenColorFactor = K(t.sheenColorHex, "#000000")), n && t.sheenRoughnessFactor === n.sheenRoughnessFactor || (e.KHR_sheenRoughnessFactor = t.sheenRoughnessFactor), n && t.useIridescence === n.useIridescence || (e.useKHR_materials_iridescence = t.useIridescence), n && t.useIridescence === n.useIridescence && t.iridescenceFactor === n.iridescenceFactor || (e.KHR_iridescenceFactor = t.useIridescence ? t.iridescenceFactor : 0), n && t.iridescenceIor === n.iridescenceIor || (e.KHR_iridescenceIor = t.iridescenceIor), n && t.iridescenceThicknessMin === n.iridescenceThicknessMin || (e.KHR_iridescenceThicknessMinimum = t.iridescenceThicknessMin), n && t.iridescenceThicknessMin === n.iridescenceThicknessMin && t.iridescenceThicknessMax === n.iridescenceThicknessMax || (e.KHR_iridescenceThicknessMaximum = Math.max(t.iridescenceThicknessMin, t.iridescenceThicknessMax)), n && t.useSpecular === n.useSpecular || (e.useKHR_materials_specular = t.useSpecular), n && t.specularFactor === n.specularFactor || (e.KHR_specularFactor = t.specularFactor), n && t.specularColorHex === n.specularColorHex || (e.KHR_specularColorFactor = K(t.specularColorHex)), n && t.useAnisotropy === n.useAnisotropy || (e.useKHR_materials_anisotropy = t.useAnisotropy), n && t.useAnisotropy === n.useAnisotropy && t.anisotropyStrength === n.anisotropyStrength || (e.KHR_anisotropyStrength = t.useAnisotropy ? t.anisotropyStrength : 0), n && t.anisotropyRotation === n.anisotropyRotation || (e.KHR_anisotropyRotation = t.anisotropyRotation);
}
function kt(e, t, n, r, i) {
	let a = (e, t) => ct(b(e) ? null : r(e) ?? t ?? null);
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
function At(t, n, r) {
	let i = n ?? d(l.PLASMA_WAVE, !0), a = (n) => {
		let i = $e(n.uniforms, n.fragmentBody), a = {}, o = !1;
		for (let e = 0; e < n.uniforms.length; e += 1) {
			let i = n.uniforms[e];
			if (i.kind !== "texture") continue;
			let s = i.name.trim();
			if (!s) continue;
			let c = typeof i.value == "string" ? i.value : null;
			a[s] = r ? r(c) ?? Et(t) : Et(t), o = !0;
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
		return a(d(l.PLASMA_WAVE, !0));
	}
}
function jt(e) {
	throw Error(`Unhandled MaterialType: ${String(e)}`);
}
function Mt(t, n, r = "#5b8def", i, a) {
	switch (n) {
		case k.PBR: return new e.Material.PBRMaterial(t);
		case k.PHONG: return new e.Material.PhongMaterial(t, M(r, "#60a5fa"));
		case k.COLOR: return new e.Material.ColorMaterial(t, M(r, "#f59e0b"));
		case k.BITMAP: return new e.Material.BitmapMaterial(t);
		case k.SHADER: return At(t, i, a);
		default: return jt(n);
	}
}
function Nt(e, t, n, r) {
	r && t.opacity === r.opacity || (e.opacity = t.opacity);
	let i = n || t.opacity < .999 || t.alphaBlend === 2;
	r && e.transparent === i || (e.transparent = i), r && t.useTint === r.useTint || (e.useTint = t.useTint), t.useTint && e.tint && (!r || !r.useTint || t.tintHex !== r.tintHex || t.tintAlpha !== r.tintAlpha) && (e.tint.setColorByHEX(M(t.tintHex, "#ff0000")), e.tint.a = Math.max(0, Math.min(1, t.tintAlpha))), r && t.tintBlendMode === r.tintBlendMode || (e.tintBlendMode = t.tintBlendMode);
}
function Pt(e, t) {
	e && t && (e.addressModeU = t.addressModeU, e.addressModeV = t.addressModeV, e.minFilter = t.filter, e.magFilter = t.filter, e.mipmapFilter = t.mipmapFilter, e.maxAnisotropy = t.maxAnisotropy);
}
function Ft(t, n, r, i, a = !1, o) {
	let s = n.materialName?.trim();
	if (s && (t.name = s), t instanceof e.Material.ShaderMaterial) {
		let e = n.customShader;
		if (e) {
			for (let n = 0; n < e.uniforms.length; n += 1) {
				let i = e.uniforms[n], a = i.name.trim();
				if (a && a !== "opacity") {
					if (i.kind === "texture") {
						let e = r(typeof i.value == "string" ? i.value : null) ?? Et(t.redGPUContext);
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
		It(t, n, r, i, a, o);
		return;
	}
	let c = o ?? null, l = (e, t) => b(e) ? null : e ? r(e) : t ?? null;
	Nt(t, n, a, c), t instanceof e.Material.ColorMaterial ? c && n.baseColorHex === c.baseColorHex || t.color.setColorByHEX(M(n.baseColorHex, "#f59e0b")) : t instanceof e.Material.BitmapMaterial ? (c && n.baseColorTextureId === c.baseColorTextureId || (t.diffuseTexture = l(n.baseColorTextureId, i?.baseColorTexture) ?? Et(t.redGPUContext)), c && n.textureOffsetU === c.textureOffsetU && n.textureOffsetV === c.textureOffsetV || (t.textureOffset = [n.textureOffsetU, n.textureOffsetV]), c && n.textureScaleU === c.textureScaleU && n.textureScaleV === c.textureScaleV || (t.textureScale = [n.textureScaleU, n.textureScaleV]), c && n.samplerOverrides?.baseColor === c.samplerOverrides?.baseColor || Pt(t.diffuseTextureSampler, n.samplerOverrides?.baseColor)) : t instanceof e.Material.PhongMaterial && (c && n.baseColorHex === c.baseColorHex || t.color.setColorByHEX(M(n.baseColorHex, "#60a5fa")), c && n.shininess === c.shininess || (t.shininess = Math.max(1, Math.min(256, n.shininess))), c && n.specularColorHex === c.specularColorHex || t.specularColor.setColorByHEX(M(n.specularColorHex, "#ffffff")), c && n.specularFactor === c.specularFactor || (t.specularStrength = Math.max(0, n.specularFactor)), c && n.emissiveHex === c.emissiveHex || t.emissiveColor.setColorByHEX(M(n.emissiveHex, "#000000")), c && n.emissiveStrength === c.emissiveStrength || (t.emissiveStrength = Math.max(0, n.emissiveStrength)), c && n.normalScale === c.normalScale || (t.normalScale = n.normalScale), c && n.baseColorTextureId === c.baseColorTextureId || (t.diffuseTexture = l(n.baseColorTextureId, i?.baseColorTexture)), c && n.normalTextureId === c.normalTextureId || (t.normalTexture = l(n.normalTextureId, i?.normalTexture)), c && n.specularTextureId === c.specularTextureId || (t.specularTexture = l(n.specularTextureId, i?.specularTexture)), c && n.emissiveTextureId === c.emissiveTextureId || (t.emissiveTexture = l(n.emissiveTextureId, i?.emissiveTexture)), c && n.occlusionTextureId === c.occlusionTextureId || (t.aoTexture = l(n.occlusionTextureId, i?.occlusionTexture)), c && n.textureOffsetU === c.textureOffsetU && n.textureOffsetV === c.textureOffsetV || (t.textureOffset = [n.textureOffsetU, n.textureOffsetV]), c && n.textureScaleU === c.textureScaleU && n.textureScaleV === c.textureScaleV || (t.textureScale = [n.textureScaleU, n.textureScaleV]), c && n.samplerOverrides?.baseColor === c.samplerOverrides?.baseColor || Pt(t.diffuseTextureSampler, n.samplerOverrides?.baseColor), c && n.samplerOverrides?.normal === c.samplerOverrides?.normal || Pt(t.normalTextureSampler, n.samplerOverrides?.normal), c && n.samplerOverrides?.specular === c.samplerOverrides?.specular || Pt(t.specularTextureSampler, n.samplerOverrides?.specular), c && n.samplerOverrides?.emissive === c.samplerOverrides?.emissive || Pt(t.emissiveTextureSampler, n.samplerOverrides?.emissive));
}
function It(e, t, n, r, i = !1, a) {
	let o = a ?? null, s = t.useTransmission && t.useVolume, c = o ? o.useTransmission && o.useVolume : !s;
	Dt(e, t, o, i, s, c), Ot(e, t, o, s, c), kt(e, t, o, n, r), _t(e, t, o);
}
// src/runtime/RuntimeMaterialFactory.ts
function Lt(e, t, n) {
	let r = n.shared?.pbr ?? n.pbr, i = n.customShader?.enabled ? n.customShader : void 0, a = r ? {
		...r,
		...i ? {
			materialType: k.SHADER,
			customShader: i
		} : {}
	} : {
		...I(n.colorHex ?? "#c0c8d6"),
		...i ? {
			materialType: k.SHADER,
			customShader: i
		} : {}
	}, o = A(a.materialType), s = (e) => t.acquire(e) || (o === k.BITMAP || o === k.SHADER ? t.getFallbackTexture() : null), c = Mt(e, o, a.baseColorHex, a.customShader, s);
	return Ft(c, a, s, n.embeddedFallback, !!n.forceTransparent, null), c;
}
function Rt(e, t, n, r = !1) {
	typeof n == "boolean" && (e.visible = n);
	let i = at(e), a = t?.castShadow ?? _.castShadow, o = t?.receiveShadow ?? _.receiveShadow, s = t?.ignoreFrustumCulling ?? _.ignoreFrustumCulling;
	i.castShadow = a, i.receiveShadow = o, i.ignoreFrustumCulling = s, i.material && typeof t?.transparent == "boolean" && (i.material.transparent = t.transparent), i.primitiveState && (typeof t?.cullMode == "string" ? i.primitiveState.cullMode = t.cullMode : r || (i.primitiveState.cullMode = _.cullMode));
}
// src/runtime/RuntimeGltfOverrideApplier.ts
function zt(t, n) {
	let r = [t];
	for (; r.length > 0;) {
		let t = r.pop();
		if (!t || typeof t != "object") continue;
		t instanceof e.Display.Mesh && Rt(t, n, void 0, !0);
		let i = t;
		if (Array.isArray(i.children)) for (let e = 0; e < i.children.length; e += 1) {
			let t = i.children[e];
			t && typeof t == "object" && r.push(t);
		}
	}
}
function Bt(t, n, r, i, a, o, s, c, l) {
	zt(r, s);
	let u = Xe(r);
	for (let r = 0; r < u.length; r += 1) {
		let s = u[r], d = Ye(n, s.nodePath);
		o.set(d, s.node);
		let f = c?.[s.nodePath];
		if (!f) continue;
		let p = s.node;
		if (f.deleted === !0) p.parent && typeof p.parent.removeChild == "function" ? p.parent.removeChild(s.node) : p.visible = !1;
		else {
			if (f.transform) {
				let e = f.transform;
				typeof e.x == "number" && (p.x = e.x), typeof e.y == "number" && (p.y = e.y), typeof e.z == "number" && (p.z = e.z), typeof e.rotationX == "number" && (p.rotationX = e.rotationX), typeof e.rotationY == "number" && (p.rotationY = e.rotationY), typeof e.rotationZ == "number" && (p.rotationZ = e.rotationZ), typeof e.scaleX == "number" && (p.scaleX = e.scaleX), typeof e.scaleY == "number" && (p.scaleY = e.scaleY), typeof e.scaleZ == "number" && (p.scaleZ = e.scaleZ);
			}
			if (typeof f.visible == "boolean" && (p.visible = f.visible), s.node instanceof e.Display.Mesh) {
				let n = f.sharedMaterialId ? a[f.sharedMaterialId] : void 0;
				if (n || f.pbr) {
					let r = s.node.material, a = r instanceof e.Material.PBRMaterial, o = a ? vt(r) : void 0, c = a ? St(r) : I(), u = n ? { ...n.pbr } : {
						...c,
						...f.pbr
					}, d = A(u.materialType);
					if (!n && a && d === k.PBR) Ft(r, u, (e) => i.acquire(e), o, !!f.meshRenderState?.transparent, null);
					else {
						let r = Lt(t, i, {
							pbr: u,
							shared: n,
							forceTransparent: f.meshRenderState?.transparent,
							embeddedFallback: n ? void 0 : o
						});
						l && r instanceof e.Material.ShaderMaterial && l.push(r), s.node.material = r;
					}
				}
				f.meshRenderState && Rt(s.node, f.meshRenderState, f.visible, !0);
			}
		}
	}
}
// src/editor/core/RuntimeSimulationTypes.ts
function Vt(e, t, n, r) {
	let i = h(e, 1, 1, 32), a = h(t, 1, 1, 32), o = Math.max(0, i * a - 1);
	return {
		segmentW: i,
		segmentH: a,
		startIndex: h(n, 0, 0, o),
		endIndex: typeof r == "number" && Number.isFinite(r) ? h(r, 0, 0, o) : o
	};
}
function Ht() {
	return {
		textureAssetId: null,
		useBillboard: !0,
		usePixelSize: !1,
		worldSize: 1,
		pixelSize: 128,
		...C
	};
}
function Ut(e) {
	return {
		...e,
		...w(e)
	};
}
function Wt() {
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
		...C
	};
}
function Gt(e) {
	let t = Vt(e.segmentW, e.segmentH, e.startIndex, e.endIndex);
	return {
		textureAssetId: e.textureAssetId,
		segmentW: t.segmentW,
		segmentH: t.segmentH,
		startIndex: t.startIndex,
		endIndex: t.endIndex,
		loop: !!e.loop,
		frameRate: h(e.frameRate, 0, 0, 240),
		useBillboard: !!e.useBillboard,
		usePixelSize: !!e.usePixelSize,
		worldSize: e.worldSize,
		pixelSize: e.pixelSize,
		...w(e)
	};
}
function Kt() {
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
		...C
	};
}
function qt(e) {
	if (Array.isArray(e) && e.length >= 4) {
		let t = h(Number(e[0]), 0, 0, 64), n = h(Number(e[1]), 0, 0, 64), r = h(Number(e[2]), 0, 0, 64), i = h(Number(e[3]), 0, 0, 64);
		return t === n && n === r && r === i ? t : [
			t,
			n,
			r,
			i
		];
	}
	return h(typeof e == "number" ? e : 0, 0, 0, 64);
}
function Jt(e) {
	return Array.isArray(e) ? [
		e[0],
		e[1],
		e[2],
		e[3]
	] : [
		e,
		e,
		e,
		e
	];
}
function Yt(e, t) {
	let n = Jt(e), r = Jt(t);
	return n[0] === r[0] && n[1] === r[1] && n[2] === r[2] && n[3] === r[3];
}
function Xt(e) {
	if (!Array.isArray(e)) return h(e, 0, 0, 64);
	let t = h(e[0], 0, 0, 64), n = h(e[1], 0, 0, 64), r = h(e[2], 0, 0, 64), i = h(e[3], 0, 0, 64);
	return t === n && n === r && r === i ? t : `${t}px ${n}px ${r}px ${i}px`;
}
function Zt(e, t) {
	let n = h(e, 0, 0, 16);
	return n <= 0 ? "" : `${n}px solid ${typeof t == "string" && t.trim().length > 0 ? t.trim() : "#ffffff"}`;
}
function Qt(e) {
	let t = e.fontWeight === "bold" ? "bold" : "normal", n = e.fontStyle === "italic" ? "italic" : "normal", r = e.textAlign === "left" || e.textAlign === "right" ? e.textAlign : "center";
	return {
		text: typeof e.text == "string" ? e.text : "Text 3D",
		fontFamily: typeof e.fontFamily == "string" && e.fontFamily.trim().length > 0 ? e.fontFamily.trim() : "Arial",
		fontSize: h(e.fontSize, 8, 8, 256),
		fontWeight: t,
		fontStyle: n,
		color: typeof e.color == "string" && e.color.trim().length > 0 ? e.color : "#ffffff",
		background: typeof e.background == "string" && e.background.trim().length > 0 ? e.background : "#111827",
		backgroundOpacity: p(e.backgroundOpacity, 0, 0, 1),
		borderWidth: h(typeof e.borderWidth == "number" ? e.borderWidth : 0, 0, 0, 16),
		borderColor: typeof e.borderColor == "string" && e.borderColor.trim().length > 0 ? e.borderColor : "#ffffff",
		padding: h(e.padding, 0, 0, 128),
		borderRadius: qt(e.borderRadius),
		letterSpacing: p(e.letterSpacing, 0, -4, 24),
		lineHeight: p(e.lineHeight, 1.4, .8, 3),
		textAlign: r,
		useBillboard: !!e.useBillboard,
		usePixelSize: !!e.usePixelSize,
		worldSize: p(e.worldSize, 1, .01, 500),
		...w(e)
	};
}
function $t(e) {
	return e.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/\r?\n/g, "<br/>");
}
function en(e, t) {
	let n = p(t, 0, 0, 1);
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
// src/editor/core/UI2DTypes.ts
var q = Object.freeze({
	TOP_LEFT: "topLeft",
	TOP_CENTER: "topCenter",
	TOP_RIGHT: "topRight",
	MIDDLE_LEFT: "middleLeft",
	CENTER: "center",
	MIDDLE_RIGHT: "middleRight",
	BOTTOM_LEFT: "bottomLeft",
	BOTTOM_CENTER: "bottomCenter",
	BOTTOM_RIGHT: "bottomRight"
}), tn = Object.freeze({
	NORMAL: "NORMAL",
	MULTIPLY: "MULTIPLY",
	LIGHTEN: "LIGHTEN",
	SCREEN: "SCREEN",
	LINEAR_DODGE: "LINEAR_DODGE",
	SUBTRACT: "SUBTRACT",
	DIFFERENCE: "DIFFERENCE",
	EXCLUSION: "EXCLUSION"
}), nn = new Set(Object.values(q)), rn = new Set(Object.values(tn));
function an(e, t, n, r) {
	let i = Math.max(0, f(t, 0)), a = Math.max(0, f(n, 0)), o = .5, s = .5, c = e.anchor;
	c === q.TOP_LEFT ? (o = 0, s = 0) : c === q.TOP_CENTER ? (o = .5, s = 0) : c === q.TOP_RIGHT ? (o = 1, s = 0) : c === q.MIDDLE_LEFT ? (o = 0, s = .5) : c === q.CENTER ? (o = .5, s = .5) : c === q.MIDDLE_RIGHT ? (o = 1, s = .5) : c === q.BOTTOM_LEFT ? (o = 0, s = 1) : c === q.BOTTOM_CENTER ? (o = .5, s = 1) : c === q.BOTTOM_RIGHT && (o = 1, s = 1), r[0] = i * o + e.offsetX, r[1] = a * s + e.offsetY;
}
function on() {
	return {
		anchor: q.CENTER,
		offsetX: 0,
		offsetY: 0,
		rotation: 0,
		scaleX: 1,
		scaleY: 1,
		pivotX: 0,
		pivotY: 0
	};
}
function sn(e) {
	let t = on();
	return e ? {
		anchor: typeof e.anchor == "string" && nn.has(e.anchor) ? e.anchor : t.anchor,
		offsetX: f(e.offsetX, t.offsetX),
		offsetY: f(e.offsetY, t.offsetY),
		rotation: f(e.rotation, t.rotation),
		scaleX: f(e.scaleX, t.scaleX),
		scaleY: f(e.scaleY, t.scaleY),
		pivotX: f(e.pivotX, t.pivotX),
		pivotY: f(e.pivotY, t.pivotY)
	} : t;
}
function cn() {
	return {
		width: 160,
		height: 160,
		colorHex: "#3b82f6",
		opacity: 1,
		blendMode: tn.NORMAL,
		textureAssetId: null,
		...C
	};
}
function ln(e) {
	let t = cn();
	return e ? {
		width: p(e.width, t.width, 1, 8192),
		height: p(e.height, t.height, 1, 8192),
		colorHex: M(e.colorHex ?? t.colorHex, t.colorHex),
		opacity: p(e.opacity, t.opacity, 0, 1),
		blendMode: typeof e.blendMode == "string" && rn.has(e.blendMode) ? e.blendMode : t.blendMode,
		textureAssetId: typeof e.textureAssetId == "string" && e.textureAssetId.length > 0 ? e.textureAssetId : null,
		...w(e)
	} : t;
}
function un() {
	return {
		textureAssetId: null,
		segmentW: 4,
		segmentH: 2,
		startIndex: 0,
		endIndex: 7,
		loop: !0,
		frameRate: 12,
		opacity: 1,
		blendMode: tn.NORMAL,
		...C
	};
}
function dn(e) {
	let t = un();
	if (!e) return t;
	let n = h(e.segmentW, t.segmentW, 1, 32), r = h(e.segmentH, t.segmentH, 1, 32), i = Math.max(0, n * r - 1), a = h(e.startIndex, t.startIndex, 0, i), o = typeof e.endIndex == "number" && Number.isFinite(e.endIndex) ? h(e.endIndex, i, 0, i) : i;
	return {
		textureAssetId: typeof e.textureAssetId == "string" && e.textureAssetId.length > 0 ? e.textureAssetId : null,
		segmentW: n,
		segmentH: r,
		startIndex: a,
		endIndex: o,
		loop: e.loop === void 0 ? t.loop : !!e.loop,
		frameRate: h(e.frameRate, t.frameRate, 0, 240),
		opacity: p(e.opacity, t.opacity, 0, 1),
		blendMode: typeof e.blendMode == "string" && rn.has(e.blendMode) ? e.blendMode : t.blendMode,
		...w(e)
	};
}
function fn() {
	let { useBillboard: e, usePixelSize: t, worldSize: n, ...r } = Kt();
	return {
		...r,
		text: "UI Label",
		fontSize: 20,
		useSmoothing: !0,
		blendMode: tn.NORMAL,
		...C
	};
}
function pn(e) {
	let t = fn();
	if (!e) return t;
	let { useBillboard: n, usePixelSize: r, worldSize: i, ...a } = Qt({
		...Kt(),
		...e
	});
	return {
		...a,
		useSmoothing: e.useSmoothing === void 0 ? t.useSmoothing : !!e.useSmoothing,
		blendMode: typeof e.blendMode == "string" && rn.has(e.blendMode) ? e.blendMode : t.blendMode,
		...w(e)
	};
}
// src/editor/viewport/ParticleBuiltinTextureFactory.ts
var mn = 128, hn = /* @__PURE__ */ new WeakMap();
function J(e) {
	return e < 0 ? 0 : e > 1 ? 1 : e;
}
function Y(e, t, n) {
	let r = J((n - e) / (t - e));
	return r * r * (3 - 2 * r);
}
function gn(e, t) {
	let n = Math.imul(e, 374761393) + Math.imul(t, 668265263);
	return n = Math.imul(n ^ n >>> 13, 0x4bf19f61), n ^= n >>> 16, (n >>> 0) * 23283064365386963e-26;
}
function _n(e, t) {
	let n = Math.floor(e), r = Math.floor(t), i = e - n, a = t - r, o = i * i * (3 - 2 * i), s = a * a * (3 - 2 * a), c = gn(n, r), l = gn(n + 1, r), u = gn(n, r + 1), d = gn(n + 1, r + 1);
	return c + (l - c) * o + (u - c) * s + (c - l - u + d) * o * s;
}
function vn(e, t) {
	let n = 0, r = .52, i = 1;
	for (let a = 0; a < 4; a += 1) n += _n(e * i, t * i) * r, i *= 2.03, r *= .5;
	return n;
}
function yn(e, t) {
	let n = Math.hypot(e, t);
	if (n >= 1) return 0;
	let r = Y(.68, 0, n), i = (1 - n) ** 1.45;
	return J(r * .65 + i * .55);
}
function bn(e, t) {
	let n = Math.hypot(e, t);
	if (n >= 1) return 0;
	let r = Y(.98, .22, n), i = vn(e * 2.6 + 4.7, t * 2.6 + 8.3), a = Y(.62, .05, Math.hypot(e - .16, t + .12)), o = Y(.58, .05, Math.hypot(e + .2, t - .08)), s = Y(.55, .05, Math.hypot(e + .04, t + .2));
	return J(r * (.42 + .58 * Math.max(a, Math.max(o, s))) * (.58 + .62 * i) * 1.15);
}
function xn(e, t) {
	let n = Math.hypot(e, t);
	return n >= 1 ? 0 : J(Y(.42, .14, n) + (1 - n) ** 2.4 * .55);
}
function Sn(e, t) {
	let n = e * (1.35 + Math.max(0, -t) * .65), r = t * 1.05, i = Math.hypot(n, r);
	if (i >= 1) return 0;
	let a = Y(.92, .25, i), o = Y(.45, 0, i) * .35;
	return J(a * .9 + o);
}
function Cn(e, t) {
	let n = Math.hypot(e, t);
	if (n >= 1) return 0;
	let r = Math.abs(((Math.atan2(t, e) + Math.PI) % (Math.PI / 3) + Math.PI / 3) % (Math.PI / 3) - Math.PI / 6), i = Math.sin(r) * n, a = Y(.095, .025, i) * Y(.92, .18, n), o = Math.abs(n - .52), s = Y(.14, .03, Math.abs(i - o * .85)) * Y(.22, .04, o) * Y(.85, .3, n), c = Y(.32, .05, n), l = (1 - n) ** 2.2 * .28;
	return J(Math.max(a, Math.max(s * .85, c)) + l);
}
function wn(e, t) {
	let n = Math.hypot(e, t);
	if (n >= 1) return 0;
	let r = Y(.24, .03, Math.abs(n - .6)), i = Y(.55, 0, n) * .28, a = Y(1, .78, n);
	return J((r + i) * a);
}
function Tn(e, t = mn) {
	let n = new Uint8Array(t * t * 4), r = (t - 1) * .5;
	for (let i = 0; i < t; i += 1) {
		let a = (i - r) / r;
		for (let o = 0; o < t; o += 1) {
			let s = (o - r) / r, c = 0;
			c = e === V.SMOKE_PUFF ? bn(s, a) : e === V.SPARK_CORE ? xn(s, a) : e === V.DROPLET ? Sn(s, a) : e === V.SNOWFLAKE ? Cn(s, a) : e === V.RING_GLOW ? wn(s, a) : yn(s, a);
			let l = (i * t + o) * 4;
			n[l] = 255, n[l + 1] = 255, n[l + 2] = 255, n[l + 3] = Math.round(c * 255);
		}
	}
	return n;
}
function En(t, n) {
	let r = hn.get(t);
	r || (r = /* @__PURE__ */ new Map(), hn.set(t, r));
	let i = r.get(n);
	if (i) return i;
	let a = Tn(n, mn), o = new e.Resource.DataTexture(t, a, mn, mn, {
		format: "rgba8unorm",
		useMipmap: !1,
		label: `EDITOR_BUILTIN_PARTICLE_${n.toUpperCase()}`
	});
	return r.set(n, o), o;
}
// src/runtime/appliers/ParticleAndTextApplier.ts
var Dn = /* @__PURE__ */ new Float32Array(2);
function On(e, t) {
	if (!e || e.length !== t.length) return !1;
	for (let n = 0; n < e.length; n += 1) {
		let r = e[n], i = t[n];
		if (r.time !== i.time || r.color[0] !== i.color[0] || r.color[1] !== i.color[1] || r.color[2] !== i.color[2] || r.color[3] !== i.color[3]) return !1;
	}
	return !0;
}
function kn(t, n, r, i, a) {
	i && i.maxParticles !== r.maxParticles && (n.maxParticles = r.maxParticles), i && i.simulationSpace === r.simulationSpace || (n.simulationSpace = r.simulationSpace);
	let o = !i || i.meshPrimitive !== r.meshPrimitive, s = !i || i.renderMode !== r.renderMode;
	r.renderMode === je.MESH && (o || s) && (n.geometry = qe(t, r.meshPrimitive)), s && (n.renderMode = r.renderMode), n.lifetimeRange = [r.lifetimeMin, r.lifetimeMax], n.speedRange = [r.speedMin, r.speedMax], n.startSizeRange = [r.startSizeMin, r.startSizeMax], n.endSizeRange = [r.endSizeMin, r.endSizeMax], n.startRotationRange = [r.startRotationMin, r.startRotationMax], n.angularVelocityRange = [r.angularVelocityMin, r.angularVelocityMax], n.startAlpha = r.startAlpha, n.endAlpha = r.endAlpha, n.stretchLengthScale = r.stretchLengthScale, n.stretchSpeedScale = r.stretchSpeedScale, n.gravity = [
		r.gravityX,
		r.gravityY,
		r.gravityZ
	], n.drag = r.drag, n.material instanceof e.Display.CoreParticle.ParticleMaterial && (i && i.textureAssetId === r.textureAssetId && i.builtinTexture === r.builtinTexture || (n.material.diffuseTexture = a(r.textureAssetId) ?? En(t, r.builtinTexture)), i && i.blendMode === r.blendMode || (n.material.blendMode = r.blendMode), i && i.softParticleDistance === r.softParticleDistance || (n.softParticleDistance = r.softParticleDistance)), n.emission.rate = r.rate, n.emission.duration = r.duration, n.emission.loop = r.loop;
	let c = !i || i.shapeType !== r.shapeType, l = !i || i.shapeMeshPrimitive !== r.shapeMeshPrimitive;
	n.shape.type = r.shapeType, n.shape.boxSize = [
		r.boxWidth,
		r.boxHeight,
		r.boxDepth
	], n.shape.radius = r.radius, n.shape.innerRadius = r.innerRadius, n.shape.angle = r.angle, n.shape.height = r.height, n.shape.emitFromShell = r.emitFromShell, n.shape.randomizeDirection = r.randomizeDirection, r.shapeType === Ne.MESH && (c || l) ? n.shape.setSourceGeometry(qe(t, r.shapeMeshPrimitive)) : c && i?.shapeType === Ne.MESH && n.shape.setSourceGeometry(null);
	let u = !i || !On(i.colorStops, r.colorStops), d = r.colorOverLifetimeEnabled && !i?.colorOverLifetimeEnabled;
	(r.colorOverLifetimeEnabled && (u || d) || i && !On(i.colorStops, r.colorStops)) && n.colorOverLifetime.setGradient(r.colorStops), n.colorOverLifetime.enabled = r.colorOverLifetimeEnabled, i && i.flipbookColumns === r.flipbookColumns && i.flipbookRows === r.flipbookRows && i.flipbookCycles === r.flipbookCycles && i.flipbookUseFrameBlend === r.flipbookUseFrameBlend || n.flipbook.set(r.flipbookColumns, r.flipbookRows, r.flipbookUseFrameBlend, r.flipbookCycles), n.forces.curlNoiseStrength = r.curlNoiseStrength, n.forces.curlNoiseFrequency = r.curlNoiseFrequency, n.forces.curlNoiseScrollSpeed = r.curlNoiseScrollSpeed, n.forces.useWind = r.useWind, n.forces.windMultiplier = r.windMultiplier, n.collision.mode = r.collisionMode, n.collision.planeY = r.collisionPlaneY, n.collision.bounce = r.collisionBounce, n.collision.friction = r.collisionFriction, n.collision.lifeLoss = r.collisionLifeLoss;
}
function An(e, t) {
	e.useBillboard = t.useBillboard, e.usePixelSize = t.usePixelSize, e.worldSize = t.worldSize, e.pixelSize = t.pixelSize;
}
function jn(e, t, n, r) {
	r || n && n.text === t.text || (e.text = $t(t.text)), n && n.fontFamily === t.fontFamily || (e.fontFamily = t.fontFamily), n && n.fontSize === t.fontSize || (e.fontSize = t.fontSize), n && n.fontWeight === t.fontWeight || (e.fontWeight = t.fontWeight), n && n.fontStyle === t.fontStyle || (e.fontStyle = t.fontStyle), n && n.color === t.color || (e.color = t.color), n && n.background === t.background && n.backgroundOpacity === t.backgroundOpacity || (e.background = en(t.background, t.backgroundOpacity)), n && n.borderWidth === t.borderWidth && n.borderColor === t.borderColor || (e.border = Zt(t.borderWidth, t.borderColor)), n && n.padding === t.padding || (e.padding = t.padding), n && Yt(n.borderRadius, t.borderRadius) || (e.borderRadius = Xt(t.borderRadius)), n && n.letterSpacing === t.letterSpacing || (e.letterSpacing = t.letterSpacing), n && n.lineHeight === t.lineHeight || (e.lineHeight = t.lineHeight), n && n.textAlign === t.textAlign || (e.textAlign = t.textAlign), n && n.useBillboard === t.useBillboard || (e.useBillboard = t.useBillboard), n && n.usePixelSize === t.usePixelSize || (e.usePixelSize = t.usePixelSize), n && n.worldSize === t.worldSize || (e.worldSize = t.worldSize), G(e.material, t, n);
}
function Mn(e) {
	return e.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\r?\n/g, "<br/>");
}
function Nn(e) {
	return Array.isArray(e) ? `${e[0]}px ${e[1]}px ${e[2]}px ${e[3]}px` : `${e}px`;
}
function Pn(t) {
	t.material && (t.material.transparent = !1), t.depthStencilState && (t.depthStencilState.depthWriteEnabled = !1, t.depthStencilState.depthCompare = e.GPU_COMPARE_FUNCTION.ALWAYS);
}
function Fn(e, t, n = null) {
	e.text = Mn(t.text), e.fontFamily = t.fontFamily, e.fontSize = t.fontSize, e.fontWeight = t.fontWeight, e.fontStyle = t.fontStyle, e.color = t.color;
	let r = Math.max(0, Math.min(1, t.backgroundOpacity));
	if (r <= 0 || t.background === "transparent") e.background = "transparent";
	else {
		let n = t.background.replace("#", ""), i = parseInt(n.slice(0, 2), 16) || 0, a = parseInt(n.slice(2, 4), 16) || 0, o = parseInt(n.slice(4, 6), 16) || 0;
		e.background = r >= .999 ? t.background : `rgba(${i}, ${a}, ${o}, ${r.toFixed(2)})`;
	}
	e.border = t.borderWidth > 0 ? `${t.borderWidth}px solid ${t.borderColor}` : "", e.padding = t.padding, e.borderRadius = Nn(t.borderRadius), e.textAlign = t.textAlign, e.letterSpacing = t.letterSpacing, e.lineHeight = t.lineHeight, e.useSmoothing = t.useSmoothing, e.blendMode = t.blendMode, G(e.material, t, n);
}
function In(e, t, n, r, i) {
	i ? (an(t, n, r, Dn), e.x = Dn[0], e.y = Dn[1]) : (e.x = t.offsetX, e.y = t.offsetY), e.rotation = t.rotation, e.scaleX = t.scaleX, e.scaleY = t.scaleY, e.pivotX = t.pivotX, e.pivotY = t.pivotY;
}
// src/runtime/RuntimeTextureResolver.ts
var Ln = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=", Rn = null, zn = /* @__PURE__ */ new Map();
function Bn() {
	if (Rn) return Rn;
	if (typeof document > "u") return Ln;
	let e = document.createElement("canvas");
	e.width = 256, e.height = 256;
	let t = e.getContext("2d");
	if (!t) return Ln;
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
	return Rn = e.toDataURL("image/png"), Rn;
}
function Vn(e, t) {
	let n = Math.max(1, Math.min(16, Math.round(e) || 5)), r = Math.max(1, Math.min(16, Math.round(t) || 3)), i = `${n}x${r}`, a = zn.get(i);
	if (a) return a;
	if (typeof document > "u") return Ln;
	let o = document.createElement("canvas");
	o.width = n * 128, o.height = r * 128;
	let s = o.getContext("2d");
	if (!s) return Ln;
	let c = n * r;
	s.clearRect(0, 0, o.width, o.height);
	for (let e = 0; e < c; e += 1) {
		let t = e % n, r = Math.floor(e / n), i = t * 128 + 64, a = r * 128 + 64, o = 46.08;
		s.beginPath(), s.arc(i, a, o, 0, Math.PI * 2), s.fillStyle = "#111622", s.fill(), s.beginPath(), s.arc(i, a, o, 0, Math.PI * 2), s.lineWidth = 8, s.strokeStyle = "rgba(255,255,255,0.18)", s.stroke();
		let l = (e + 1) / c, u = -Math.PI * .5, d = u + l * Math.PI * 2;
		s.beginPath(), s.arc(i, a, o, u, d), s.lineWidth = 8, s.lineCap = "round", s.strokeStyle = "#ef476f", s.stroke(), s.fillStyle = "#ffffff", s.font = "700 44px Inter, sans-serif", s.textAlign = "center", s.textBaseline = "middle", s.fillText(String(e + 1), i, a + 2);
	}
	let l = o.toDataURL("image/png");
	return zn.set(i, l), l;
}
var Hn = class {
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
		return this.#r ||= new e.Resource.BitmapTexture(this.#e, Bn()), this.#r;
	}
	acquireOrFallback(e) {
		return this.acquire(e) ?? this.getFallbackTexture();
	}
	dispose() {
		this.#n.clear(), this.#r = null;
	}
};
// src/runtime/RuntimeSpecialNodeFactory.ts
function Un(t, n, r, i) {
	let a = i ? Ut(i) : Ht(), o = n.acquireOrFallback(a.textureAssetId), s = new e.Material.BitmapMaterial(t, o);
	G(s, a, null);
	let c = new e.Display.Sprite3D(t, s);
	return c.name = r, An(c, a), c;
}
function Wn(t, n, r, i) {
	let a = i ? Gt(i) : Wt(), o = n.resolveUrl(a.textureAssetId) ?? Vn(a.segmentW, a.segmentH), s = new e.Display.SpriteSheetInfo(t, o, a.segmentW, a.segmentH, {
		startIndex: a.startIndex,
		endIndex: a.endIndex,
		loop: a.loop,
		frameRate: a.frameRate
	}), c = new e.Display.SpriteSheet3D(t, s);
	return c.name = r, An(c, a), G(c.material, a, null), c.play(), c;
}
function Gn(t, n, r) {
	let i = r ? Qt(r) : Kt(), a = new e.Display.TextField3D(t, $t(i.text));
	return a.name = n, jn(a, i, null, !0), a;
}
function Kn(t, n, r, i) {
	let a = i ? We(i) : Ue(), o = new e.Display.ParticleEmitter(t, {
		maxParticles: a.maxParticles,
		simulationSpace: a.simulationSpace
	});
	return o.name = r, kn(t, o, a, null, (e) => n.acquire(e)), o.play(), o;
}
// src/runtime/RuntimeNodeFactory.ts
var qn = Math.PI / 180, Jn = /* @__PURE__ */ new Float32Array(3);
function Yn(e, t, n, r) {
	let i = e * qn, a = t * qn, o = n * qn, s = Math.cos(i), c = Math.sin(i), l = Math.cos(a), u = Math.sin(a), d = Math.cos(o), f = Math.sin(o), p = -d, m = f, h = p * s - 0 * c, g = p * c + 0 * s, _ = m * l + g * u, v = h, y = -m * u + g * l, b = Math.hypot(_, v, y) || 1;
	r[0] = _ / b, r[1] = v / b, r[2] = y / b;
}
function X(e, t) {
	let n = t.transform;
	e.x = n.x, e.y = n.y, e.z = n.z, e.rotationX = n.rotationX, e.rotationY = n.rotationY, e.rotationZ = n.rotationZ, e.scaleX = n.scaleX, e.scaleY = n.scaleY, e.scaleZ = n.scaleZ;
}
function Xn(e) {
	throw Error(`Unhandled NodeKind in RuntimeNodeFactory: ${String(e)}`);
}
function Zn(e, t) {
	let n = 0;
	for (let r = 0; r < e.length; r += 1) {
		let i = e[r];
		i.modelAssetId && t.has(i.modelAssetId) && (n += 1), Array.isArray(i.children) && i.children.length > 0 && (n += Zn(i.children, t));
	}
	return n;
}
function Qn(t, n, r, i, a, o, s, c) {
	let l = r.sharedMaterials ?? {}, u = null, d = [], f = [], p = [], m = [], h = Zn(r.nodes, a), g = 0, _ = (v, y, b, x, S, C, w, T) => {
		let E = v.geometryId ? r.assets.geometries[v.geometryId] : void 0, D = v.materialId ? r.assets.materials[v.materialId] : void 0, O = v, k = v.meshRenderState || typeof O.castShadow == "boolean" || typeof O.receiveShadow == "boolean" ? {
			...typeof O.castShadow == "boolean" ? { castShadow: O.castShadow } : {},
			...typeof O.receiveShadow == "boolean" ? { receiveShadow: O.receiveShadow } : {},
			...v.meshRenderState
		} : void 0, A = v.modelAssetId ? z.GLTF_MODEL : v.nodeKind ?? E?.primitiveKind ?? (v.type === "group" ? z.GROUP : z.BOX), j = b + v.transform.x, M = x + v.transform.y, N = S + v.transform.z, ee = C + v.transform.rotationX, P = w + v.transform.rotationY, F = T + v.transform.rotationZ, I = null;
		switch (A) {
			case z.DIRECTIONAL_LIGHT: {
				let t = v.light ?? te("directionalLight", "#ffffff"), r = new e.Light.DirectionalLight([
					-1,
					-2,
					-1
				], t.colorHex, t.intensity);
				ae("directionalLight", r, t), v.visible === !1 && (r.lux = 0), n.lightManager.addDirectionalLight(r), i.set(v.id, r);
				return;
			}
			case z.POINT_LIGHT: {
				let t = v.light ?? te("pointLight", "#ffffff"), r = new e.Light.PointLight(t.colorHex, t.intensity);
				r.x = j, r.y = M, r.z = N, ae("pointLight", r, t), v.visible === !1 && (r.lumen = 0), n.lightManager.addPointLight(r), i.set(v.id, r);
				return;
			}
			case z.SPOT_LIGHT: {
				let t = v.light ?? te("spotLight", "#ffffff"), r = new e.Light.SpotLight(t.colorHex, t.intensity);
				r.x = j, r.y = M, r.z = N, Yn(ee, P, F, Jn), r.directionX = Jn[0], r.directionY = Jn[1], r.directionZ = Jn[2], ae("spotLight", r, t), v.visible === !1 && (r.lumen = 0), n.lightManager.addSpotLight(r), i.set(v.id, r);
				return;
			}
			case z.GLTF_MODEL: {
				let n = new e.Display.Mesh(t);
				n.name = v.name, X(n, v), typeof v.visible == "boolean" && (n.visible = v.visible), y.addChild(n), i.set(v.id, n);
				let u = v.modelAssetId ? a.get(v.modelAssetId) : void 0;
				if (u && v.modelAssetId) {
					let a = ke(u, r.assets?.gltfModels?.[v.modelAssetId]?.name), d = new Promise((r) => {
						let u = !1, d = () => {
							u || (u = !0, g += 1, c?.(g, h, v.name), r());
						};
						try {
							new e.GLTFLoader(t, a, (e) => {
								e.resultMesh && (n.addChild(e.resultMesh), Bt(t, v.id, e.resultMesh, o, l, i, k, v.gltfSubnodeOverrides, f), s?.()), d();
							}, void 0, (e) => {
								console.error(`[RedGPU Runtime] Failed to load GLTF model "${v.name}":`, e), d();
							});
						} catch (e) {
							console.error(`[RedGPU Runtime] Failed to initialize GLTF loader "${v.name}":`, e), d();
						}
					});
					m.push(d);
				}
				I = n;
				break;
			}
			case z.CAMERA: {
				let n = new e.Display.Mesh(t);
				n.name = v.name, X(n, v), typeof v.visible == "boolean" && (n.visible = v.visible), y.addChild(n), i.set(v.id, n), d.push(v.id), !u && v.camera && (u = {
					node: v,
					camera: v.camera
				}), I = n;
				break;
			}
			case z.GROUP: {
				let n = new e.Display.Mesh(t);
				n.name = v.name, X(n, v), typeof v.visible == "boolean" && (n.visible = v.visible), y.addChild(n), i.set(v.id, n), I = n;
				break;
			}
			case z.SPRITE_3D: {
				let e = Un(t, o, v.name, v.sprite);
				X(e, v), Rt(e, k, v.visible), y.addChild(e), i.set(v.id, e), I = e;
				break;
			}
			case z.SPRITE_SHEET_3D: {
				let e = Wn(t, o, v.name, v.spriteSheet);
				X(e, v), Rt(e, k, v.visible), y.addChild(e), i.set(v.id, e), I = e;
				break;
			}
			case z.TEXT_FIELD_3D: {
				let e = Gn(t, v.name, v.textField);
				X(e, v), typeof v.visible == "boolean" && (e.visible = v.visible), y.addChild(e), i.set(v.id, e), p.push(e), I = e;
				break;
			}
			case z.PARTICLE_EMITTER: {
				let e = Kn(t, o, v.name, v.particle);
				X(e, v), typeof v.visible == "boolean" && (e.visible = v.visible), y.addChild(e), i.set(v.id, e), p.push(e), I = e;
				break;
			}
			case z.BOX:
			case z.SPHERE:
			case z.PLANE:
			case z.GROUND:
			case z.CYLINDER:
			case z.CONE:
			case z.CAPSULE:
			case z.TORUS:
			case z.ROUNDED_BOX: {
				let n = Ke(t, E?.primitiveKind ?? R.BOX, A), r = v.sharedMaterialId ? l[v.sharedMaterialId] : void 0, a = !r && O.textureAssetId && D?.pbr && !D.pbr.baseColorTextureId ? {
					...D.pbr,
					baseColorTextureId: O.textureAssetId
				} : D?.pbr, s = Lt(t, o, {
					colorHex: D?.colorHex ?? v.colorHex ?? "#c0c8d6",
					pbr: a,
					shared: r,
					customShader: v.customShader,
					forceTransparent: k?.transparent
				});
				s instanceof e.Material.ShaderMaterial && f.push(s);
				let c = new e.Display.Mesh(t, n, s);
				c.name = v.name, X(c, v), Rt(c, k, v.visible), y.addChild(c), i.set(v.id, c), I = c;
				break;
			}
			case z.GROUP_2D:
			case z.SPRITE_2D:
			case z.SPRITE_SHEET_2D:
			case z.TEXT_FIELD_2D: return;
			default:
				Xn(A);
				return;
		}
		if (I && Array.isArray(v.children)) for (let e = 0; e < v.children.length; e += 1) _(v.children[e], I, j, M, N, ee, P, F);
	};
	for (let e = 0; e < r.nodes.length; e += 1) _(r.nodes[e], n, 0, 0, 0, 0, 0, 0);
	return {
		firstCamera: u,
		cameraNodeIds: d,
		shaderMaterials: f,
		disposables: p,
		pendingPromises: m
	};
}
// src/runtime/appliers/PostEffectApplier.ts
function Z(e, t, n) {
	return Number.isFinite(e) ? e < t ? t : e > n ? n : e : t;
}
function $n(e) {
	throw Error(`Unhandled GeneralPostEffectKind: ${String(e)}`);
}
function er(t, n) {
	switch (n) {
		case U.BRIGHTNESS_CONTRAST: return new e.PostEffect.BrightnessContrast(t);
		case U.COLOR_BALANCE: return new e.PostEffect.ColorBalance(t);
		case U.COLOR_TEMPERATURE_TINT: return new e.PostEffect.ColorTemperatureTint(t);
		case U.GRAYSCALE: return new e.PostEffect.Grayscale(t);
		case U.HUE_SATURATION: return new e.PostEffect.HueSaturation(t);
		case U.INVERT: return new e.PostEffect.Invert(t);
		case U.THRESHOLD: return new e.PostEffect.Threshold(t);
		case U.VIBRANCE: return new e.PostEffect.Vibrance(t);
		case U.BLUR: return new e.PostEffect.Blur(t);
		case U.GAUSSIAN_BLUR: return new e.PostEffect.GaussianBlur(t);
		case U.BLUR_X: return new e.PostEffect.BlurX(t);
		case U.BLUR_Y: return new e.PostEffect.BlurY(t);
		case U.DIRECTIONAL_BLUR: return new e.PostEffect.DirectionalBlur(t);
		case U.RADIAL_BLUR: return new e.PostEffect.RadialBlur(t);
		case U.ZOOM_BLUR: return new e.PostEffect.ZoomBlur(t);
		case U.SHARPEN: return new e.PostEffect.Sharpen(t);
		case U.CONVOLUTION: return new e.PostEffect.Convolution(t);
		default: return $n(n);
	}
}
function tr(t, n) {
	if (n.kind === U.CONVOLUTION && t instanceof e.PostEffect.Convolution) {
		let r = n.params.preset;
		t.kernel = r === W.NORMAL ? e.PostEffect.Convolution.NORMAL : r === W.SHARPEN ? e.PostEffect.Convolution.SHARPEN : r === W.BLUR ? e.PostEffect.Convolution.BLUR : r === W.EMBOSS ? e.PostEffect.Convolution.EMBOSS : e.PostEffect.Convolution.EDGE;
		return;
	}
	let r = lt(t), i = n.params;
	for (let e in i) e !== "preset" && (r[e] = i[e]);
}
function nr(e, t, n, r) {
	let i = it(), a = n ? {
		...i,
		...n
	} : i, o = e.antialiasingManager;
	o && (a.aaMode === tt.MSAA ? o.useMSAA = !0 : (o.useMSAA &&= !1, a.aaMode === tt.TAA ? o.useTAA = !0 : a.aaMode === tt.FXAA ? o.useFXAA = !0 : (o.useTAA = !1, o.useFXAA = !1)));
	let s = t.builtInEffectManager;
	if (!s) return a;
	let c = t.camera;
	c && typeof c.useAutoExposure == "boolean" && (c.useAutoExposure = !0);
	let l = s.autoExposure;
	if (l) {
		let e = a.autoExposureMinEV100, t = Math.max(e, a.autoExposureMaxEV100);
		l.exposureCompensation = a.autoExposureCompensation, l.meteringMode = a.autoExposureMeteringMode, l.minEV100 = e, l.maxEV100 = t, l.adaptationSpeedUp = Math.max(0, a.autoExposureSpeedUp), l.adaptationSpeedDown = Math.max(0, a.autoExposureSpeedDown), l.useDebugOverlay = a.autoExposureDebugOverlay;
	}
	s.useBloom = a.useBloom, a.useBloom && s.bloom && (s.bloom.threshold = Z(a.bloomThreshold, 0, 20), s.bloom.softKnee = Z(a.bloomSoftKnee, 0, 1), s.bloom.intensity = Z(a.bloomIntensity, 0, 10), s.bloom.radius = Z(a.bloomRadius, 0, 1), s.bloom.maxBrightness = Z(a.bloomMaxBrightness, 1, 200), s.bloom.tint.setColorByHEX(a.bloomTintHex));
	let u = !!r?.forceNormalGBuffer;
	s.useSSAO = a.useSSAO || u, a.useSSAO && s.ssao ? (s.ssao.radius = Z(a.ssaoRadius, .01, 5), s.ssao.intensity = Z(a.ssaoIntensity, 0, 10), s.ssao.contrast = Z(a.ssaoContrast, .5, 4), s.ssao.bias = Z(a.ssaoBias, 0, .1), s.ssao.biasDistanceScale = Z(a.ssaoBiasDistanceScale, 0, .5), s.ssao.fadeDistanceStart = Z(a.ssaoFadeDistanceStart, 1, 200), s.ssao.fadeDistanceRange = Z(a.ssaoFadeDistanceRange, 1, 100), s.ssao.useBlur = a.ssaoUseBlur, s.ssao.useMultiBounce = a.ssaoUseMultiBounce) : u && s.ssao && (s.ssao.intensity = 0), s.useSSR = a.useSSR, a.useSSR && s.ssr && (s.ssr.reflectionIntensity = Z(a.ssrIntensity, 0, 10), s.ssr.maxDistance = Z(a.ssrMaxDistance, 1, 200), s.ssr.maxSteps = Math.round(Z(a.ssrMaxSteps, 1, 512)), s.ssr.stepSize = Z(a.ssrStepSize, .001, 5), s.ssr.fadeDistance = Z(a.ssrFadeDistance, 1, 100), s.ssr.edgeFade = Z(a.ssrEdgeFade, 0, .5));
	let d = !!r?.forceMotionGBuffer;
	return s.useDOF = a.useDOF || d, a.useDOF && s.dof && (s.dof.useAutoFocus = a.dofUseAutoFocus, s.dof.focusDistance = Z(a.dofFocusDistance, .1, 1e4), s.dof.aperture = Z(a.dofAperture, .5, 32), s.dof.focalLength = Z(a.dofFocalLength, 12, 300), s.dof.bladeCount = Math.round(Z(a.dofBladeCount, 0, 9)), s.dof.bokehBrightness = Z(a.dofBokehBrightness, 0, 5)), s.useFog = a.useFog, a.useFog && s.fog && (s.fog.fogType = +(a.fogType === 1), s.fog.density = Z(a.fogDensity, 0, 1), s.fog.nearDistance = Math.max(0, a.fogNear), s.fog.farDistance = Math.max(a.fogNear + .1, a.fogFar), s.fog.maxOpacity = Z(a.fogMaxOpacity, 0, 1), s.fog.fogColor.setColorByHEX(a.fogColorHex)), s.useHeightFog = a.useHeightFog, a.useHeightFog && s.heightFog && (s.heightFog.fogType = +(a.heightFogType === 1), s.heightFog.density = Z(a.heightFogDensity, 0, 5), s.heightFog.baseHeight = a.heightFogBaseHeight, s.heightFog.height = Math.max(.1, a.heightFogHeight), s.heightFog.nearDistance = Math.max(0, a.heightFogNear), s.heightFog.farDistance = Math.max(a.heightFogNear + .1, a.heightFogFar), s.heightFog.maxOpacity = Z(a.heightFogMaxOpacity, 0, 1), s.heightFog.fogColor.setColorByHEX(a.heightFogColorHex)), s.useLensFlare = a.useLensFlare, a.useLensFlare && s.lensFlare && (s.lensFlare.intensity = Z(a.lensFlareIntensity, 0, 10), s.lensFlare.threshold = Z(a.lensFlareThreshold, .1, 20), s.lensFlare.ghostCount = Math.round(Z(a.lensFlareGhostCount, 0, 12)), s.lensFlare.ghostSpacing = Z(a.lensFlareGhostSpacing, .05, 1), s.lensFlare.ghostIntensity = Z(a.lensFlareGhostIntensity, 0, 5), s.lensFlare.haloRadius = Z(a.lensFlareHaloRadius, .1, .9), s.lensFlare.haloThickness = Z(a.lensFlareHaloThickness, .02, .5), s.lensFlare.haloIntensity = Z(a.lensFlareHaloIntensity, 0, 5), s.lensFlare.chromaticAberration = Z(a.lensFlareChromaticAberration, 0, .1), s.lensFlare.bladeCount = Math.round(Z(a.lensFlareBladeCount, 4, 12)), s.lensFlare.starburstIntensity = Z(a.lensFlareStarburstIntensity, 0, 5), s.lensFlare.anamorphicIntensity = Z(a.lensFlareAnamorphicIntensity, 0, 5), s.lensFlare.lensDirtIntensity = Z(a.lensFlareLensDirtIntensity, 0, 2), s.lensFlare.blurSize = Z(a.lensFlareBlurSize, 1, 64)), s.useLensDistortion = a.useLensDistortion, a.useLensDistortion && s.lensDistortion && (s.lensDistortion.distortion = a.lensDistortionStrength), s.useVignetting = a.useVignetting, a.useVignetting && s.vignetting && (s.vignetting.intensity = Math.max(0, a.vignettingIntensity)), s.useChromaticAberration = a.useChromaticAberration, a.useChromaticAberration && s.chromaticAberration && (s.chromaticAberration.intensity = Math.max(0, a.chromaticIntensity), s.chromaticAberration.startOffset = Z(a.chromaticStartOffset, 0, 1)), s.useFilmGrain = a.useFilmGrain, a.useFilmGrain && s.filmGrain && (s.filmGrain.filmGrainIntensity = Math.max(0, a.filmGrainIntensity), s.filmGrain.filmGrainResponse = Math.max(0, a.filmGrainResponse), s.filmGrain.filmGrainScale = Math.max(0, a.filmGrainScale), s.filmGrain.coloredGrain = Z(a.filmGrainColored, 0, 1), s.filmGrain.grainSaturation = Math.max(0, a.filmGrainSaturation)), a;
}
function rr(e, t, n) {
	let r = nr(e, t, n), i = t.postEffectManager;
	if (i && Array.isArray(r.generalEffects)) {
		i.removeAllEffect();
		for (let t = 0; t < r.generalEffects.length; t += 1) {
			let n = r.generalEffects[t];
			if (!n.enabled) continue;
			let a = er(e, n.kind);
			a && (tr(a, n), i.addEffect(a));
		}
	}
}
// src/editor/assets/ZipArchiveExtractor.ts
var ir = 0x6054b50, ar = 33639248, or = 67324752, sr = 0, cr = 8, lr = 65535, ur = 268435456, dr = new TextDecoder("utf-8");
function fr(e) {
	return e.replace(/\\/g, "/").replace(/^\/+/, "");
}
function pr(e) {
	if (!e || e.endsWith("/")) return !0;
	let t = e.split("/");
	for (let e = 0; e < t.length; e += 1) {
		let n = t[e];
		if (n === "__MACOSX" || n === ".DS_Store") return !0;
	}
	let n = t[t.length - 1] ?? "";
	return !!(n.startsWith("._") || n.toLowerCase() === "thumbs.db");
}
function mr(e) {
	let t = e.split("/");
	for (let e = 0; e < t.length; e += 1) if (t[e] === "..") return !0;
	return !1;
}
function hr(e, t) {
	let n = Math.max(0, t - 22 - lr);
	for (let r = t - 22; r >= n; --r) if (e.getUint32(r, !0) === ir) {
		let n = e.getUint16(r + 20, !0);
		if (r + 22 + n === t) return r;
	}
	return -1;
}
async function gr(e, t) {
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
async function _r(e, t, n) {
	let r = new Uint8Array(t);
	if (r.byteLength < 22) return n.push(`"${e}" is not a valid ZIP archive (file too small).`), [];
	let i = new DataView(t), a = hr(i, r.byteLength);
	if (a < 0) return n.push(`"${e}" is not a valid ZIP archive (EOCD record not found).`), [];
	let o = i.getUint16(a + 10, !0), s = i.getUint32(a + 12, !0), c = i.getUint32(a + 16, !0);
	if (o === 65535 || s === 0xffffffff || c === 0xffffffff) return n.push(`"${e}" uses ZIP64 format, which is not supported.`), [];
	if (c + s > r.byteLength) return n.push(`"${e}" has a corrupted Central Directory.`), [];
	let l = [], u = 0, d = c;
	for (let t = 0; t < o && !(d + 46 > r.byteLength); t += 1) {
		if (i.getUint32(d, !0) !== ar) {
			n.push(`"${e}" encountered invalid Central Directory entry #${t}.`);
			break;
		}
		let a = i.getUint16(d + 10, !0), o = i.getUint32(d + 20, !0), s = i.getUint32(d + 24, !0), c = i.getUint16(d + 28, !0), f = i.getUint16(d + 30, !0), p = i.getUint16(d + 32, !0), m = i.getUint32(d + 42, !0), h = d + 46, g = h + c;
		if (d = g + f + p, g > r.byteLength) break;
		let _ = dr.decode(r.subarray(h, g)), v = fr(_);
		if (pr(v)) continue;
		if (mr(v)) {
			n.push(`Skipped unsafe ZIP entry "${_}" in "${e}".`);
			continue;
		}
		if (s === 0xffffffff || o === 0xffffffff) {
			n.push(`Skipped ZIP64 entry "${v}" in "${e}".`);
			continue;
		}
		let y = ur - u;
		if (s > y) {
			n.push(`Stopped extracting "${e}": exceeded 256 MB uncompressed safety limit.`);
			break;
		}
		if (m + 30 > r.byteLength || i.getUint32(m, !0) !== or) continue;
		let b = i.getUint16(m + 26, !0), x = i.getUint16(m + 28, !0), S = m + 30 + b + x, C = S + o;
		if (C > r.byteLength) continue;
		let w = r.subarray(S, C), T = null;
		if (a === sr) {
			let e = new Uint8Array(w.byteLength);
			e.set(w), T = e.buffer;
		} else if (a === cr) {
			if (T = await gr(w, y), !T) {
				n.push(`Failed to inflate "${v}" from "${e}".`);
				continue;
			}
		} else {
			n.push(`Skipped "${v}" in "${e}": unsupported compression method (${a}).`);
			continue;
		}
		u += T.byteLength;
		let E = v.lastIndexOf("/"), D = E >= 0 ? v.slice(E + 1) : v;
		l.push({
			name: D,
			buffer: T,
			relativePath: v
		});
	}
	return l;
}
async function vr(e, t) {
	let n = [];
	return {
		files: await _r(e, t, n),
		warnings: n
	};
}
// src/runtime/RuntimeSceneInputResolver.ts
var yr = new TextDecoder("utf-8");
function br(e, t) {
	return e.assets?.gltfModels?.[t]?.name ?? e.assets?.textures?.[t]?.name ?? e.assets?.hdrEnvironments?.[t]?.name;
}
function xr(e) {
	return e.byteLength >= 4 && e[0] === 80 && e[1] === 75 && e[2] === 3 && e[3] === 4;
}
function Q(e) {
	if (e?.aborted) throw new DOMException("RedGPU scene load aborted", "AbortError");
}
function Sr(e) {
	return `${(e / 1048576).toFixed(1)} MB`;
}
async function Cr(e, t, n) {
	let r = await fetch(e, t ? { signal: t } : void 0);
	if (!r.ok) throw Error(`Failed to fetch RedGPU scene (${r.status} ${r.statusText})`);
	let i = r.headers?.get?.("content-length"), a = i ? Number.parseInt(i, 10) : 0, o = Number.isFinite(a) && a > 0 ? a : 0;
	if (!r.body || typeof r.body.getReader != "function") {
		let e = await r.arrayBuffer();
		return n?.(e.byteLength, o > 0 ? o : e.byteLength), e;
	}
	let s = r.body.getReader(), c = [], l = 0;
	try {
		for (;;) {
			Q(t);
			let { done: e, value: r } = await s.read();
			if (e) break;
			r && r.byteLength > 0 && (c.push(r), l += r.byteLength, n?.(l, o));
		}
	} catch (e) {
		try {
			await s.cancel();
		} catch {}
		throw e;
	}
	if (c.length === 1 && c[0].byteOffset === 0 && c[0].byteLength === c[0].buffer.byteLength) return c[0].buffer;
	let u = new Uint8Array(l), d = 0;
	for (let e = 0; e < c.length; e += 1) u.set(c[e], d), d += c[e].byteLength;
	return u.buffer;
}
function wr(e, t, n) {
	if (!t) return;
	let r = t.endsWith("/") ? t : `${t}/`, i = [
		e.assets?.textures,
		e.assets?.gltfModels,
		e.assets?.hdrEnvironments
	];
	for (let e = 0; e < i.length; e += 1) {
		let t = i[e];
		if (t) for (let [e, i] of Object.entries(t)) {
			let t = Oe(i.name);
			n.set(e, `${r}${e}_${t}`);
		}
	}
}
async function Tr(e, t, n, r) {
	let i = /* @__PURE__ */ new Map(), a = /* @__PURE__ */ new Map(), o = [];
	if (typeof e == "object" && !(e instanceof URL) && !(e instanceof Blob)) return wr(e, t, i), {
		sceneData: e,
		assetUrlMap: i,
		assetBufferMap: a,
		objectUrls: o
	};
	let s;
	s = e instanceof Blob ? await e.arrayBuffer() : await Cr(e, n, r), Q(n);
	let c = new Uint8Array(s);
	if (xr(c)) {
		let e = await vr("scene.redgpu", s), t = e.files.find((e) => (e.relativePath ?? e.name) === "scene.redgpu.json");
		if (!t) throw Error("Invalid .redgpu package: missing scene.redgpu.json");
		let n = JSON.parse(yr.decode(t.buffer)), r = e.files.find((e) => (e.relativePath ?? e.name) === "manifest.json");
		if (r) {
			let t = JSON.parse(yr.decode(r.buffer)), s = /* @__PURE__ */ new Map();
			for (let t = 0; t < e.files.length; t += 1) {
				let n = e.files[t];
				s.set(n.relativePath ?? n.name, n.buffer);
			}
			let c = t.assets ?? [];
			for (let e = 0; e < c.length; e += 1) {
				let t = c[e], r = s.get(t.path);
				if (!r) continue;
				a.set(t.assetId, r);
				let l = URL.createObjectURL(new Blob([r], { type: t.mimeType || "application/octet-stream" }));
				o.push(l);
				let u = Te(new Uint8Array(r)) || we(t.path || br(n, t.assetId), t.mimeType);
				i.set(t.assetId, De(l, u));
			}
		}
		return {
			sceneData: n,
			assetUrlMap: i,
			assetBufferMap: a,
			objectUrls: o
		};
	}
	let l = JSON.parse(yr.decode(c));
	return wr(l, t, i), {
		sceneData: l,
		assetUrlMap: i,
		assetBufferMap: a,
		objectUrls: o
	};
}
// src/runtime/RuntimeUI2DFactory.ts
function Er(e) {
	throw Error(`Unhandled NodeKind in RuntimeUI2DFactory: ${String(e)}`);
}
function Dr(t, n, r, i) {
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
		let s = sn(n.transform2D), c = null, p = n.nodeKind;
		switch (p) {
			case z.GROUP_2D:
				c = new e.Display.Group2D(n.name);
				break;
			case z.SPRITE_2D: {
				let r = ln(n.sprite2D), a = i.acquire(r.textureAssetId), o = a ? new e.Material.BitmapMaterial(t, a) : new e.Material.ColorMaterial(t, r.colorHex);
				o.opacity = r.opacity, G(o, r, null);
				let s = new e.Display.Sprite2D(t, o);
				s.name = n.name, s.setSize(r.width, r.height), s.blendMode = r.blendMode, Pn(s), c = s;
				break;
			}
			case z.SPRITE_SHEET_2D: {
				let r = dn(n.spriteSheet2D), a = i.resolveUrl(r.textureAssetId) ?? Vn(r.segmentW, r.segmentH), o = new e.Display.SpriteSheetInfo(t, a, r.segmentW, r.segmentH, {
					startIndex: r.startIndex,
					endIndex: r.endIndex,
					loop: r.loop,
					frameRate: r.frameRate
				}), s = new e.Display.SpriteSheet2D(t, o);
				s.name = n.name, s.material.opacity = r.opacity, G(s.material, r, null), s.blendMode = r.blendMode, Pn(s), s.play(), c = s;
				break;
			}
			case z.TEXT_FIELD_2D: {
				let r = pn(n.textField2D), i = new e.Display.TextField2D(t, r.useSmoothing);
				i.name = n.name, Fn(i, r, null), Pn(i), u.push(i), c = i;
				break;
			}
			case z.BOX:
			case z.SPHERE:
			case z.PLANE:
			case z.GROUND:
			case z.CYLINDER:
			case z.CONE:
			case z.CAPSULE:
			case z.TORUS:
			case z.ROUNDED_BOX:
			case z.GROUP:
			case z.CAMERA:
			case z.DIRECTIONAL_LIGHT:
			case z.POINT_LIGHT:
			case z.SPOT_LIGHT:
			case z.GLTF_MODEL:
			case z.SPRITE_3D:
			case z.SPRITE_SHEET_3D:
			case z.TEXT_FIELD_3D:
			case z.PARTICLE_EMITTER: return;
			default:
				Er(p);
				return;
		}
		if (c && (In(c, s, d.w, d.h, o), o && l.push({
			node: c,
			transform: s
		}), typeof n.visible == "boolean" && (c.visible = n.visible), st(a).addChild(c), r.set(n.id, c), Array.isArray(n.children))) for (let e = 0; e < n.children.length; e += 1) f(n.children[e], c, !1);
	};
	for (let e = 0; e < n.length; e += 1) f(n[e], a, !0);
	let p = null;
	return typeof ResizeObserver == "function" && s && l.length > 0 && (p = new ResizeObserver(() => {
		let e = c();
		for (let t = 0; t < l.length; t += 1) {
			let n = l[t];
			In(n.node, n.transform, e.w, e.h, !0);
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
var $ = {
	DOWNLOAD: "download",
	DECODE: "decode",
	NODES: "nodes",
	MODELS: "models",
	ENVIRONMENT: "environment",
	FINALIZE: "finalize"
};
async function Or(t, n, r, i, a, o) {
	let s = ie(i.environment ?? {});
	oe(r, s), se(n, s), ce(n, s), t.backgroundColor = new e.Color.ColorRGBA(0, 0, 0, 0), n.backgroundColor.setColorByHEX(s.backgroundHex), n.useBackgroundColor = !0;
	let l = i.environmentAssetId;
	if (l) {
		let n = o.get(l) ?? null;
		if (!n) {
			let e = a.get(l);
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
				if (n.luminance = s.iblLuminance, n.intensityMultiplier = s.iblIntensity, r.ibl = n, s.skyMode === j.SKYBOX && s.showSkybox) {
					let i = new e.Display.SkyBox(t, n.environmentTexture);
					le(i, s), r.skybox = i;
				}
			}
		}
	}
	let u = null;
	if (s.skyMode === j.ATMOSPHERE) {
		let n = new e.Display.SkyAtmosphere(t);
		ue(n, s), r.skyAtmosphere = n, u = n;
	}
	return u;
}
async function kr(t, n, r) {
	let i = r?.onProgress, a = r?.signal;
	Q(a);
	let o = 0, s = (e, t, n, r, a) => {
		if (!i) return;
		let s = Math.max(o, Math.min(100, Math.round(e)));
		o = s, i({
			percent: s,
			label: t,
			phase: n,
			...typeof r == "number" ? { loadedBytes: r } : {},
			...typeof a == "number" && a > 0 ? { totalBytes: a } : {}
		});
	};
	s(5, "Reading scene data...", $.DOWNLOAD);
	let { sceneData: c, assetUrlMap: l, assetBufferMap: u, objectUrls: d } = await Tr(n, r?.assetBaseUrl, a, (e, t) => {
		let n = t > 0 ? 5 + e / t * 30 : 5 + Math.min(25, Math.log10(1 + e / 65536) * 18), r = t > 0 ? `Downloading scene (${Sr(e)} / ${Sr(t)})...` : `Downloading scene (${Sr(e)})...`;
		s(n, r, $.DOWNLOAD, e, t);
	});
	if (Q(a), r?.assetUrlOverrides) {
		let e = Object.entries(r.assetUrlOverrides), t = e.length;
		t > 0 && s(15, `Decoding embedded assets (0/${t})...`, $.DECODE);
		let n = typeof performance < "u" ? performance.now() : 0;
		for (let r = 0; r < t; r += 1) {
			Q(a);
			let [o, f] = e[r], p = br(c, o);
			if (f.startsWith("data:") && typeof URL.createObjectURL == "function") {
				let e = Ee(f);
				if (e) {
					u.set(o, e.buffer);
					let t = URL.createObjectURL(e.blob);
					d.push(t);
					let n = Te(e.bytes) || we(p, e.mimeType);
					l.set(o, De(t, n));
				}
			} else {
				let e = we(p);
				l.set(o, f.startsWith("blob:") ? De(f, e) : f);
			}
			let m = r + 1;
			s(15 + m / t * 20, `Decoding embedded assets (${m}/${t})...`, $.DECODE), i && typeof performance < "u" && performance.now() - n >= 16 && (await new Promise((e) => setTimeout(e, 0)), n = performance.now());
		}
	}
	let f = r?.view?.scene ?? new e.Display.Scene(), p = r?.view;
	if (!p) {
		let n = new e.Camera.OrbitController(t), r = c.runtimeCamera;
		r ? (Number.isFinite(r.centerX) && (n.centerX = r.centerX), Number.isFinite(r.centerY) && (n.centerY = r.centerY), Number.isFinite(r.centerZ) && (n.centerZ = r.centerZ), typeof r.minDistance == "number" && Number.isFinite(r.minDistance) && r.minDistance >= .1 && (n.minDistance = r.minDistance), typeof r.maxDistance == "number" && Number.isFinite(r.maxDistance) && r.maxDistance >= n.minDistance && (n.maxDistance = r.maxDistance), typeof r.minTilt == "number" && Number.isFinite(r.minTilt) && (n.minTilt = Math.max(-90, Math.min(90, r.minTilt))), typeof r.maxTilt == "number" && Number.isFinite(r.maxTilt) && (n.maxTilt = Math.max(n.minTilt, Math.min(90, r.maxTilt))), n.distance = Number.isFinite(r.distance) ? r.distance : 12, n.tilt = Number.isFinite(r.tilt) ? r.tilt : -28, n.pan = Number.isFinite(r.pan) ? r.pan : 35, r.lockControls && (n.speedRotation = 0, n.speedDistance = 0)) : (n.distance = 12, n.tilt = -28, n.pan = 35), p = new e.Display.View3D(t, f, n);
		let i = p.rawCamera;
		i && (i.fieldOfView = 60, i.nearClipping = .02, i.farClipping = 2500), t.addView(p);
	}
	let m = new Hn(t, l), h = /* @__PURE__ */ new Map(), g = /* @__PURE__ */ new Map(), _ = null, v = !1;
	s(40, "Building scene objects...", $.NODES);
	let { firstCamera: y, cameraNodeIds: b, shaderMaterials: x, disposables: S, pendingPromises: C } = Qn(t, f, c, h, l, m, () => {
		if (!v) {
			for (let [e, t] of h.entries()) g.has(e) || g.set(e, t);
			_?.rebindNodes();
		}
	}, (e, t) => {
		s(40 + e / Math.max(1, t) * 35, `Loading models (${e}/${t})...`, $.MODELS);
	});
	if (C.length > 0 && (s(42, `Loading models (0/${C.length})...`, $.MODELS), await Promise.allSettled(C)), Q(a), s(75, c.environmentAssetId ? "Building HDR environment..." : "Applying environment...", $.ENVIRONMENT), !r?.view && y) {
		let e = p.rawCamera;
		e && (typeof y.camera.fov == "number" && (e.fieldOfView = y.camera.fov), typeof y.camera.near == "number" && (e.nearClipping = y.camera.near), typeof y.camera.far == "number" && (e.farClipping = y.camera.far));
	}
	let w = await Or(t, f, p, c, l, u);
	Q(a), s(90, "Configuring post-effects & UI...", $.FINALIZE), rr(t, p, c.postEffect), de(f, c.wind);
	let T = c.ui2d && c.ui2d.length > 0 ? Dr(t, c.ui2d, h, m) : null;
	for (let [e, t] of h.entries()) g.set(e, t);
	if (p.rawCamera) for (let e = 0; e < b.length; e += 1) g.set(b[e], p.rawCamera);
	let E = new Se(c.animations ?? [], g, c.activeAnimationId, x);
	return _ = E, (r?.autoPlayAnimation ?? !0) && E.clips.length > 0 && E.play(), s(100, "Ready", $.FINALIZE), {
		scene: f,
		view: p,
		...T ? { view2D: T.view2D } : {},
		sceneData: c,
		nodesById: h,
		animation: E,
		dispose() {
			if (!v) {
				v = !0, E.dispose(), T?.dispose();
				for (let e = 0; e < S.length; e += 1) S[e].destroy();
				S.length = 0, m.dispose(), w && w.destroy();
				for (let e = 0; e < d.length; e += 1) URL.revokeObjectURL(d[e]);
				d.length = 0;
			}
		}
	};
}
export { $ as LOAD_SCENE_PHASE, Se as RuntimeAnimationPlayer, kr as loadRedGPUScene };
