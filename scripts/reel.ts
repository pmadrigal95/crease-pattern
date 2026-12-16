// `pnpm reel <slug>`: the recording prompt for one post's two videos (M9), printed for the host.
// The words come from the post's `reel` block in both editions, so the post is the only place a
// video's lines are written. The host picks the paper scenes from its own catalog.
//
// Either edition's slug works: `pnpm reel write-the-decision-down` or `pnpm reel escribe-la-decision`.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface Reel {
  teaser?: string[] | undefined;
  hook: string;
  beats: string[];
  close: string;
}

export interface Edition {
  slug: string;
  lang: string;
  number: number;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  translationOf?: string | undefined;
  reel?: Reel | undefined;
}

/** A YAML scalar as the posts write it: plain, 'single' or "double" quoted. */
const scalar = (raw: string): string => {
  const value = raw.trim();
  if (value.startsWith('"')) return JSON.parse(value) as string;
  if (value.startsWith("'")) return value.slice(1, -1).replaceAll("''", "'");
  return value;
};

/** The rows of a `reel:` block: `key: value` pairs, and `key:` lists of `- item`. */
const readBlock = (block: string) => {
  const values = new Map<string, string>();
  const lists = new Map<string, string[]>();
  let list: string[] | undefined;
  for (const row of block.split('\n')) {
    const item = /^ {4}- (.*)$/.exec(row)?.[1];
    const [, key = '', value = ''] = /^ {2}(\w+):(.*)$/.exec(row) ?? [];
    if (item !== undefined) {
      list?.push(scalar(item));
    } else if (key && !value.trim()) {
      list = [];
      lists.set(key, list);
    } else if (key) {
      list = undefined;
      values.set(key, scalar(value));
    }
  }
  return { values, lists };
};

const readReel = (front: string): Reel | undefined => {
  const block = /^reel:\n((?: {2}.*\n?)+)/m.exec(front)?.[1];
  if (!block) return undefined;
  const { values, lists } = readBlock(block);
  return {
    teaser: lists.get('teaser'),
    hook: values.get('hook') ?? '',
    beats: lists.get('beats') ?? [],
    close: values.get('close') ?? '',
  };
};

