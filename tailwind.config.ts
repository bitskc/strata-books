import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        obsidian: {
          DEFAULT: "#111010",
          surface: "#1C1917",
          raised: "#252220",
          high: "#302C29",
        },
        amber: {
          DEFAULT: "#D4933A",
          light: "#F0B86A",
          dim: "#B87A2A",
          subtle: "#D4933A1A",
        },
        stone: {
          DEFAULT: "#EDE8E0",
          mid: "#9E968C",
          deep: "#5A534C",
        },
        sage: {
          DEFAULT: "#7A9E8A",
          light: "#A8C9B8",
        },
        graphite: "#2F2B27",
        // Legacy aliases so any missed hardcoded refs still resolve
        parchment: "#EDE8E0",
        ink: "#1C1917",
        gold: "#D4933A",
        "deep-brown": "#2F2B27",
        "warm-gray": "#9E968C",
        "muted-gold": "#B87A2A",
      },
      fontFamily: {
        serif: ["var(--font-dm-serif)", '"DM Serif Display"', "Georgia", "serif"],
        sans: ["var(--font-dm-sans)", '"DM Sans"', "system-ui", "sans-serif"],
        display: ["var(--font-dm-serif)", '"DM Serif Display"', "Georgia", "serif"],
      },
      borderRadius: {
        xl: "0.75rem",
        "2xl": "1rem",
      },
    },
  },
  plugins: [],
};

export default config;
