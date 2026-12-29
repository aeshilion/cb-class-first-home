// Writes the mapping, the module texts and the slides from data/: node tools/build.mjs
// node tools/build.mjs --films <folder> first takes films, chapters and title pictures from the paths in `source` (needs ffmpeg).
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => JSON.parse(readFileSync(join(repo, path), 'utf8'));
const write = (path, text) => { mkdirSync(dirname(join(repo, path)), { recursive: true }); writeFileSync(join(repo, path), text); };
const course = read('data/class.json');
const modules = read('data/films.json');
const from = process.argv.includes('--films') ? process.argv[process.argv.indexOf('--films') + 1] : null;

// the chapters of a film: one cue per step, line 1 the title, line 2 what is reached
const chapters = (path) => readFileSync(path, 'utf8').trim().split(/\n\n+/).slice(1).map((cue) => cue.split('\n').filter((line) => !line.includes('-->') && !/^\d+$/.test(line)));

const mapped = modules.map((m, at) => {
  const dir = `modules/${m.id}`;
  const [f] = m.films;
  const slide = `${dir}/slides/${f.name}`;
  const film = `${dir}/instructions/01-${f.name}`;
  if (from) {
    const source = join(from, f.source);
    if (!existsSync(source)) { console.log(`missing: ${source}`); }
    else {
      const cues = join(dirname(source), `01-${f.name}.vtt`);
      const got = JSON.stringify(chapters(cues));
      const want = JSON.stringify(f.steps.map((s) => [s.title, s.done]));
      if (got !== want) throw new Error(`${f.name}: chapters differ from data/films.json\n${got}\n${want}`);
      mkdirSync(join(repo, dir, 'instructions'), { recursive: true });
      copyFileSync(source, join(repo, `${film}.mp4`));
      copyFileSync(cues, join(repo, `${film}.vtt`));
      execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(f.poster ?? 1.5), '-i', source, '-frames:v', '1', '-vf', 'scale=1280:720', '-q:v', '3', join(repo, `${slide}.jpg`)], { stdio: ['ignore', 'inherit', 'inherit'] });
    }
  }
  write(`${slide}.html`, `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${f.title}</title>
<link rel="stylesheet" href="../../../shared/slide.css">
</head>
<body>
<h1>${f.title}</h1>
<video src="../instructions/01-${f.name}.mp4" poster="${f.name}.jpg" controls playsinline preload="metadata" aria-label="${f.alt}"></video>
</body>
</html>
`);
  // the player shows this text but not the module text, so the safety notes stand first; it joins lines, so plain paragraphs only
  write(`${slide}.md`, [`# ${f.title}`, 'Safety first.', ...f.care, f.description, ...f.steps.map((s, n) => `Step ${n + 1}: ${s.title}. ${s.say}`), f.note].filter(Boolean).join('\n\n') + '\n');
  write(`${dir}/README.md`, `# ${m.title}\n\n${f.line}\n\n## Safety first\n\n${f.care.map((c) => `- ${c}`).join('\n')}\n\n## Steps\n\n${f.steps.map((s, n) => `${n + 1}. **${s.title}.** ${s.say}`).join('\n')}\n${f.note ? `\n${f.note}\n` : ''}`);
  return {
    number: at + 1, id: m.id, title: m.title, knowledge: `${dir}/README.md`, topics: [{ id: f.name, title: f.title }],
    slides: [{ file: `${slide}.html`, sources: f.sources }], narration: [`${slide}.md`], demos: [],
    instructions: [{ title: f.title, video: `${film}.mp4`, index: `${film}.vtt` }], labs: [], quiz: `${dir}/quiz.json`,
  };
});

write('class-builder-mapping.json', JSON.stringify({
  schema: 'class-builder-mapping/1', type: 'diy', slug: course.slug,
  course: { title: course.title, description: course.description, level: 'Beginner', tags: course.tags, lastUpdated: course.lastUpdated, language: 'en', free: true, image: 'assets/class-image.webp', banner: 'assets/class-image.banner.webp', setupRequirements: [] },
  modules: mapped,
}, null, 2) + '\n');
console.log(`${mapped.length} modules`);
