// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require("eslint-config-expo/flat");

const ICON_MESSAGE = 'Import Icon from @/components/ui/Icon instead.';
const HAPTICS_MESSAGE = 'Use the wrappers in @/services/hapticsService instead.';
const COLOR_MESSAGE = 'Use a token from @/constants/colors; a literal does not follow dark mode.';

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ["dist/*"],
  },
  // Keep expo-symbols and expo-haptics behind their single wrappers.
  // Each package may only be imported from the one file that wraps it.
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", {
        paths: [
          { name: "expo-symbols", message: ICON_MESSAGE },
          { name: "expo-haptics", message: HAPTICS_MESSAGE },
        ],
      }],
    },
  },
  // A colour literal looks right in one appearance and breaks in the other.
  {
    files: ["src/app/**/*.{ts,tsx}", "src/components/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": ["error",
        { selector: "Literal[value=/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i]", message: COLOR_MESSAGE },
        { selector: "Literal[value=/^(rgb|hsl)a?\\(/i]", message: COLOR_MESSAGE },
        { selector: "Property[key.name=/[cC]olor$/] > Literal[value=/^(white|black|red|blue|green|gr[ae]y)$/i]", message: COLOR_MESSAGE },
      ],
    },
  },
  {
    files: ["src/components/ui/Icon.tsx"],
    rules: {
      "no-restricted-imports": ["error", {
        paths: [{ name: "expo-haptics", message: HAPTICS_MESSAGE }],
      }],
    },
  },
  {
    files: ["src/services/hapticsService*.ts"],
    rules: {
      "no-restricted-imports": ["error", {
        paths: [{ name: "expo-symbols", message: ICON_MESSAGE }],
      }],
    },
  },
]);
