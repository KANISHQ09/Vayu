import type { Config } from "tailwindcss";

const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: token("ink"),
        soft: token("soft"),
        faint: token("faint"),
        canvas: token("canvas"),
        panel: token("panel"),
        raised: token("raised"),
        line: token("line"),
        dawn: token("dawn"),
        clear: token("clear"),
      },
      fontFamily: {
        display: ["var(--font-display)", "var(--font-deva)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "var(--font-deva)", "system-ui", "sans-serif"],
      },
      borderRadius: { xl2: "1.25rem", xl3: "1.75rem" },
    },
  },
  plugins: [],
} satisfies Config;
