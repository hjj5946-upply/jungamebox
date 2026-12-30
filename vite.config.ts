import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react-swc'
import { SEO_PAGES, SITE, SITE_NAME, type SeoPage } from './src/data/seo.ts'
import { SEO_GUIDE } from './src/data/seoGuide.ts'

const escapeHtml = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

const GAMES = SEO_PAGES.filter((page) => page.path.startsWith('/games/'))

/** 검색 결과에 구조를 알려 주는 JSON-LD */
function structuredData(page: SeoPage) {
  const url = SITE + page.path
  if (page.path === '/') {
    return [
      { '@type': 'WebSite', '@id': `${SITE}/#website`, url, name: SITE_NAME, alternateName: ['짱게임즈', '짱게임'], description: page.description, inLanguage: 'ko' },
      { '@type': 'ItemList', name: '무료 미니게임 목록', itemListElement: GAMES.map((game, i) => ({ '@type': 'ListItem', position: i + 1, name: game.name, url: SITE + game.path })) },
    ]
  }
  if (!page.path.startsWith('/games/')) return [{ '@type': 'WebPage', url, name: page.title, inLanguage: 'ko' }]
  return [
    {
      '@type': ['VideoGame', 'WebApplication'], name: page.name, url, description: page.description, inLanguage: 'ko',
      image: `${SITE}/ogImage.png`, applicationCategory: 'GameApplication', operatingSystem: 'Any', gamePlatform: 'Web browser',
      isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'KRW' }, isPartOf: { '@id': `${SITE}/#website` },
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: SITE_NAME, item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: page.name, item: url },
      ],
    },
  ]
}

/** 자바스크립트를 실행하지 않는 검색엔진이 읽을 본문. React 가 켜지면 화면으로 바뀐다 */
function fallback(page: SeoPage) {
  const links = SEO_PAGES.filter((item) => item !== page)
    .map((item) => `<li><a href="${item.path}">${escapeHtml(item.name)}</a></li>`)
    .join('')
  const guide = (SEO_GUIDE[page.path] ?? []).map((line) => `<p>${escapeHtml(line)}</p>`).join('')
  const heading = page.path === '/' ? 'JJang Games 짱게임즈 - 무료 미니게임 모음' : page.name
  return `<h1>${escapeHtml(heading)}</h1><p>${escapeHtml(page.description)}</p>${guide}<nav><h2>다른 무료 게임</h2><ul>${links}</ul></nav>`
}

function render(template: string, page: SeoPage) {
  const url = SITE + page.path
  const title = escapeHtml(page.title)
  const description = escapeHtml(page.description)
  const swaps: [RegExp, string][] = [
    [/<title>[^<]*<\/title>/, `<title>${title}</title>`],
    [/(<link rel="canonical" href=")[^"]*/, `$1${url}`],
    [/(<link rel="alternate" href=")[^"]*/, `$1${url}`],
    [/(<meta name="description"\s+content=")[^"]*/, `$1${description}`],
    [/(<meta property="og:title" content=")[^"]*/, `$1${title}`],
    [/(<meta property="og:description" content=")[^"]*/, `$1${description}`],
    [/(<meta property="og:url" content=")[^"]*/, `$1${url}`],
    [/(<meta name="twitter:title" content=")[^"]*/, `$1${title}`],
    [/(<meta name="twitter:description" content=")[^"]*/, `$1${description}`],
    [/<!--seo:data-->/, `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': structuredData(page) }).replaceAll('<', '\\u003c')}</script>`],
    [/<!--seo:body-->/, fallback(page)],
  ]
  return swaps.reduce((html, [pattern, value]) => {
    // index.html 을 고치다가 자리가 사라지면 조용히 빠지지 않고 빌드가 멈추게 한다
    if (!pattern.test(html)) throw new Error(`[seo] index.html 에서 ${pattern} 자리를 찾을 수 없습니다`)
    return html.replace(pattern, value)
  }, template)
}

/**
 * 주소마다 제목과 설명이 다른 HTML 을 만든다(/games/dice → dist/games/dice.html).
 * GitHub Pages 가 이 파일을 200 으로 내려 주므로 검색엔진이 게임 화면도 색인할 수 있다.
 */
function seoPages(): Plugin {
  let outDir = 'dist'
  return {
    name: 'seo-pages',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      const template = readFileSync(resolve(outDir, 'index.html'), 'utf8')
      for (const page of SEO_PAGES) {
        const file = resolve(outDir, page.path === '/' ? 'index.html' : `${page.path.slice(1)}.html`)
        mkdirSync(dirname(file), { recursive: true })
        writeFileSync(file, render(template, page))
      }
      const today = new Date().toISOString().slice(0, 10)
      const urls = SEO_PAGES.map((page) => `  <url>\n    <loc>${SITE}${page.path}</loc>\n    <lastmod>${today}</lastmod>\n  </url>`)
      writeFileSync(
        resolve(outDir, 'sitemap.xml'),
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`,
      )
    },
  }
}

export default defineConfig({
  plugins: [react(), seoPages()],
  base: '/',
  build: {
    sourcemap: false,
  },
})
