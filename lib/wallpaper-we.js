// dsh-easy-style — Wallpaper Engine discovery (host half).
//
// Wallpaper Engine keeps three kinds of content on disk and they are NOT in the
// same place:
//
//   <steam>/steamapps/common/wallpaper_engine/projects/defaultprojects/<id>/
//       the wallpapers that ship with the app ("Beach", "Deep Space", …)
//   <steam>/steamapps/common/wallpaper_engine/projects/myprojects/<id>/
//       the ones the user made in the editor
//   <steam>/steamapps/workshop/content/431960/<id>/
//       subscribed Workshop items (431960 is WE's app id)
//
// Each of those is a *project*: `project.json` describes it, `file` names the
// entry point. `type` decides whether we can play it at all:
//
//   video  → `file` is an mp4/webm; we play it as a normal video wallpaper
//   web    → `file` is index.html; we serve the whole folder and frame it
//   image  → `file` is a still image
//   scene  → NOT playable here. A scene is a real-time WebGL/DirectX render
//            driven by .dxs shaders and a particle system; reproducing it means
//            reimplementing Wallpaper Engine's renderer. These are skipped.
//
// The `assets/` directory inside the install is *not* a wallpaper folder — it
// holds editor templates, shaders, materials and fonts. Nothing there is
// playable, which is why this module never looks at it.
//
// Registry access is the only reliable way to find Steam: it is installed
// wherever the user put it (`D:\My Game\Steam` on this machine, not under
// Program Files). `reg.exe` is always present on Windows and is cheaper than a
// native dependency.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";

const WE_APP_ID = "431960";
const MAX_WE_ENTRIES = 400;
const MAX_BYTES = 8 * 1024 * 1024 * 1024;

const VIDEO_EXT = new Set(["mp4", "webm", "m4v", "mov", "ogv"]);
const IMAGE_EXT = new Set(["jpg", "jpeg", "png", "webp", "gif", "avif", "bmp"]);
const WEB_ENTRY = new Set(["html", "htm"]);

const MIME = {
	mp4: "video/mp4",
	webm: "video/webm",
	m4v: "video/x-m4v",
	mov: "video/quicktime",
	ogv: "video/ogg",
	jpg: "image/jpeg",
	jpeg: "image/jpeg",
	png: "image/png",
	webp: "image/webp",
	gif: "image/gif",
	avif: "image/avif",
	bmp: "image/bmp"
};

function regQuery(key, name) {
	try {
		const out = execFileSync("reg", ["query", key, "/v", name], {
			encoding: "utf8",
			timeout: 4000,
			windowsHide: true
		});
		const match = new RegExp(name + "\\s+REG_[A-Z_]+\\s+(.+)", "i").exec(out);
		return match === null ? null : match[1].trim();
	} catch (error) {
		return null;
	}
}

// A Steam install can own several libraries, and WE is frequently *not* in the
// default one. `libraryfolders.vdf` lists them as `"path"  "D:\\Games\\Steam"`.
function libraryRoots(steamRoot) {
	const out = [steamRoot];
	const vdf = join(steamRoot, "steamapps", "libraryfolders.vdf");
	if (!existsSync(vdf)) return out;
	let text;
	try {
		text = readFileSync(vdf, "utf8");
	} catch (error) {
		return out;
	}
	const re = /"path"\s+"([^"]+)"/g;
	let match;
	while ((match = re.exec(text)) !== null) {
		// VDF escapes backslashes; collapse the doubled form.
		const path = match[1].replace(/\\\\/g, "\\");
		if (!out.some((x) => x.toLowerCase() === path.toLowerCase())) out.push(path);
	}
	return out;
}

let cached = null;

