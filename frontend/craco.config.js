// craco.config.js
const path = require("path");

module.exports = {
  eslint: {
    configure: {
      extends: ["plugin:react-hooks/recommended"],
      rules: {
        "react-hooks/rules-of-hooks": "error",
        "react-hooks/exhaustive-deps": "warn",
      },
    },
  },
  webpack: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  devServer: (config) => {
    // In sviluppo locale le chiamate /api vanno a `netlify dev` (porta 8888).
    config.proxy = { "/api": { target: process.env.API_PROXY || "http://localhost:8888", changeOrigin: true } };
    return config;
  },
};
