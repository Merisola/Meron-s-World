/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,js}"],
  corePlugins: {
    preflight: false,
  },
  theme: {
    extend: {
      colors: {
        ink: "var(--ink)",
        surf: "var(--surf)",
        mute: "var(--mute)",
        line: "var(--line)",
        sun: "var(--sun)",
        // `sky` would overwrite Tailwind's default sky-* palette, so the
        // custom token is intentionally named `skyc`.
        skyc: "var(--sky)",
      },
      fontFamily: {
        display: ["Bricolage Grotesque", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
