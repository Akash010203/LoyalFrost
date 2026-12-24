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
        cobalt: {
          DEFAULT: "#0B7CFF",
          hover: "#0066E6",
          deep: "#004BB5",
        },
        ice: {
          top: "#DCE9F1",
          mid: "#BDD5E4",
          horizon: "#8FB1C8",
          deep: "#7C9FB7",
          slate: "#162536",
          nav: "#2F4558",
        },
      },
      fontFamily: {
        sans: ["var(--font-jakarta)", "Inter", "system-ui", "sans-serif"],
        serif: ["var(--font-cormorant)", "Playfair Display", "Georgia", "serif"],
      },
      boxShadow: {
        "ice-clear":
          "inset 0 1px 1px rgba(255, 255, 255, 0.65), 0 18px 40px -12px rgba(22, 54, 82, 0.16)",
        "ice-white": "0 24px 48px -12px rgba(20, 50, 78, 0.15)",
        cobalt: "0 14px 32px -8px rgba(11, 124, 255, 0.45)",
      },
    },
  },
  plugins: [],
};

export default config;
