/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: "var(--brand-primary)",
          dark: "var(--brand-dark)",
          secondary: "var(--brand-secondary)",
          border: "var(--brand-border)",
          soft: "var(--brand-soft)",
          "on-primary": "var(--brand-on-primary)",
        },
        ink: {
          DEFAULT: "#313131",
          muted: "#7C7C7C",
        },
        canvas: "#F6F6F6",
        "card-gray": "#F2F3F6",
        surface: "#FFFFFF",
        "check-border": "#A09C9C",
        "nav-surface": "#F4F4FF",
        accent: {
          yellow: "#F7DD90",
          "yellow-soft": "#FFF2CD",
        },
        coordinator: {
          dark: "#3C60AF",
          primary: "#3968D0",
          border: "#B8C6E5",
          soft: "#E9F1FD",
        },
        caregiver: {
          dark: "#64288F",
          secondary: "#9B82AD",
          primary: "#C077E0",
          border: "#D9B8E5",
          soft: "#F5EDFF",
        },
      },
      fontFamily: {
        serif: ["SourceSerif4_400Regular"],
        "serif-medium": ["SourceSerif4_500Medium"],
        "serif-medium-italic": ["SourceSerif4_500Medium_Italic"],
        "serif-semibold": ["SourceSerif4_600SemiBold"],
        "serif-bold": ["SourceSerif4_700Bold"],
        sans: ["Inter_400Regular"],
        "sans-medium": ["Inter_500Medium"],
        "sans-semibold": ["Inter_600SemiBold"],
        "sans-bold": ["Inter_700Bold"],
      },
      borderRadius: {
        compact: "16px",
        card: "20px",
        sheet: "24px",
        outlined: "25px",
        chip: "30px",
        pill: "40px",
        navbar: "57px",
      },
    },
  },
  plugins: [],
};
