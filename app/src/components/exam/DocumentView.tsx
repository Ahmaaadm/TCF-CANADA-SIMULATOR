'use client';

import { useCallback, useLayoutEffect, useRef, useState } from 'react';

interface Props {
  html: string | null; // sanitized document HTML
  text: string; // plain-text fallback
  savedHtml: string | undefined; // document HTML including the user's highlights
  onHighlightsChange: (html: string | null) => void;
  highlighterOn: boolean;
  onToggleHighlighter: () => void;
  quotes: string[]; // key passages, emphasized once the answer is revealed
  imageSrc: string | null;
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const textToHtml = (t: string) => t.split('\n').map((l) => `<p>${escapeHtml(l)}</p>`).join('');

function unwrap(el: Element) {
  const parent = el.parentNode;
  if (!parent) return;
  while (el.firstChild) parent.insertBefore(el.firstChild, el);
  parent.removeChild(el);
  parent.normalize();
}

function textNodesIn(root: Node, accept: (n: Text) => boolean): Text[] {
  const out: Text[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (accept(n as Text) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
  });
  while (walker.nextNode()) out.push(walker.currentNode as Text);
  return out;
}

/** Wraps [start, end) of a text node in a <mark>. */
function wrapRange(node: Text, start: number, end: number, className: string) {
  let target = node;
  if (end < target.length) target.splitText(end);
  if (start > 0) target = target.splitText(start);
  const mark = document.createElement('mark');
  mark.className = className;
  target.parentNode!.insertBefore(mark, target);
  mark.appendChild(target);
}

/** Same-length normalization (one char → one char) so indexes stay valid. */
const apos = (s: string) => s.replace(/[’‘]/g, "'").replace(/ /g, ' ');

export function DocumentView({ html, text, savedHtml, onHighlightsChange, highlighterOn, onToggleHighlighter, quotes, imageSrc }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const imageOnly = !html && !text.trim(); // some documents exist only as an image on the source site
  const [showImageToggle, setShowImage] = useState(false);
  const showImage = imageOnly || showImageToggle;
  const content = savedHtml ?? html ?? textToHtml(text);

  // The document is managed imperatively (highlights are DOM edits), so React never re-renders its inside.
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    root.innerHTML = content;
    for (const q of quotes) {
      const needle = apos(q.trim());
      if (needle.length < 8) continue;
      for (const node of textNodesIn(root, () => true)) {
        const i = apos(node.data).indexOf(needle); // same length as node.data: indexes match
        if (i >= 0) {
          wrapRange(node, i, i + needle.length, 'quote');
          break;
        }
      }
    }
  }, [content, quotes, showImage]);

  /** Document HTML with highlights, without the temporary key-passage marks. */
  const serialize = useCallback((): string | null => {
    const root = ref.current;
    if (!root) return null;
    const clone = root.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('mark.quote').forEach(unwrap);
    return clone.querySelector('mark.hl') ? clone.innerHTML : null;
  }, []);

  const highlightSelection = useCallback(() => {
    const root = ref.current;
    const sel = window.getSelection();
    if (!root || !sel || sel.rangeCount === 0 || sel.isCollapsed) return;
    const range = sel.getRangeAt(0);
    if (!root.contains(range.commonAncestorContainer)) return;
    const nodes = textNodesIn(root, (n) => range.intersectsNode(n) && !!n.data.trim() && !n.parentElement?.closest('mark.hl'));
    for (const node of nodes) {
      const start = node === range.startContainer ? range.startOffset : 0;
      const end = node === range.endContainer ? range.endOffset : node.length;
      if (start < end) wrapRange(node, start, end, 'hl');
    }
    sel.removeAllRanges();
    onHighlightsChange(serialize());
  }, [onHighlightsChange, serialize]);

  const onPointerUp = () => {
    if (highlighterOn) highlightSelection();
  };

  const onClick = (e: React.MouseEvent) => {
    if (!highlighterOn) return;
    const mark = (e.target as Element).closest('mark.hl');
    if (mark && window.getSelection()?.isCollapsed) {
      unwrap(mark);
      onHighlightsChange(serialize());
    }
  };

  const clearAll = () => {
    ref.current?.querySelectorAll('mark.hl').forEach(unwrap);
    onHighlightsChange(null);
  };

  const toolBtn =
    'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700';

  return (
    <div className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white shadow-sm">
      {!imageOnly && (
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-3 py-2" role="toolbar" aria-label="Surligneur">
        <span className="mr-1 text-xs font-bold uppercase tracking-wide text-amber-800">Surligneur</span>
        <button
          type="button"
          aria-pressed={highlighterOn}
          onClick={onToggleHighlighter}
          className={`${toolBtn} ${highlighterOn ? 'border-amber-500 bg-amber-100 text-amber-900' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}
          title="Activez puis sélectionnez du texte pour le surligner ; cliquez sur un surlignage pour l’effacer"
        >
          <span aria-hidden>🖍</span> {highlighterOn ? 'Activé' : 'Activer'}
        </button>
        <button type="button" onClick={highlightSelection} onMouseDown={(e) => e.preventDefault()} className={`${toolBtn} border-slate-300 bg-white text-slate-700 hover:bg-slate-50`}>
          Surligner la sélection
        </button>
        <button type="button" onClick={clearAll} disabled={!savedHtml} className={`${toolBtn} border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40`}>
          Tout effacer
        </button>
        {imageSrc && (
          <button type="button" onClick={() => setShowImage((v) => !v)} aria-pressed={showImage} className={`${toolBtn} ml-auto border-slate-300 bg-white text-slate-700 hover:bg-slate-50`}>
            {showImage ? 'Voir le texte' : 'Voir l’image'}
          </button>
        )}
      </div>
      )}
      {showImage ? (
        imageSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageSrc} alt="Document à lire (image)" className="m-3 h-auto max-w-[calc(100%-1.5rem)] rounded-lg border border-slate-200" />
        ) : (
          <p className="p-6 text-slate-600">Document indisponible.</p>
        )
      ) : (
        <div
          ref={ref}
          lang="fr"
          aria-label="Document à lire"
          onPointerUp={onPointerUp}
          onClick={onClick}
          className={`doc-content flex-1 space-y-3 overflow-auto px-5 py-5 text-[1.05rem] leading-relaxed text-slate-900 sm:px-7 ${highlighterOn ? 'doc-highlighting' : ''}`}
        />
      )}
    </div>
  );
}
