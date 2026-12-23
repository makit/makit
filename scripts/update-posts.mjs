import { readFile, writeFile } from 'node:fs/promises';

const FEED_URL = 'https://makit.net/blog/index.xml';
const README_PATH = new URL('../README.md', import.meta.url);
const MAX_POSTS = 5;

const START = '<!-- POSTS:START -->';
const END = '<!-- POSTS:END -->';

function decodeXml(str) {
  return str
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replaceAll('&#39;', "'");
}

function tag(xml, name) {
  const match = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`));
  if (!match) return '';
  return decodeXml(match[1].replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/, '$1').trim());
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatDate(pubDate) {
  const d = new Date(pubDate);
  if (Number.isNaN(d.getTime())) return '';
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function parsePosts(xml, limit = MAX_POSTS) {
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)];
  return items.slice(0, limit).map(([, body]) => ({
    title: tag(body, 'title'),
    link: tag(body, 'link'),
    date: formatDate(tag(body, 'pubDate')),
  }));
}

export function renderPosts(posts) {
  return posts
    .map(({ title, link, date }) => `- \`${date}\` · [${title}](${link})`)
    .join('\n');
}

async function main() {
  const res = await fetch(FEED_URL);
  if (!res.ok) throw new Error(`Failed to fetch ${FEED_URL}: ${res.status}`);
  const xml = await res.text();
  const posts = parsePosts(xml);
  if (posts.length === 0) throw new Error('No posts found in RSS feed');

  const readme = await readFile(README_PATH, 'utf8');
  const startIdx = readme.indexOf(START);
  const endIdx = readme.indexOf(END);
  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    throw new Error(`Missing ${START} ... ${END} markers in README.md`);
  }

  const next =
    readme.slice(0, startIdx + START.length) +
    '\n' +
    renderPosts(posts) +
    '\n' +
    readme.slice(endIdx);

  if (next !== readme) {
    await writeFile(README_PATH, next, 'utf8');
    console.log(`Updated README.md with ${posts.length} posts.`);
  } else {
    console.log('README.md already up to date.');
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await main();
}
