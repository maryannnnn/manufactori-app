import 'dotenv/config'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { generateJSON } from '@tiptap/html'
import config from '@payload-config'
import { getPayload, type Payload } from 'payload'
import sharp from 'sharp'

import { AI_VISIBILITY_ARTICLE as article } from './content/aiVisibilityHouseArticle'
import { getPostUrl } from '../utilities/getContentUrls'
import { getTiptapExtensions } from '../utilities/richText/extensions'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const MEDIA_DIR = path.join(ROOT, 'public/media')
const ASSET_DIR = path.resolve(
  'C:/Users/arsen/.cursor/projects/c-Rabota-React-Manufactori/assets',
)
const context = { disableRevalidate: true, disableCategorySeo: true }

const EXPERT = 'Maryan Polyak'
const EXPERT_ROLE = 'Manufacturing Expert'

const PRIMARY = {
  title: 'AI Visibility',
  slug: 'ai-visibility',
  category_long_title: 'AI Visibility: How AI Platforms Read the Search Market',
  description:
    'Articles on AI visibility, AI platforms and the search market: what AI systems cite, and the experience, trust and original material that work already required.',
}

const SUPPORTING_BLOG = [
  {
    title: 'AI Search',
    slug: 'ai-search',
    category_long_title: 'AI Search Optimization and Industrial Visibility',
    description:
      'How manufacturers show up in AI answers and generative search, alongside ordinary search.',
  },
  {
    title: 'SEO',
    slug: 'seo',
    category_long_title: 'SEO for Manufacturing Websites and Product Catalogs',
    description:
      'Technical and content SEO for industrial sites, including the base that AI visibility still uses.',
  },
]

const rt = (html: string) => generateJSON(html, getTiptapExtensions({ headingLevels: [2, 3, 4] }))
const rtHero = (html: string) =>
  generateJSON(html, getTiptapExtensions({ headingLevels: [1, 2, 3, 4] }))

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

const paragraphs = (...texts: string[]) => texts.map((text) => `<p>${escapeHtml(text)}</p>`).join('')

const dayAfter = (start: string, offset: number) => {
  const date = new Date(`${start}T09:00:00.000Z`)
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}

const contentBlock = (html: string) => ({
  blockType: 'postContentBlock' as const,
  columns: [{ size: 'full' as const, richText: rt(html), enableLink: false }],
})

const titleBlock = (title: string) => ({
  blockType: 'postContentTitleBlock' as const,
  postContentTitle: title,
})

const previewBlock = (title: string, text: string, imageId: number) => ({
  blockType: 'postPreviewBlock' as const,
  postPreviewTitle: title,
  postPreviewText: rt(paragraphs(text)),
  postPreviewImage: imageId,
})

const faqBlock = () => {
  const html = article.faq
    .map((item) => `<h3>${escapeHtml(item.question)}</h3><p>${escapeHtml(item.answer)}</p>`)
    .join('')
  return {
    blockType: 'postFAQBlock' as const,
    postFAQTitle: 'Frequently asked questions',
    postFAQText: rt(html),
  }
}

const commentsBlock = () => ({
  blockType: 'postCommentsBlock' as const,
  postCommentTitle: 'Expert discussion',
  comments: article.discussion.flatMap((item) => {
    const buyerDate = dayAfter(article.publishedAt, item.day)
    const expertDate = dayAfter(article.publishedAt, Math.min(item.day + 1, 30))
    return [
      {
        author: item.author,
        role: item.role,
        date: buyerDate,
        depth: 0,
        isExpert: false,
        body: rt(paragraphs(item.question)),
      },
      {
        author: EXPERT,
        role: EXPERT_ROLE,
        date: expertDate,
        depth: 1,
        isExpert: true,
        body: rt(paragraphs(item.answer)),
      },
    ]
  }),
})

const ctaBlock = () => ({
  blockType: 'cta' as const,
  richText: rtHero(
    `<h2>Questions about AI visibility</h2>${paragraphs(
      'If you want a sober look at how AI platforms currently describe your company, start from the pages and sources you already have.',
    )}`,
  ),
  links: [
    {
      link: {
        type: 'custom' as const,
        newTab: false,
        url: '/services/search/ai-visibility-citation-audits',
        label: 'AI visibility and citation audits',
        appearance: 'default' as const,
      },
    },
    {
      link: {
        type: 'custom' as const,
        newTab: false,
        url: '/services/search/seo-ai-search-optimization',
        label: 'SEO and AI search',
        appearance: 'outline' as const,
      },
    },
  ],
})

const ensureBlogCategory = async (
  payload: Payload,
  category: { title: string; slug: string; category_long_title: string; description: string },
) => {
  const existing = await payload.find({
    collection: 'categories',
    depth: 0,
    limit: 1,
    overrideAccess: true,
    where: { slug: { equals: category.slug } },
  })
  if (existing.docs[0]) return Number(existing.docs[0].id)

  const created = await payload.create({
    collection: 'categories',
    data: {
      title: category.title,
      slug: category.slug,
      generateSlug: false,
      category_long_title: category.category_long_title,
      category_description: rt(paragraphs(category.description)),
      meta: {
        title: `${category.title} Articles`,
        description: category.description,
      },
    },
    overrideAccess: true,
    context,
  })
  payload.logger.info(`Created blog category ${created.id} ${category.slug}`)
  return Number(created.id)
}

const ensureSiteCategory = async (payload: Payload, category: { title: string; slug: string }) => {
  const existing = await payload.find({
    collection: 'site-categories',
    depth: 0,
    limit: 1,
    overrideAccess: true,
    where: { slug: { equals: category.slug } },
  })
  if (existing.docs[0]) return Number(existing.docs[0].id)

  const created = await payload.create({
    collection: 'site-categories',
    data: {
      title: category.title,
      slug: category.slug,
      generateSlug: false,
    },
    overrideAccess: true,
    context,
  })
  payload.logger.info(`Created site category ${created.id} ${category.slug}`)
  return Number(created.id)
}

