// UI library: the share script. One module for every share-like control on a
// page, loaded by Blog.astro, Quote.astro and SectionHeading.astro; Astro
// bundles it once per page however many of them are used.
//
//   - Quote Share buttons (button[data-quote-share], built by quote.mjs): it
//     reveals them (they are rendered hidden, so without JS there is no dead
//     button) and sends the quote. A quote goes out as three lines of text:
//     its words in curly quotes, its citation, and the ORIGINAL source's URL,
//     never this site's. No `url` field: some share targets drop the text
//     when one is given. The analytics carry the citation and the message's
//     build-time hash (quote_version), never the quote's words.
//     On a draft (inside [data-draft], src/layouts/Blog.astro) they are
//     removed instead: a draft is not for sharing (intent 2026-12-27).
//   - Section links (a[data-section-link]): without JS a plain anchor; with
//     it, a click copies the section's full URL and updates the address bar
//     without the jump to the anchor.
//   - The toast that confirms a copy, created here if the page has none.
//
// Blog.astro's own post Share button uses the exported helpers.

// Native share on touch devices; desktop browsers also expose
// navigator.share, but there a copied text or link is what readers expect.
export const shareNatively = () => "share" in navigator && matchMedia("(pointer: coarse)").matches;

const TOAST_CLASS =
  "pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2 bg-[var(--text-primary)] px-4 py-2 font-mono text-xs uppercase tracking-[0.07em] text-[var(--bg-primary)]";

function toastElement(): HTMLElement {
  let toast = document.querySelector<HTMLElement>("[data-share-toast]");
  if (!toast) {
    toast = document.createElement("div");
    toast.setAttribute("role", "status");
    toast.setAttribute("data-share-toast", "");
    toast.className = TOAST_CLASS;
    toast.hidden = true;
    document.body.append(toast);
  }
  return toast;
}

let hideToast: ReturnType<typeof setTimeout> | undefined;

export function showToast(message: string) {
  const toast = toastElement();
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(hideToast);
  hideToast = setTimeout(() => {
    toast.hidden = true;
    toast.textContent = "";
  }, 2000);
}

// One GA4 `share` event per share, for a post and for a quote alike.
export function trackShare(
  method: "native" | "clipboard",
  content_type: string,
  item_id: string | undefined,
  extra: Record<string, string> = {},
) {
  // gtag exists only on the production hostname
  (window as any).gtag?.("event", "share", { method, content_type, item_id, ...extra });
}

function wireQuote(share: HTMLButtonElement) {
  if (share.closest("[data-draft]")) return share.remove();
  share.hidden = false;
  share.addEventListener("click", async () => {
    const { citation = "", text = "", quoteVersion = "" } = share.dataset;
    const native = shareNatively();
    trackShare(native ? "native" : "clipboard", "quote", citation, { quote_version: quoteVersion });

    if (native) {
      // a cancelled share sheet rejects; there is nothing to tell the reader
      await navigator.share({ text }).catch(() => {});
    } else {
      try {
        await navigator.clipboard.writeText(text);
        showToast("Quote copied");
      } catch {
        // clipboard refused (permissions, insecure context): nothing was copied
      }
    }
  });
}

function wireSectionLink(link: HTMLAnchorElement) {
  link.addEventListener("click", async (event) => {
    event.preventDefault();
    const url = `${location.origin}${location.pathname}${link.hash}`;
    history.replaceState(history.state, "", link.hash);
    try {
      await navigator.clipboard.writeText(url);
      showToast("Link copied");
    } catch {
      // clipboard refused (permissions, insecure context): the address bar still has the link
    }
  });
}

// Each control is wired once, however many times this runs.
function wire<T extends HTMLElement>(selector: string, fn: (el: T) => void) {
  for (const el of document.querySelectorAll<T>(selector)) {
    if (el.dataset.shareWired !== undefined) continue;
    el.dataset.shareWired = "";
    fn(el);
  }
}

wire<HTMLButtonElement>("figure[data-quote] button[data-quote-share]", wireQuote);
wire<HTMLAnchorElement>("a[data-section-link]", wireSectionLink);