/** The fields `pnpm reel` needs from a post's frontmatter. Only the shapes the schema allows. */
export const readEdition = (slug: string, source: string): Edition => {
  const front = source.split(/^---\s*$/m)[1] ?? '';
  const field = (name: string) => {
    const raw = new RegExp(`^${name}:(.*)$`, 'm').exec(front)?.[1];
    return raw === undefined ? undefined : scalar(raw);
  };
  return {
    slug,
    lang: field('lang') ?? 'en',
    number: Number(field('number')),
    title: field('title') ?? slug,
    date: field('date') ?? '',
    translationOf: field('translationOf'),
    reel: readReel(front),
  };
};

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const utc = (date: string) => new Date(`${date}T12:00:00Z`);
const dayBefore = (date: string) => new Date(utc(date).getTime() - 86_400_000).toISOString().slice(0, 10);
/** "lunes 8 de febrero" */
const spoken = (date: string) =>
  new Intl.DateTimeFormat('es-CR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
    .format(utc(date))
    .replace(',', '');
/** "08feb", as the video files are named. */
const tag = (date: string) => `${date.slice(8, 10)}${MONTHS[Number(date.slice(5, 7)) - 1] ?? ''}`;
const href = (edition: Edition) =>
  `${edition.lang === 'en' ? '' : `/${edition.lang}`}/precrease/${edition.slug}`;
const quote = (text: string) => `"${text}"`;
const INDENT = '           ';

/** The full prompt for the host, in Spanish, from the English and Spanish editions of one post. */
export const reelPrompt = (en: Edition, es: Edition): string => {
  if (!en.reel || !es.reel) throw new Error(`No. ${en.number} needs a reel block in both editions.`);
  const [esReel, enReel] = [es.reel, en.reel];
  const no = String(en.number).padStart(3, '0');
  const eve = dayBefore(es.date);
  const files = [
    `video-${tag(eve)}-adelanto-es-9x16.mp4`,
    `video-${tag(es.date)}-resumen-es-9x16.mp4`,
    `video-${tag(en.date)}-resumen-en-4x5.mp4`,
  ];
  const both = (spanish = '', english = '') => `${INDENT}${quote(spanish)} /\n${INDENT}${quote(english)}`;
  const beat = (i: number) => both(esReel.beats[i], enReel.beats[i]);
  const site = (span: string, shot: string, words: string) =>
    `  ${span}sitio: ${shot}\n${INDENT}${quote(words)}`;
  const [first = esReel.hook, second] = esReel.teaser ?? [];
  const teaserShots = second
    ? [
        site('0-3 s    ', `el No. ${no} carga y el título se despliega`, first),
        site('3-7 s    ', 'scroll lento por la primera sección', second),
      ]
    : [site('0-7 s    ', `el No. ${no} carga, el título se despliega y baja despacio`, first)];

  return `Vamos a hacer los dos videos del No. ${no} de Precrease, "${es.title}" ("${en.title}"),
con el mismo estilo, el mismo set de papel y las mismas plantillas de tarjeta de los
videos anteriores. Pregúntame antes de instalar algo y pídeme que yo escriba cualquier
clave o contraseña. No hagas commit ni push.

PARTE 1 · El sitio en local
- En la carpeta de crease-pattern: git fetch origin; git checkout development; git pull.
- pnpm install, y en PowerShell: $env:PRECREASE_PREVIEW = '1'; pnpm build; pnpm preview
- Comprueba que abren http://localhost:4321${href(es)} y http://localhost:4321${href(en)}.

PARTE 2 · Grabar (solo las tomas marcadas "sitio")
- Mismos ajustes de siempre: Chromium con GPU, 1920x1080, deviceScaleFactor 2, Washi y
  asagi en tema claro, cuadro por cuadro a 60 fps.
- Para la versión en inglés, graba las mismas tomas en la página en inglés.

PARTE 3 · Escenas de papel
- Propón una escena por línea de animación con las piezas de tu catálogo: figuras de papel
  sin rostro, paleta crema, #245F86, #9CC9E8 y tinta oscura. Nada que imite un juego, una
  marca o a una persona real.
- Si una línea necesita una pieza nueva, muéstramela antes de animar.

GUION 1 · Adelanto del ${spoken(eve)}, 7:30 p. m., 10 s, español, 9:16.
${teaserShots.join('\n')}
  7-10 s   tarjeta: "Mañana · No. ${no} ·" y en cursiva "${es.title}", con
           "Recíbelo por correo".

GUION 2 · Resumen del ${spoken(es.date)}, 7:30 a.m., 25 s. Español en 9:16; inglés en 4:5.
  0-4 s    animación
${both(esReel.hook, enReel.hook)}
  4-8 s    animación
${beat(0)}
  8-13 s   animación
${beat(1)}
  13-19 s  animación
${beat(2)}
  19-22 s  sitio: la sección del No. ${no} que mejor muestre lo que dice la línea
${both(esReel.close, enReel.close)}
  22-25 s  tarjeta: "No. ${no} ·" y en cursiva "${es.title}" / "${en.title}".

PARTE 4 · Revisión y entrega
- Antes de cada render final, muéstrame un cuadro de cada toma y la tarjeta.
- Archivos (H.264, 60 fps): ${files.join(', ')}.
- Al terminar, detén pnpm preview.
`;
};

/** Both editions of the post one slug names, read from src/content/precrease. */
const findPost = (wanted: string): { en: Edition; es: Edition } | string => {
  const dir = fileURLToPath(new URL('../src/content/precrease/', import.meta.url));
  const editions = readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.mdx?$/.test(file))
    .map((file) =>
      readEdition(file.replace(/^.*[\\/]/, '').replace(/\.mdx?$/, ''), readFileSync(join(dir, file), 'utf8')),
    );
  const found = editions.find((e) => e.slug === wanted);
  if (!found) return `Usage: pnpm reel <slug>. Known: ${editions.map((e) => e.slug).join(', ')}`;
  const enSlug = found.translationOf ?? found.slug;
  const en = editions.find((e) => e.slug === enSlug && e.lang === 'en');
  const es = editions.find((e) => e.translationOf === enSlug && e.lang === 'es');
  return en && es ? { en, es } : `No. ${found.number} needs both an English and a Spanish edition.`;
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const post = findPost(process.argv[2] ?? '');
  if (typeof post === 'string') {
    console.error(post);
    process.exitCode = 1;
  } else {
    console.log(reelPrompt(post.en, post.es));
  }
}
