// Writes the mapping, the module texts and the slides from data/: node tools/build.mjs
// --films <folder> first takes films and chapters from the paths in `source`. Parts of the films that are missing in slides/ are cut again (needs ffmpeg).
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

const ffmpeg = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: ['ignore', 'inherit', 'inherit'] });
const html = (title, body) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${title}</title>
<link rel="stylesheet" href="../../../shared/slide.css">
</head>
<body>
${body}
</body>
</html>
`;

/** The seconds at which the paragraphs of a slide begin. The player ends a slide one mean paragraph after the last start, so that end is `secs`. */
function starts(texts, secs) {
  const words = texts.map((t) => t.split(/\s+/).length);
  const before = words.map((_, i) => words.slice(0, i).reduce((a, b) => a + b, 0));
  const last = secs * (texts.length - 1) / texts.length;
  return before.map((w) => Math.round((w / before.at(-1)) * last * 100) / 100);
}

// The states of a module: problem, safety, step 1 to 5. Each state is one slide with its own part of the film and its own text,
// so the player cannot show one step and read another. class.teach gives the player the length of each state.
const teach = [];
const mapped = modules.map((m, at) => {
  const dir = `modules/${m.id}`;
  const [f] = m.films;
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
    }
  }
  const count = f.steps.length;
  const states = [
    { key: 'problem', title: 'The problem', head: 'The problem', texts: [f.line, f.description], clip: f.intro },
    { key: 'safety', title: 'Safety first', head: 'Safety first', texts: f.care },
    ...f.steps.map((s, n) => ({
      key: `step-${n + 1}`, title: `${n + 1}. ${s.title}`, head: `Step ${n + 1} of ${count}`, clip: s.clip,
      texts: [`Step ${n + 1}: ${s.title}.`, s.say, s.again, s.done, n + 1 === count ? f.note ?? f.last : null].filter(Boolean),
    })),
  ].map((state, at) => ({ ...state, file: `${dir}/slides/${String(at + 1).padStart(2, '0')}-${state.key}` }));
  mkdirSync(join(repo, dir, 'slides'), { recursive: true });
  for (const state of states) {
    const name = state.file.split('/').at(-1);
    if (state.clip) {
      const [start, end, speed = 1] = state.clip;
      if (!existsSync(join(repo, `${state.file}.mp4`))) {
        // the last picture stays until the player moves on. `clip` is start, end and tempo: the tempo makes a part as short as its text read aloud
        ffmpeg('-ss', String(start), '-to', String(end), '-i', join(repo, `${film}.mp4`), ...speed === 1 ? [] : ['-vf', `setpts=PTS/${speed}`, '-r', '24', '-af', `atempo=${speed}`], '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-map_metadata', '-1', '-movflags', '+faststart', join(repo, `${state.file}.mp4`));
        ffmpeg('-i', join(repo, `${state.file}.mp4`), '-frames:v', '1', '-vf', 'scale=1280:720', '-q:v', '3', join(repo, `${state.file}.jpg`));
      }
      // muted, because the player reads the text aloud; the controls bring the voice of the film back
      write(`${state.file}.html`, html(state.title, `<h1>${f.title}: ${state.title}</h1>
<video src="${name}.mp4" poster="${name}.jpg" autoplay muted controls playsinline preload="auto" aria-label="${f.alt}"></video>`));
    } else {
      if (!existsSync(join(repo, `${state.file}.jpg`))) {
        // the text covers the left 700 px. `from` moves the part of the picture that starts there into view; the AI label keeps its place
        const [still, from = 700] = [f.still].flat();
        ffmpeg('-ss', String(still), '-i', join(repo, `${film}.mp4`), '-frames:v', '1', '-filter_complex', `scale=1280:720,split=3[a][b][c];[b]crop=580:720:${from}:0[b1];[c]crop=122:31:1137:671[c1];[a][b1]overlay=700:0[d];[d][c1]overlay=1137:671`, '-q:v', '3', join(repo, `${state.file}.jpg`));
      }
      write(`${state.file}.html`, html(state.title, `<img src="${name}.jpg" alt="">
<section>
<h2>${state.title}</h2>
<ul>
${state.texts.map((t) => `<li>${t}</li>`).join('\n')}
</ul>
</section>`));
    }
    write(`${state.file}.md`, [`# ${state.title}`, ...state.texts].join('\n\n') + '\n');
  }
  write(`${dir}/transcript.md`, [`# ${f.title}`, ...states.flatMap((s) => [`## ${s.head}`, ...s.texts])].join('\n\n') + '\n');
  teach.push({
    id: m.id, number: at + 1, title: m.title, transcript: `${dir}/transcript.md`,
    videos: states.map((s) => ({
      title: s.title,
      // a film needs its own length; text without one is read at 2.6 words a second
      paragraphs: starts(s.texts, s.clip ? (s.clip[1] - s.clip[0]) / (s.clip[2] ?? 1) + 0.6 : s.texts.join(' ').split(/\s+/).length / 2.6).map((start) => ({ start })),
      slides: [{ file: `${s.file}.html`, paragraph: 0, frac: 0 }],
    })),
  });
  write(`${dir}/README.md`, `# ${m.title}\n\n${f.line}\n\n## Safety first\n\n${f.care.map((c) => `- ${c}`).join('\n')}\n\n## Steps\n\n${f.steps.map((s, n) => `${n + 1}. **${s.title}.** ${s.say}`).join('\n')}\n${f.note ? `\n${f.note}\n` : ''}`);
  return {
    number: at + 1, id: m.id, title: m.title, knowledge: `${dir}/README.md`, topics: [{ id: f.name, title: f.title }],
    slides: states.map((s) => ({ file: `${s.file}.html`, sources: f.sources })), narration: states.map((s) => `${s.file}.md`), demos: [],
    instructions: [{ title: f.title, video: `${film}.mp4`, index: `${film}.vtt` }], labs: [], quiz: `${dir}/quiz.json`,
  };
});

write('class.teach', JSON.stringify({ schema: 'teach/1', course: { title: course.title }, modules: teach }, null, 2) + '\n');
write('class-builder-mapping.json', JSON.stringify({
  schema: 'class-builder-mapping/1', type: 'diy', slug: course.slug,
  course: { title: course.title, description: course.description, level: 'Beginner', tags: course.tags, lastUpdated: course.lastUpdated, language: 'en', free: true, image: 'assets/class-image.webp', banner: 'assets/class-image.banner.webp', setupRequirements: [] },
  teach: 'class.teach',
  modules: mapped,
}, null, 2) + '\n');
console.log(`${mapped.length} modules`);
