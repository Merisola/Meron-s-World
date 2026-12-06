// The "Read as a normal page" document is kept byte-for-byte identical to the
// original PORT string. The custom ?raw plugin escapes it before bundling.
import { gsap } from "gsap";
import { CONTACT_ENDPOINT, SUPABASE_KEY } from "./backend";
import { C } from "./content";
import { $ } from "./dom";
import plainTemplate from "./plain/plain.html?raw";

// Test-build-only hook. Production builds DCE this branch and check-dist
// rejects any occurrence of the identifier in dist/index.html.
if (
  import.meta.env.MODE === "test" &&
  new URLSearchParams(location.search).has("__plain")
) {
  window.__PLAIN_TEMPLATE__ = plainTemplate;
}

/**
 * The legacy contact form lives inside the hash-locked plain document. Wire it
 * from the parent instead of editing plain.html: the document stays
 * byte-for-byte identical to the legacy PORT string.
 */
function wireContactForm(frame: HTMLIFrameElement): void {
  if (!CONTACT_ENDPOINT) return;

  const win = frame.contentWindow;
  const doc = win?.document;
  const form = doc?.getElementById("cf") as HTMLFormElement | null;
  if (!win || !doc || !form || form.dataset.backend === "1") return;
  form.dataset.backend = "1";

  const status = doc.getElementById("cs");
  const button = form.querySelector(
    'button[type="submit"]',
  ) as HTMLButtonElement | null;
  const initialLabel = button?.textContent ?? "Send message";

  const honeypot = doc.createElement("input");
  honeypot.type = "text";
  honeypot.name = "website";
  honeypot.tabIndex = -1;
  honeypot.autocomplete = "off";
  honeypot.setAttribute("aria-hidden", "true");
  honeypot.className = "cf-hp";

  const started = doc.createElement("input");
  started.type = "hidden";
  started.name = "t";
  started.value = String(Date.now());

  form.append(honeypot, started);

  const style = doc.createElement("style");
  style.textContent =
    ".cf-hp{position:absolute!important;left:-9999px!important;top:auto!important;width:1px!important;height:1px!important;overflow:hidden!important;clip:rect(0 0 0 0)!important;white-space:nowrap!important}";
  doc.head.append(style);

  const mark = (name: string, invalid: boolean): void => {
    const field = form.elements.namedItem(name) as HTMLElement | null;
    if (!field) return;
    field.classList.toggle("err", invalid);
    field.setAttribute("aria-invalid", String(invalid));
  };

  const showSuccess = (): void => {
    form.reset();
    started.value = String(Date.now());
    if (status) {
      status.textContent = "Message sent. I'll reply within two working days.";
    }
  };

  const send = async (): Promise<void> => {
    form.dataset.sending = "1";
    if (button) {
      button.disabled = true;
      button.textContent = "Sending…";
    }
    if (status) status.textContent = "Sending…";

    try {
      const data = new FormData(form);
      const response = await fetch(CONTACT_ENDPOINT, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          apikey: SUPABASE_KEY,
        },
        body: JSON.stringify({
          name: String(data.get("n") ?? "").trim(),
          email: String(data.get("e") ?? "").trim(),
          message: String(data.get("m") ?? "").trim(),
          subject: C.contact?.form?.subject ?? "Portfolio contact message",
          website: String(data.get("website") ?? ""),
          t: Number(data.get("t")),
        }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        const error = String((payload as any)?.error ?? "");
        if (response.status === 429 || error === "rate_limited") {
          throw new Error("rate_limited");
        }
        if (error === "too_fast") throw new Error("too_fast");
        throw new Error("failed");
      }

      showSuccess();
    } catch (error) {
      const code = error instanceof Error ? error.message : "failed";
      if (status) {
        status.textContent =
          code === "rate_limited"
            ? "Too many messages from here. Please try again later."
            : code === "too_fast"
              ? "Please take a moment before sending."
              : `Could not send right now. Please email ${C.contact?.email ?? ""}.`;
      }
    } finally {
      form.dataset.sending = "0";
      if (button) {
        button.disabled = false;
        button.textContent = initialLabel;
      }
    }
  };

  // Capture phase: stop the legacy mailto handler before it runs.
  doc.addEventListener(
    "submit",
    (event) => {
      if (event.target !== form) return;
      event.preventDefault();
      event.stopImmediatePropagation();

      if (form.dataset.sending === "1") return;

      const data = new FormData(form);
      const name = String(data.get("n") ?? "").trim();
      const email = String(data.get("e") ?? "").trim();
      const message = String(data.get("m") ?? "").trim();

      // Honeypot: pretend success, but do not send anything.
      if (String(data.get("website") ?? "").trim()) {
        showSuccess();
        return;
      }

      const invalid: Array<[string, boolean]> = [
        ["n", !name],
        ["e", !/^\S+@\S+\.\S+$/.test(email)],
        ["m", !message],
      ];
      let first: HTMLElement | null = null;
      for (const [key, bad] of invalid) {
        mark(key, bad);
        if (bad && !first) {
          first = form.elements.namedItem(key) as HTMLElement | null;
        }
      }

      if (first) {
        if (status) {
          status.textContent = "Please fill in the highlighted fields.";
        }
        first.focus();
        return;
      }

      const age = Date.now() - Number(data.get("t"));
      if (!Number.isFinite(age) || age < 2500) {
        if (status) status.textContent = "Please take a moment before sending.";
        return;
      }

      void send();
    },
    true,
  );
}

export function openPlain(n?: unknown): void {
  const pv = $("#pv");
  pv.innerHTML = "";
  const f = document.createElement("iframe");
  f.title = "Portfolio";
  // Set srcdoc as a property, never as an attribute string: this avoids quote
  // and ampersand escaping bugs in the embedded document.
  f.srcdoc = plainTemplate.replace("/*C*/null", () =>
    JSON.stringify(C).replace(/</g, "\u003c"),
  );
  pv.append(f);
  f.onload = () => {
    wireContactForm(f);
    if (
      typeof n === "number" &&
      f.contentWindow &&
      (f.contentWindow as any).openProject
    ) {
      (f.contentWindow as any).openProject(n);
    }
    if (n === "contact" && f.contentWindow) {
      const c = f.contentWindow.document.getElementById("contact");
      if (c) c.scrollIntoView();
    }
  };
  const b = document.createElement("button");
  b.className = "btn";
  b.textContent = "← Back to the world";
  b.onclick = () => {
    pv.style.display = "none";
    pv.innerHTML = "";
  };
  pv.append(b);
  pv.style.display = "block";
  if (window.gsap)
    gsap.fromTo(
      pv,
      { clipPath: "circle(0% at 50% 100%)" },
      {
        clipPath: "circle(150% at 50% 100%)",
        duration: 0.9,
        ease: "power3.inOut",
        clearProps: "clipPath",
      },
    );
  $("#start").style.display = "none";
}
