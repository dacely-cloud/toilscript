import eslint from "@eslint/js";
import { defineConfig } from "eslint/config";
import globals from "globals";
import { parser, plugin } from "./scripts/eslint-dialect.js";

export default defineConfig(
    {
      ignores: [
        "node_modules/**",
        "dist/**",
        "build/**",
        "out/**",
        ".github/**",
        "tests/parser/**"
      ]
    },


    eslint.configs.recommended,

    // === General rules =========================================================

    {
      languageOptions: {
        ecmaVersion: "latest",
        sourceType: "module",
        globals: {
          "globalThis": "readonly",
          "BigInt64Array": "readonly",
          "BigUint64Array": "readonly",
          "WebAssembly": "readonly",
          "FinalizationRegistry": "readonly",
          "fetch": "readonly",
          "URL": "readonly",
          "console": "readonly"
        }
      },
      rules: {
        // Omitted semicolons are hugely popular, yet within the compiler it makes
        // sense to be better safe than sorry.
        "semi": "error",

        // Our code bases uses 2 spaces for indentation, and we enforce it here so
        // files don't mix spaces, tabs or different indentation levels.
        "indent": ["error", 2, {
          "SwitchCase": 1,
          "VariableDeclarator": "first",
          "offsetTernaryExpressions": true,
          "ignoredNodes": [ // FIXME: something's odd here
            "ConditionalExpression > *",
            "ConditionalExpression > * > *",
            "ConditionalExpression > * > * > *"
          ]
        }],

        // This is mostly visual style, making comments look uniform.
        "spaced-comment": ["error", "always", {
          "markers": ["/"],   // triple-slash
          "exceptions": ["/"] // all slashes
        }],

        // This tends to be annoying as it encourages developers to make everything
        // that is never reassigned a 'const', sometimes semantically incorrect so,
        // typically leading to huge diffs in follow-up PRs modifying affected code.
        "prefer-const": "off",

        // It is perfectly fine to declare top-level variables with `var`, yet this
        // rule doesn't provide configuration options that would help.
        "no-var": "off",
        "no-useless-assignment": "off",
        "no-unassigned-vars": "off",
        "preserve-caught-error": "off",

        // Quite often, dealing with multiple related cases at once or otherwise
        // falling through is exactly the point of using a switch.
        "no-fallthrough": "off",

        // Typical false-positives here are `do { ... } while (true)` statements or
        // similar, but the only option provided here is not checking any loops.
        "no-constant-condition": ["error", {checkLoops: false}],

        // Functions are nested in blocks occasionally, and there haven't been any
        // problems with this so far, so turning the check off.
        "no-inner-declarations": "off",

        // Disabled here, but enabled again for JavaScript files.
        "no-unused-vars": "off",
      }
    },

    // === JavaScript rules ====================================================

    {
      files: [
        "**/*.js",
        "**/*.cjs",
        "bin/*"
      ],
      languageOptions: {
        globals: {
          ...globals.browser,
          ...globals.amd,
          ...globals.node,
          ...globals.es6
        }
      },
      rules: {
        // Enforcing to remove function parameters on stubs makes code less
        // maintainable, so we instead allow unused function parameters.
        "no-unused-vars": [
          "warn", {
            "vars": "local",
            "args": "none",
            "ignoreRestSiblings": false
          }
        ],

        "no-loss-of-precision": "error",
      }
    },

    // === TypeScript rules ====================================================

    {
      files: [
        "**/*.ts"
      ],
      languageOptions: {
        parser
      },
      plugins: {
        // Named after the plugin it stands in for, so that disable directives remain valid
        "@typescript-eslint": plugin
      },
      rules: {
        // Interferes with tests and 64-bit literals
        "no-loss-of-precision": "off",

        // TypeScript handles this
        "no-redeclare": "off",

        // Disabled here, but enabled again for TypeScript files.
        "@typescript-eslint/no-unused-vars": "off"
      }
    },

    {
      files: [
        "**/*.ts"
      ],
      rules: {
        // Enforcing to remove function parameters on stubs makes code less
        // maintainable, so we instead allow unused function parameters.
        "@typescript-eslint/no-unused-vars": [
          "warn", {
            "vars": "local",
            "varsIgnorePattern": "^[A-Z](?:From|To)?$", // ignore type params
            "args": "none",
            "ignoreRestSiblings": false
          }
        ]
      }
    },

    // === ToilScript rules (extends TypeScript rules) =====================

    {
      files: [
        "**/assembly/**/*.ts",
        "src/**/*.ts",
        "lib/parse/src/**/*.ts"
      ],
      rules: {
        // ToilScript has its own globals
        "no-undef": "off"
      }
    },

    // === Compiler rules (extends ToilScript rules) =======================

    {
      files: [
        "src/**/*.ts",
        "std/assembly/**/*.ts"
      ],
      rules: {
        // There is an actual codegen difference here - TODO: revisit
        "no-cond-assign": "off",

        // The compiler has its own `Function` class for example
        "no-shadow-restricted-names": "off"
      }
    },

    // === Standard Library rules (extends ToilScript rules) ===============

    {
      files: [
        "std/assembly/**/*.ts"
      ],
      rules: {
        // We are implementing with --noLib, so we shadow all the time
        "no-shadow-restricted-names": "off"
      }
    },

    // === Standard Definition rules (extends TypeScript rules) ================

    {
      files: [
        "std/**/*.d.ts"
      ],
      rules: {
        // Definition files have their own globals
        "no-undef": "off"
      }
    },

    // === Other Definition rules ==============================================

    {
      files: [
        "**/*.d.ts"
      ],
      rules: {
        // Definition files have their own globals
        "no-undef": "off"
      }
    },

    // === Test rules (extends TypeScript rules) ===============================

    {
      files: [
        "./tests/compiler/**/*.ts",
        "./lib/loader/tests/assembly/**/*.ts"
      ],
      rules: {
        // Test files have their own globals
        "no-undef": "off",

        // Tests typically include unusual code patterns on purpose. This is
        // very likely not an extensive list, but covers what's there so far.
        "no-empty": "off",
        "no-cond-assign": "off",
        "no-compare-neg-zero": "off",
        "no-inner-declarations": "off",
        "no-constant-condition": "off",
        "no-constant-binary-expression": "off",
        "no-const-assign": "off",
        "no-this-before-super": "off",
        "no-unreachable": "off",
        "no-dupe-class-members": "off",
        "no-dupe-args": "off",
        "constructor-super": "off",
        "use-isnan": "off",
        "@typescript-eslint/no-unused-vars": "off"
      }
    },
);
