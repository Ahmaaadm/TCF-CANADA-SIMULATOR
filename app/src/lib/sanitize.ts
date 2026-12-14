import sanitizeHtml from 'sanitize-html';

/** Keeps the reading document's formatting (paragraphs, bold, lists, alignment) and nothing executable. */
export function sanitizeDocumentHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: [
      'p', 'div', 'span', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'sup', 'sub', 'small',
      'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'hr',
      'table', 'thead', 'tbody', 'tr', 'th', 'td', 'img',
    ],
    allowedAttributes: {
      '*': ['class', 'style'],
      td: ['colspan', 'rowspan'],
      th: ['colspan', 'rowspan'],
      img: ['src', 'alt', 'width', 'height', 'class', 'style'],
    },
    // Only local images (downloaded by `npm run images`) or the original Vercel Blob storage of the source site.
    exclusiveFilter: (frame) =>
      frame.tag === 'img' &&
      !/^(\/media\/[\w/.-]+|https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\/[\w/.-]+)$/.test(frame.attribs.src ?? ''),
    allowedStyles: {
      '*': {
        'text-align': [/^(left|right|center|justify)$/],
        'font-weight': [/^(bold|[1-9]00)$/],
        'font-style': [/^(italic|normal)$/],
        'text-decoration': [/^(underline|none)$/],
        'max-width': [/^\d+(px|%|rem)$/],
        width: [/^\d+(px|%|rem)$/],
        height: [/^(auto|\d+(px|rem))$/],
      },
    },
  });
}