// Cached for the process lifetime: the install does not move while DSH runs,
// and every settings-page visit would otherwise pay for two `reg` spawns.
export function findWallpaperEngine() {
	if (cached !== null) return cached;

	const roots = [];
	const hkcu = regQuery("HKCU\\Software\\Valve\\Steam", "SteamPath");
	const hklm = regQuery("HKLM\\SOFTWARE\\WOW6432Node\\Valve\\Steam", "InstallPath");
	const hklm64 = regQuery("HKLM\\SOFTWARE\\Valve\\Steam", "InstallPath");
	for (const raw of [hkcu, hklm, hklm64]) {
		if (raw === null || raw === "") continue;
		const normal = raw.replace(/\//g, "\\");
		if (!roots.some((x) => x.toLowerCase() === normal.toLowerCase())) roots.push(normal);
	}

	const libraries = [];
	for (const root of roots) {
		for (const lib of libraryRoots(root)) {
			if (!libraries.some((x) => x.toLowerCase() === lib.toLowerCase())) libraries.push(lib);
		}
	}

	const problems = [];
	let weDir = null;
	let workshopDir = null;
	let steamRoot = null;

	for (const lib of libraries) {
		const candidate = join(lib, "steamapps", "common", "wallpaper_engine");
		if (weDir === null && existsSync(candidate)) {
			weDir = candidate;
			steamRoot = lib;
		}
		const workshop = join(lib, "steamapps", "workshop", "content", WE_APP_ID);
		if (workshopDir === null && existsSync(workshop)) workshopDir = workshop;
	}

	if (weDir === null && workshopDir === null) {
		problems.push(libraries.length === 0
			? "没有找到 Steam 的安装位置。"
			: "没有在 Steam 库中找到 Wallpaper Engine。");
	}

	cached = {
		ok: weDir !== null || workshopDir !== null,
		steamRoot,
		weDir,
		workshopDir,
		libraries,
		problems
	};
	return cached;
}

// Resolves a project-relative path without ever escaping the project folder.
// `project.json` is data from disk, not from us: a `file` of `..\\..\\windows`
// must not be followed.
function insideProject(root, relative) {
	if (typeof relative !== "string" || relative === "") return null;
	const normalized = relative.replace(/[\\/]+/g, sep);
	const full = resolve(root, normalized);
	const base = resolve(root);
	if (full !== base && !full.startsWith(base + sep)) return null;
	return full;
}

function statOf(path) {
	try {
		return statSync(path);
	} catch (error) {
		return null;
	}
}

function listProjects(root, group, out, problems, limit) {
	if (root === null || !existsSync(root)) return;
	let names;
	try {
		names = readdirSync(root, { withFileTypes: true });
	} catch (error) {
		problems.push("无法读取：" + root);
		return;
	}
	// Workshop ids are numeric and sort naturally; project names read better in
	// the picker when they follow the folder order the editor shows.
	names.sort((a, b) => a.name.localeCompare(b.name, "zh"));
	for (const entry of names) {
		if (out.length >= limit) return;
		if (!entry.isDirectory()) continue;
		const dir = join(root, entry.name);
		const manifest = join(dir, "project.json");
		if (!existsSync(manifest)) continue;
		let meta;
		try {
			meta = JSON.parse(readFileSync(manifest, "utf8"));
		} catch (error) {
			problems.push("project.json 无法解析：" + entry.name);
			continue;
		}

		const fileRel = typeof meta.file === "string" ? meta.file : "";
		const fileExt = extname(fileRel).slice(1).toLowerCase();
		let type = typeof meta.type === "string" ? meta.type.toLowerCase() : "";
		// A handful of official projects omit `type` entirely. They are scenes
		// (they ship .dxs shaders and no media), so the extension of `file` is
		// the only honest signal: a media file means media, anything else is
		// something we cannot play.
		if (type === "") {
			if (VIDEO_EXT.has(fileExt)) type = "video";
			else if (IMAGE_EXT.has(fileExt)) type = "image";
			else if (WEB_ENTRY.has(fileExt)) type = "web";
			else continue;
		}
		if (type === "scene") continue;
		if (type !== "video" && type !== "image" && type !== "web") continue;

		const title = typeof meta.title === "string" && meta.title !== "" ? meta.title : entry.name;

		// The preview is the tile picture, and for a video project it also
		// beats ffmpeg: the author already picked a good frame.
		let poster = null;
		const previewRel = typeof meta.preview === "string" ? meta.preview : "";
		const previewPath = insideProject(dir, previewRel);
		if (previewPath !== null) {
			const st = statOf(previewPath);
			const ext = extname(previewPath).slice(1).toLowerCase();
			if (st !== null && st.isFile() && st.size > 0 && (IMAGE_EXT.has(ext) || ext === "gif")) {
				poster = { path: previewPath, ext, size: st.size };
			}
		}

		if (type === "web") {
			const entryRel = fileRel === "" ? "index.html" : fileRel;
			const entryPath = insideProject(dir, entryRel);
			if (entryPath === null || !existsSync(entryPath)) {
				problems.push("找不到网页入口：" + title);
				continue;
			}
			out.push({
				group,
				id: entry.name,
				title,
				kind: "web",
				dir,
				webFile: entryRel.replace(/[\\/]+/g, "/"),
				poster
			});
			continue;
		}

		const mediaPath = insideProject(dir, fileRel);
		if (mediaPath === null) continue;
		const st = statOf(mediaPath);
		if (st === null || !st.isFile() || st.size <= 0 || st.size > MAX_BYTES) continue;
		const ext = extname(mediaPath).slice(1).toLowerCase();
		const kind = VIDEO_EXT.has(ext) ? "video" : IMAGE_EXT.has(ext) ? "image" : null;
		if (kind === null) continue;

		out.push({
			group,
			id: entry.name,
			title,
			kind,
			path: mediaPath,
			ext,
			size: st.size,
			mime: MIME[ext] || "application/octet-stream",
			poster
		});
	}
}

// Turns the on-disk projects into the same entry shape the folder scan emits,
// so the picker and the runtime need no special case beyond `kind: "web"`.
//
// `mint` and `mintDir` are injected by `wallpaper.js` — the token registry
// lives there, and this module must not grow a second one.
export function scanWeProjects(helpers) {
	const mint = helpers.mint;
	const mintDir = helpers.mintDir;
	const limit = typeof helpers.limit === "number" ? helpers.limit : MAX_WE_ENTRIES;

	const found = findWallpaperEngine();
	const problems = found.problems.slice();
	const entries = [];

	if (found.weDir !== null) {
		listProjects(join(found.weDir, "projects", "defaultprojects"), "官方", entries, problems, limit);
		listProjects(join(found.weDir, "projects", "myprojects"), "我的", entries, problems, limit);
	}
	if (found.workshopDir !== null) {
		listProjects(found.workshopDir, "工坊", entries, problems, limit);
	}

	const out = [];
	for (const item of entries) {
		const poster = item.poster === null ? null : mint(item.poster.path, item.poster.ext === "gif" ? "image/gif" : MIME[item.poster.ext] || "image/jpeg", item.poster.size);
		if (item.kind === "web") {
			out.push({
				token: mintDir(item.dir),
				web: mintDir(item.dir),
				webFile: item.webFile,
				name: item.title,
				title: item.title,
				kind: "web",
				origin: "we",
				group: item.group,
				id: item.id,
				size: 0,
				ext: "html",
				thumb: null,
				poster
			});
			continue;
		}
		out.push({
			token: mint(item.path, item.mime, item.size),
			name: item.title,
			title: item.title,
			kind: item.kind,
			origin: "we",
			group: item.group,
			id: item.id,
			size: item.size,
			ext: item.ext,
			// The author's own preview beats a ffmpeg frame, so a WE video
			// never asks the thumbnail cache for anything.
			thumb: null,
			poster
		});
	}

	return {
		ok: found.ok,
		steamRoot: found.steamRoot,
		weDir: found.weDir,
		workshopDir: found.workshopDir,
		entries: out,
		problems
	};
}

export const __test__ = { insideProject, WE_APP_ID, MAX_WE_ENTRIES, VIDEO_EXT, IMAGE_EXT };
