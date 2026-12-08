import { SECTIONS, categoryLabel, type Section } from './sections';

/**
 * Decap CMS configuration, served as /admin/config.yml. Built from SECTIONS so
 * a new section or category shows up in the editor without a second edit.
 */

const dateField = {
  label: 'Date',
  name: 'date',
  widget: 'datetime',
  date_format: 'DD/MM/YYYY',
  time_format: false,
  format: 'YYYY-MM-DD',
};

const sizeField = (label: string, name: string) => ({
  label,
  name,
  widget: 'number',
  value_type: 'float',
  min: 0,
  required: false,
});

const imageField = (label: string, name: string) => ({
  label,
  name,
  widget: 'image',
  choose_url: false,
});

function paintingCollection(section: Section) {
  const others = SECTIONS.filter((s) => s !== section);

  return {
    name: section.collection,
    label: section.title,
    folder: `src/content/${section.collection}`,
    create: true,
    slug: '{{slug}}',
    fields: [
      { label: 'Title', name: 'title', widget: 'string' },
      dateField,
      { label: 'Location', name: 'location', widget: 'string', required: false },
      { label: 'Medium', name: 'medium', widget: 'string', required: false },
      sizeField('Width (cm)', 'width'),
      sizeField('Height (cm)', 'height'),
      {
        label: 'Also show in',
        name: 'alsoIn',
        widget: 'select',
        multiple: true,
        required: false,
        hint: 'Extra sections this piece appears in. It keeps one page, in its own section.',
        options: others.map((s) => ({ label: s.title, value: s.slug })),
      },
      ...(section.hasCategories
        ? [
            {
              label: 'Category',
              name: 'category',
              widget: 'select',
              options: section.categories.map((c) => ({ label: categoryLabel(c), value: c })),
            },
          ]
        : []),
      imageField('Cover image', 'cover'),
      {
        label: 'Images',
        name: 'images',
        widget: 'list',
        field: imageField('Image', 'image'),
      },
      { label: 'Description', name: 'body', widget: 'markdown' },
    ],
  };
}

const pagesCollection = {
  name: 'pages',
  label: 'Pages',
  files: [
    {
      file: 'src/content/pages/index.md',
      label: 'Home',
      name: 'index',
      fields: [
        { label: 'Title', name: 'title', widget: 'string' },
        // Served as a CSS background and as the default share image, so it
        // stays a real file under public/.
        {
          ...imageField('Background image', 'background'),
          required: false,
          media_folder: '/public/img',
          public_folder: '/img',
        },
        { label: 'Instagram URL', name: 'instagram', widget: 'string', required: false },
        { label: 'Email', name: 'email', widget: 'string', required: false },
        { label: 'Intro', name: 'body', widget: 'markdown' },
      ],
    },
  ],
};

export const cmsConfig = {
  backend: {
    name: 'github',
    repo: 'tinkertrain/juanpablo.studio',
    branch: 'main',
    base_url: 'https://juanpablo.studio',
    auth_endpoint: 'api/auth',
    commit_messages: {
      create: 'Create {{collection}} “{{slug}}”',
      update: 'Update {{collection}} “{{slug}}”',
      delete: 'Delete {{collection}} “{{slug}}”',
      uploadMedia: '[skip ci] Upload “{{path}}”',
      deleteMedia: '[skip ci] Delete “{{path}}”',
    },
  },
  // Run `npx decap-server` and load /admin/ from localhost to edit against
  // the local git repo instead of GitHub. Ignored in production.
  local_backend: true,
  // Artwork lives in src/assets so Astro can resize it at build time.
  // `public_folder` is the path written into frontmatter, which
  // src/utils/images.ts resolves.
  media_folder: 'src/assets/img',
  public_folder: '/src/assets/img',
  collections: [...SECTIONS.map(paintingCollection), pagesCollection],
};
