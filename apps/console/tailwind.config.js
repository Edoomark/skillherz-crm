/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          blue: "#3B5BDB",
          purple: "#7B3FC4",
          pink: "#E040A0",
          green: "#10B981",
          bg: "#F8F7FF",
          text: "#1A1A2E",
          muted: "#6B7280",
          light: "#9CA3AF",
          border: "#E5E7EB",
          "border-active": "#7B3FC4",
        },
      },
      fontFamily: {
        sans: [
          '"Plus Jakarta Sans"',
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          '"Segoe UI"',
          "Roboto",
          '"Helvetica Neue"',
          "Arial",
          "sans-serif",
        ],
      },
      borderRadius: {
        brand: "16px",
        "brand-sm": "10px",
      },
      boxShadow: {
        brand: "0 4px 24px rgba(59, 91, 219, 0.08)",
        "brand-lg": "0 12px 48px rgba(59, 91, 219, 0.15)",
      },
    },
  },
  plugins: [],
};
