// Owner-only settings. Loaded after bootWorld(); it is a side-effect-free
// module at import time and only touches the DOM from initOwner().
import { C } from "./content";
import { $ } from "./dom";

export function initOwner(pristine: HTMLElement): void {
  (async () => {
    let own = false;
    let art: any = null;
    try {
      if (window.claude) {
        const u = await window.claude.use("user");
        own = !!(u && (await u.isOwner()));
        if (own) art = await window.claude.use("artifact");
      }
    } catch (x) {}

    if (!own) return;

    const el = (t: string, x?: string, f?: () => void): any => {
      const n = document.createElement(t);
      if (x) n.textContent = x;
      if (f) n.onclick = f;
      return n;
    };

    const g = el("button", "⚙");
    g.id = "gear";
    g.title = "Site settings (only you can see this)";
    g.setAttribute("aria-label", "Open site settings");

    const adm = el("div");
    adm.id = "adm";
    adm.setAttribute("role", "dialog");
    adm.setAttribute("aria-label", "Site settings");

    ["keydown", "keyup"].forEach((k) =>
      adm.addEventListener(k, (e) => e.stopPropagation()),
    );

    $("#ui").append(g, adm);

    let draft = JSON.parse(JSON.stringify(C));
    let tab = "form";
    const body = el("div");
    const msg = el("p");
    msg.className = "note";

    const shrink = (file: File) =>
      new Promise<string>((res, rej) => {
        const r = new FileReader();
        r.onload = () => {
          const i = new Image();
          i.onload = () => {
            const s = Math.min(1, 1200 / Math.max(i.width, i.height));
            const c = document.createElement("canvas");
            c.width = Math.round(i.width * s);
            c.height = Math.round(i.height * s);
            c.getContext("2d").drawImage(i, 0, 0, c.width, c.height);
            res(c.toDataURL("image/jpeg", 0.82));
          };
          i.onerror = rej;
          i.src = r.result as string;
        };
        r.onerror = rej;
        r.readAsDataURL(file);
      });

    function inp(o: any, k: string, host: any, lab?: string) {
      const v = o[k];
      const long =
        typeof v === "string" && (v.length > 60 || v.includes("\n"));
      if (lab) host.append(el("label", lab));
      const i = el(long ? "textarea" : "input");
      i.value = v;
      if (long) i.rows = 3;
      if (typeof v === "number") i.type = "number";
      i.oninput = () => {
        o[k] = typeof v === "number" ? +i.value : i.value;
      };
      host.append(i);
    }

    function form(o: any, host: any, lab: string) {
      const fs = el("fieldset");
      fs.append(el("legend", lab));
      if (lab === "images" && Array.isArray(o)) {
        o.forEach((s: string, i: number) => {
          const r = el("div");
          r.className = "row";
          const im = el("img");
          im.src = s;
          im.style.cssText = "height:70px;border-radius:8px;display:block";
          r.append(
            im,
            el("button", "Remove", () => {
              o.splice(i, 1);
              draw();
            }),
          );
          fs.append(r);
        });
        const f = el("input");
        f.type = "file";
        f.accept = "image/*";
        f.multiple = true;
        f.onchange = async () => {
          for (const file of f.files) o.push(await shrink(file));
          draw();
        };
        fs.append(el("label", "Add pictures"), f);
        host.append(fs);
        return;
      }
      if (Array.isArray(o)) {
        o.forEach((v, i) => {
          const r = el("div");
          r.className = "row";
          if (v && typeof v === "object") form(v, r, "#" + (i + 1));
          else inp(o, String(i), r, "#" + (i + 1));
          r.append(
            el("button", "Remove", () => {
              o.splice(i, 1);
              draw();
            }),
          );
          fs.append(r);
        });
        fs.append(
          el("button", "+ Add", () => {
            const t = o[o.length - 1];
            {
              const c =
                t && typeof t === "object" ? JSON.parse(JSON.stringify(t)) : "";
              if (c && c.images) c.images = [];
              o.push(c);
              draw();
            }
          }),
        );
      } else
        for (const k in o) {
          const v = o[k];
          if (v && typeof v === "object") form(v, fs, k);
          else inp(o, k, fs, k);
        }
      host.append(fs);
    }

    function draw() {
      body.textContent = "";
      if (tab === "json") {
        const t = el("textarea");
        t.rows = 24;
        t.value = JSON.stringify(draft, null, 1);
        t.oninput = () => {
          try {
            draft = JSON.parse(t.value);
            msg.textContent = "";
          } catch (x) {
            msg.textContent = "Invalid JSON: not applied yet.";
          }
        };
        body.append(t);
      } else form(draft, body, "Site content");
    }

    async function save() {
      if (import.meta.env.DEV) {
        msg.textContent = "Publishing is only available in a production build.";
        return;
      }
      if (!art) {
        msg.textContent = "Publishing is not available in this view.";
        return;
      }
      msg.textContent = "Publishing…";
      try {
        // Publish from the pristine pre-boot clone: the live DOM already has
        // the injected HUD and a WebGL canvas, and cloning it would make the
        // published page render a second copy of both.
        const d = pristine.cloneNode(true) as HTMLElement;
        d.querySelector("#ui").textContent = "";
        d.querySelectorAll("canvas").forEach((n) => n.remove());
        d.querySelector("#content").textContent = JSON.stringify(
          draft,
        ).replace(/</g, "\\u003c");
        await art.publish("<!DOCTYPE html>\n" + d.outerHTML);
      } catch (x) {
        msg.textContent =
          x && x.code === "conflict"
            ? "Someone published first. Reload and try again."
            : "Could not publish: " + ((x && (x.message || x.code)) || "unknown error");
      }
    }

    const hd = el("div");
    hd.append(el("b", "Site settings"));
    const nt = el(
      "p",
      "Only you can see this. Changes go live for everyone when you publish.",
    );
    nt.className = "note";
    hd.append(nt);
    (
      [
        ["Publish", save],
        ["Form", () => {
          tab = "form";
          draw();
        }],
        ["JSON", () => {
          tab = "json";
          draw();
        }],
        ["Discard", () => {
          draft = JSON.parse(JSON.stringify(C));
          draw();
        }],
        ["Close", () => adm.classList.remove("open")],
      ] as Array<[string, () => void]>
    ).forEach(([n, f]) => hd.append(el("button", n, f)));

    adm.append(hd, msg, body);
    g.onclick = () => {
      adm.classList.toggle("open");
      draw();
    };
  })();
}
