import type { Config } from "tailwindcss";
export default {
  content: ["./app/**/*.{js,ts,jsx,tsx}", "./components/**/*.{js,ts,jsx,tsx}"],
  theme: { extend: { colors: { ink: "#15324b", teal: "#15969A", sky: "#EAF5F7" } } },
  plugins: []
} satisfies Config;
