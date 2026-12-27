export type TextMarkKind =
  | "highlight-red"
  | "highlight-yellow"
  | "highlight-green"
  | "bold"
  | "underline";

export interface StoredTextMark {
  id: string;
  text: string;
  kind: TextMarkKind;
}

const MARK_ATTR = "data-thinksy-mark-id";
const KIND_ATTR = "data-thinksy-mark-kind";

export function getMarkClassName(kind: TextMarkKind): string {
  switch (kind) {
    case "highlight-red":
      return "bg-rose-200/85 text-slate-900 rounded px-0.5 cursor-pointer transition hover:opacity-80";
    case "highlight-yellow":
      return "bg-amber-200/85 text-slate-900 rounded px-0.5 cursor-pointer transition hover:opacity-80";
    case "highlight-green":
      return "bg-emerald-200/85 text-slate-900 rounded px-0.5 cursor-pointer transition hover:opacity-80";
    case "bold":
      return "font-extrabold text-slate-950 cursor-pointer transition hover:bg-slate-200/70 rounded px-0.5";
    case "underline":
    default:
      return "underline decoration-2 decoration-blue-600 underline-offset-4 cursor-pointer transition hover:bg-blue-100/60 rounded px-0.5";
  }
}

export function loadStoredTextMarks(
  storageKey: string,
  legacyUnderlineKey?: string
): StoredTextMark[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (m) => m && typeof m.text === "string" && m.text.trim().length >= 2
        );
      }
    }
    // Migrasi otomatis dari format garis bawah lama jika ada
    if (legacyUnderlineKey) {
      const legacyRaw = localStorage.getItem(legacyUnderlineKey);
      if (legacyRaw) {
        const legacyArr = JSON.parse(legacyRaw);
        if (Array.isArray(legacyArr)) {
          const migrated: StoredTextMark[] = legacyArr
            .filter((t) => typeof t === "string" && t.trim().length >= 2)
            .map((text, idx) => ({
              id: `leg-${idx}-${Date.now()}`,
              text,
              kind: "underline",
            }));
          if (migrated.length > 0) {
            localStorage.setItem(storageKey, JSON.stringify(migrated));
            return migrated;
          }
        }
      }
    }
  } catch {}
  return [];
}

export function saveStoredTextMarks(
  storageKey: string,
  marks: StoredTextMark[]
): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(storageKey, JSON.stringify(marks));
  } catch {}
}

export function clearMarkSpansInDom(container: HTMLElement | null): void {
  if (!container) return;
  const spans = Array.from(container.querySelectorAll(`span[${MARK_ATTR}]`));
  spans.forEach((span) => {
    const parent = span.parentNode;
    if (!parent) return;
    while (span.firstChild) {
      parent.insertBefore(span.firstChild, span);
    }
    parent.removeChild(span);
    parent.normalize();
  });
}

function createMarkSpan(
  mark: StoredTextMark,
  onClickRemove: (markId: string) => void
): HTMLSpanElement {
  const span = document.createElement("span");
  span.setAttribute(MARK_ATTR, mark.id);
  span.setAttribute(KIND_ATTR, mark.kind);
  span.className = getMarkClassName(mark.kind);
  span.title = "Klik untuk menghapus tanda ini";
  span.addEventListener("click", (e) => {
    e.stopPropagation();
    onClickRemove(mark.id);
  });
  return span;
}

function isInsideSkippedElement(node: Node): boolean {
  let el: HTMLElement | null =
    node.nodeType === Node.ELEMENT_NODE
      ? (node as HTMLElement)
      : node.parentElement;
  while (el) {
    if (
      el.hasAttribute(MARK_ATTR) ||
      el.classList?.contains("katex") ||
      el.tagName === "BUTTON" ||
      el.tagName === "INPUT" ||
      el.tagName === "TEXTAREA" ||
      el.tagName === "SCRIPT" ||
      el.tagName === "STYLE"
    ) {
      return true;
    }
    el = el.parentElement;
  }
  return false;
}

export function applyStoredTextMarksToDom(
  container: HTMLElement | null,
  marks: StoredTextMark[],
  onClickRemove: (markId: string) => void
): void {
  if (!container) return;
  clearMarkSpansInDom(container);
  if (!marks || marks.length === 0) return;

  for (const mark of marks) {
    const snippet = (mark.text || "").trim();
    if (snippet.length < 2) continue;

    const walker = document.createTreeWalker(
      container,
      NodeFilter.SHOW_TEXT,
      null
    );
    const textNodes: Text[] = [];
    let current: Node | null;
    while ((current = walker.nextNode())) {
      if (!isInsideSkippedElement(current)) {
        textNodes.push(current as Text);
      }
    }

    for (const node of textNodes) {
      const val = node.nodeValue || "";
      const idx = val.indexOf(snippet);
      if (idx !== -1) {
        try {
          const range = document.createRange();
          range.setStart(node, idx);
          range.setEnd(node, idx + snippet.length);
          const span = createMarkSpan(mark, onClickRemove);
          range.surroundContents(span);
          break;
        } catch {
          // Skip jika range tidak bisa di-wrap
        }
      }
    }
  }
}

export function getValidSelectionText(container: HTMLElement | null): {
  text: string;
  rect: DOMRect | null;
} | null {
  if (!container || typeof window === "undefined") return null;
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0);
  if (!container.contains(range.commonAncestorContainer)) return null;
  if (isInsideSkippedElement(range.commonAncestorContainer)) return null;

  const text = sel.toString().replace(/\s+/g, " ").trim();
  if (text.length < 2 || text.length > 500) return null;

  const rect = range.getBoundingClientRect();
  return { text, rect };
}
