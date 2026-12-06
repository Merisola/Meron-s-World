/**
 * Escapes sequences that would terminate or confuse the inline <script> that
 * vite-plugin-singlefile produces. Applied to rendered chunks before the
 * single-file plugin inlines them.
 */
export function createInlineScriptEscapePlugin() {
  return {
    name: "inline-script-escape",
    enforce: "post",
    apply: "build",
    /**
     * @param {string} code
     * @returns {{ code: string, map: null } | null}
     */
    renderChunk(code) {
      // Chunk code is JavaScript, so `\/` and `\x3C` both evaluate back to the
      // original characters inside strings, regexes and template literals.
      const next = code
        .replace(/<\/script/gi, (match) => "<\\/" + match.slice(2))
        .replace(/<!--/g, "\\x3C!--");
      return next === code ? null : { code: next, map: null };
    },
  };
}
