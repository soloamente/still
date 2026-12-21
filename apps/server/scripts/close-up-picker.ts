/**
 * Makes a local page for choosing a still and its focus point.
 * bun run scripts/close-up-picker.ts <movie|tv|game> <id> <output.html>
 */
import { tmdbApi } from "../src/lib/tmdb";
import { postIgdb } from "../src/routes/games";

type Still = { ref: string; url: string; width: number };

const [medium, rawId, output] = process.argv.slice(2);
const id = Number(rawId);
if (
	!output ||
	!Number.isInteger(id) ||
	!["movie", "tv", "game"].includes(medium ?? "")
) {
	console.error(
		"Usage: bun run scripts/close-up-picker.ts <movie|tv|game> <id> <output.html>",
	);
	process.exit(1);
}

const isWide = (width: number, height: number) =>
	width >= 1920 && Math.abs(width / height - 16 / 9) < 0.02;

async function tmdbStills(): Promise<{ title: string; stills: Still[] }> {
	const isMovie = medium === "movie";
	const title = isMovie
		? (await tmdbApi.movieBasic(id)).title
		: (await tmdbApi.tvBasic(id)).name;
	const images = isMovie
		? await tmdbApi.movieImages(id)
		: await tmdbApi.tvImages(id);
	const stills = (images?.backdrops ?? [])
		.filter((image) => isWide(image.width ?? 0, image.height ?? 1))
		.map((image) => ({
			ref: image.file_path,
			url: `https://image.tmdb.org/t/p/original${image.file_path}`,
			width: image.width ?? 0,
		}));
	return { title, stills };
}

async function igdbStills(): Promise<{ title: string; stills: Still[] }> {
	const rows = (await postIgdb(
		"games",
		`fields name,screenshots.image_id,screenshots.width,screenshots.height; where id = ${id};`,
	)) as
		| {
				name: string;
				screenshots?: { image_id: string; width: number; height: number }[];
		  }[]
		| null;
	const game = rows?.[0];
	if (!game) throw new Error(`IGDB has no game ${id}, or its keys are missing`);
	const stills = (game.screenshots ?? [])
		.filter((shot) => isWide(shot.width, shot.height))
		.map((shot) => ({
			ref: shot.image_id,
			url: `https://images.igdb.com/igdb/image/upload/t_original/${shot.image_id}.jpg`,
			width: shot.width,
		}));
	return { title: game.name, stills };
}

const { title, stills } =
	medium === "game" ? await igdbStills() : await tmdbStills();

const data = JSON.stringify(stills).replaceAll("<", "\\u003c");
await Bun.write(
	output,
	`<!doctype html><meta charset="utf-8"><title>Close-up picker</title>
<style>
body{font:16px system-ui;margin:24px;background:#151515;color:#eee}
#views{display:flex;gap:8px;position:sticky;top:0;background:#151515;padding:8px 0}
#views div{width:19%;aspect-ratio:16/9;overflow:hidden;position:relative}
#views img{position:absolute;inset:0;width:100%;height:100%;transform-origin:0 0}
#all{display:grid;grid-template-columns:1fr 1fr;gap:12px}
#all img{width:100%;cursor:crosshair}
pre{user-select:all;min-height:5em}
</style>
<p>Click the detail to start from.</p><pre id="out"></pre><div id="views"></div><div id="all"></div>
<script>
const stills=${data};
for(const s of stills){
  const i=new Image();i.src=s.url;i.loading="lazy";
  i.onclick=e=>{
    const r=i.getBoundingClientRect();
    const fx=(e.clientX-r.left)/r.width, fy=(e.clientY-r.top)/r.height;
    const widths=s.width*0.15>=480?[0.15,0.25,0.4,0.6,0.8]:[0.25,0.35,0.5,0.65,0.8];
    const at=(c,w)=>Math.min(Math.max(c-w/2,0),1-w);
    views.replaceChildren(...widths.map(w=>{
      const d=document.createElement("div"),v=new Image();v.src=s.url;
      v.style.transform="scale("+1/w+") translate("+-at(fx,w)*100+"%,"+-at(fy,w)*100+"%)";
      d.append(v);return d;
    }));
    out.textContent="stillRef: "+JSON.stringify(s.ref)+",\\nstillWidth: "+s.width+
      ",\\nfocus: { x: "+fx.toFixed(3)+", y: "+fy.toFixed(3)+" },\\nwidths: ["+widths.join(", ")+"],";
  };
  all.append(i);
}
</script>`,
);
console.log(`${title}: ${stills.length} stills -> ${output}`);
process.exit(0);