const prepareImage = async (filename: string) => {
  const source = path.join(ASSET_DIR, filename)
  if (!fs.existsSync(source)) throw new Error(`Missing image ${source}`)
  const buffer = await sharp(source)
    .rotate()
    .resize({ width: 1800, withoutEnlargement: true })
    .jpeg({ quality: 82 })
    .toBuffer()
  const name = filename.replace(/\.png$/i, '.jpg')
  fs.writeFileSync(path.join(MEDIA_DIR, name), buffer)
  return {
    name,
    data: buffer,
    mimetype: 'image/jpeg' as const,
    size: buffer.byteLength,
  }
}

const main = async () => {
  if (article.faq.length !== 7) throw new Error(`FAQ count ${article.faq.length}`)
  if (article.discussion.length !== 27) throw new Error(`Discussion count ${article.discussion.length}`)

  const blob = JSON.stringify(article)
  if (blob.includes('\u2014') || blob.includes('\u2013')) {
    throw new Error('Article contains an em dash or en dash')
  }

  const payload = await getPayload({ config })

  const blogIds = new Map<string, number>()
  blogIds.set('ai-visibility', await ensureBlogCategory(payload, PRIMARY))
  for (const category of SUPPORTING_BLOG) {
    blogIds.set(category.slug, await ensureBlogCategory(payload, category))
  }
  const siteId = await ensureSiteCategory(payload, { title: 'AI Visibility', slug: 'ai-visibility' })

  await payload.update({
    collection: 'users',
    id: 1,
    data: {
      name: 'Maryan Polyak',
      jobTitle: 'Manufacturing Marketing Specialist | SEO & AI Search',
      professionalFocus: 'Manufacturing & Industrial Digital Marketing',
    },
    overrideAccess: true,
    context,
  })

  const upload = async (filename: string, alt: string) => {
    const file = await prepareImage(filename)
    const caption = rt(
      paragraphs(
        'Editorial image for this article. It is not a photograph of a client facility or a client project.',
      ),
    )
    const existing = await payload.find({
      collection: 'media',
      where: { filename: { equals: file.name } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })
    const saved = existing.docs[0]
      ? await payload.update({
          collection: 'media',
          id: existing.docs[0].id,
          data: { alt, caption },
          file,
          overwriteExistingFiles: true,
          overrideAccess: true,
          context,
        })
      : await payload.create({
          collection: 'media',
          data: { alt, caption },
          file,
          overrideAccess: true,
          context,
        })
    return { id: Number(saved.id), filename: file.name }
  }

  const primaryCategoryId = blogIds.get('ai-visibility')
  if (!primaryCategoryId) throw new Error('Missing blog category ai-visibility')

  const hero = await upload(article.image, article.imageAlt)
  const table = await upload(article.tableImage, article.tableAlt)
  const tableSrc = `/media/${table.filename}`
  const figure = `<figure class="rich-image rich-image--center" data-align="center" data-width="100" data-media-id="${table.id}" data-full-src="${tableSrc}" style="width: 100%; max-width: 100%;"><img src="${tableSrc}" alt="${escapeHtml(article.tableAlt)}" /><figcaption class="rich-image__caption">Source: Search Engine Land.</figcaption></figure>`

  const data = {
    title: article.title,
    postLongTitle: article.h1,
    slug: article.slug,
    generateSlug: false,
    _status: 'published' as const,
    publishedAt: `${article.publishedAt}T09:00:00.000Z`,
    authors: [1],
    primary_category: primaryCategoryId,
    categories: article.blogCategorySlugs.map((slug) => {
      const id = blogIds.get(slug)
      if (!id) throw new Error(`Missing blog category ${slug}`)
      return id
    }),
    site_categories: [siteId],
    relatedPosts: [],
    hero: {
      type: 'mediumImpact' as const,
      media: hero.id,
      richText: rtHero(`<h1>${escapeHtml(article.h1)}</h1>${paragraphs(article.previewText)}`),
    },
    layout: [
      previewBlock(article.previewTitle, article.previewText, hero.id),
      ...article.sections.flatMap((section) => [
        titleBlock(section.heading),
        contentBlock(section.html.replace('__FACTORS_FIGURE__', figure)),
      ]),
      faqBlock(),
      commentsBlock(),
      ctaBlock(),
    ],
    meta: {
      title: article.metaTitle,
      description: article.metaDescription,
      image: hero.id,
    },
  }

  const existing = await payload.find({
    collection: 'posts',
    where: { slug: { equals: article.slug } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })

  const saved = existing.docs[0]
    ? await payload.update({
        collection: 'posts',
        id: existing.docs[0].id,
        data,
        draft: false,
        overrideAccess: true,
        context,
      })
    : await payload.create({
        collection: 'posts',
        data,
        draft: false,
        overrideAccess: true,
        context,
      })

  const url = getPostUrl({
    slug: saved.slug,
    primary_category_slug: 'ai-visibility',
  })

  console.log(
    JSON.stringify(
      {
        ok: true,
        id: saved.id,
        url,
        publishedAt: article.publishedAt,
        faq: article.faq.length,
        discussions: article.discussion.length,
        primaryCategory: 'ai-visibility',
        siteCategory: 'ai-visibility',
        hero: hero.filename,
        table: table.filename,
      },
      null,
      2,
    ),
  )
  process.exit(0)
}

void main().catch((error) => {
  console.error(error)
  process.exit(1)
})
