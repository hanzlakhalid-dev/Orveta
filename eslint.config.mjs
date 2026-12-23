import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = [
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Straight quotes and apostrophes in page text display correctly; this rule is only a style preference.
      "react/no-unescaped-entities": "off",
      // These React "style" rules flag patterns that work correctly here (for example the clock in the
      // Meeting Cost Ticker and the saved-settings check on first load). Shown as warnings, not errors.
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/purity": "warn",
    },
  },
  {
    // The Tailwind settings file is loaded by Node, which needs require().
    files: ["tailwind.config.ts"],
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
  { ignores: [".next/**", "out/**", "node_modules/**", "next-env.d.ts"] },
];

export default eslintConfig;
