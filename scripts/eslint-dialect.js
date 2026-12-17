import { parseForESLint as parseWithBabel } from "@babel/eslint-parser";
import { analyze } from "@typescript-eslint/scope-manager";
import { builtinRules } from "eslint/use-at-your-own-risk";
import jsTokens from "js-tokens";

// ToilScript sources are TypeScript plus syntax that TypeScript parsers reject: decorators on
// functions, variables, enums and namespaces, and initializers on interface fields. The parser below
// hides that syntax from Babel and hands its tokens back to ESLint afterwards, so token based rules
// like `indent` still check it. Scopes come from typescript-eslint's scope manager, which unlike
// typescript-eslint's own parser does not need the JavaScript API TypeScript 7 no longer has.

const TRIVIA = new Set([
  "WhiteSpace",
  "LineTerminatorSequence",
  "MultiLineComment",
  "SingleLineComment",
  "HashbangComment"
]);

const TOKEN_TYPES = {
  IdentifierName: "Identifier",
  PrivateIdentifier: "PrivateIdentifier",
  NumericLiteral: "Numeric",
  StringLiteral: "String",
  NoSubstitutionTemplate: "Template",
  TemplateHead: "Template",
  TemplateMiddle: "Template",
  TemplateTail: "Template",
  RegularExpressionLiteral: "RegularExpression"
};

const MODIFIERS = new Set([ "export", "default", "declare" ]);

const UNDECORATABLE = new Set([
  "function",
  "const",
  "let",
  "var",
  "enum",
  "namespace",
  "module",
  "interface",
  "type"
]);

/** Splits source text into its significant tokens. */
function tokenize(text) {
  const tokens = [];
  let offset = 0;
  for (const { type, value } of jsTokens(text)) {
    const start = offset;
    offset += value.length;
    if (!TRIVIA.has(type)) tokens.push({ type, value, start, end: offset });
  }
  return tokens;
}

/** Skips the decorator at the specified token, returning the index of the token following it. */
function skipDecorator(tokens, index) {
  index += 2; // @name
  while (tokens[index]?.value == ".") index += 2;
  if (tokens[index]?.value != "(") return index;
  let depth = 0;
  do {
    if (tokens[index].value == "(") ++depth;
    else if (tokens[index].value == ")") --depth;
    ++index;
  } while (depth && index < tokens.length);
  return index;
}

/** Finds decorators on statements other than classes. */
function findStatementDecorators(tokens) {
  const found = [];
  for (let index = 0; index < tokens.length; ++index) {
    if (tokens[index].value != "@") continue;
    const first = index;
    while (tokens[index]?.value == "@") index = skipDecorator(tokens, index);
    let keyword = index;
    while (MODIFIERS.has(tokens[keyword]?.value)) ++keyword;
    if (UNDECORATABLE.has(tokens[keyword]?.value) && tokens[keyword + 1]?.type == "IdentifierName") {
      found.push({ tokens: tokens.slice(first, index), next: tokens[index] });
    }
    --index;
  }
  return found;
}

/** Finds initializers of interface fields. */
function findInterfaceInitializers(tokens) {
  const found = [];
  for (let index = 0; index < tokens.length; ++index) {
    if (tokens[index].value != "interface" || tokens[index + 1]?.type != "IdentifierName") continue;
    let braces = 0;
    let others = 0;
    let first = -1;
    for (; index < tokens.length; ++index) {
      const { value } = tokens[index];
      if (first >= 0 && braces == 1 && !others && (value == ";" || value == "}")) {
        found.push({ tokens: tokens.slice(first, index) });
        first = -1;
      }
      if (value == "{" && !others) ++braces;
      else if (value == "}" && !others && !--braces) break;
      else if (value == "(" || value == "[" || value == "<") ++others;
      else if (value == ")" || value == "]" || value == ">") --others;
      else if (value == ">>") others -= 2;
      else if (value == "=" && braces == 1 && !others) first = index;
    }
  }
  return found;
}

/** Creates a function obtaining the ESLint location of an offset. */
function createLocator(text) {
  const lineStarts = [ 0 ];
  for (const { index, 0: lineBreak } of text.matchAll(/\r\n|[\r\n\u2028\u2029]/g)) {
    lineStarts.push(index + lineBreak.length);
  }
  return offset => {
    const line = lineStarts.findLastIndex(start => start <= offset);
    return { line: line + 1, column: offset - lineStarts[line] };
  };
}

function parseForESLint(text, options) {
  const tokens = tokenize(text);
  const decorators = findStatementDecorators(tokens);
  const hidden = [ ...decorators, ...findInterfaceInitializers(tokens) ];

  let visibleText = text;
  for (const { tokens } of hidden) {
    const start = tokens[0].start;
    const end = tokens.at(-1).end;
    visibleText = visibleText.slice(0, start)
      + text.slice(start, end).replace(/[^\r\n]/g, " ")
      + visibleText.slice(end);
  }

  const result = parseWithBabel(visibleText, {
    ...options,
    requireConfigFile: false,
    babelOptions: {
      babelrc: false,
      configFile: false,
      parserOpts: {
        errorRecovery: true, // duplicate declarations and the like are up to the compiler
        plugins: [
          [ "typescript", { dts: options.filePath.endsWith(".d.ts") } ],
          "decorators"
        ]
      }
    }
  });
  const { ast, visitorKeys } = result;

  if (hidden.length) {
    const locate = createLocator(text);
    for (const { tokens } of hidden) {
      for (const { type, value, start, end } of tokens) {
        ast.tokens.push({
          type: TOKEN_TYPES[type] ?? "Punctuator",
          value,
          start,
          end,
          range: [ start, end ],
          loc: { start: locate(start), end: locate(end) }
        });
      }
    }
    ast.tokens.sort((a, b) => a.start - b.start);

    // A declaration starts at its decorators, unless it is exported
    const starts = new Map();
    for (const { tokens, next } of decorators) {
      if (next.value != "export") starts.set(next.start, tokens[0].start);
    }
    const visit = node => {
      const start = starts.get(node.range[0]);
      if (start != null) {
        node.start = node.range[0] = start;
        node.loc.start = locate(start);
      }
      for (const key of visitorKeys[node.type] ?? []) {
        for (const child of [ node[key] ].flat()) {
          if (child) visit(child);
        }
      }
    };
    visit(ast);
  }

  return { ...result, scopeManager: analyze(ast, { sourceType: "module" }) };
}

/** Parses ToilScript for ESLint. */
export const parser = {
  meta: { name: "toilscript" },
  parseForESLint
};

const noUnusedVars = builtinRules.get("no-unused-vars");

const SELF_CONTAINED = new Set([
  "TSInterfaceDeclaration",
  "TSTypeAliasDeclaration",
  "TSModuleDeclaration",
  "TSEnumDeclaration"
]);

/** Tests if a declaration is, or is contained in, a `declare`d namespace. */
function isDeclared(node) {
  for (; node; node = node.parent) {
    if (node.type == "TSModuleDeclaration" && node.declare) return true;
  }
  return false;
}

/** Tests if the body of a file or namespace lists its exports, instead of exporting everything. */
function hasExportList({ type, body }) {
  const statements = type == "Program" ? body : body?.body ?? [];
  return statements.some(({ type, declaration }) =>
    type == "ExportNamedDeclaration" && !declaration ||
    type == "ExportDefaultDeclaration" && declaration.type == "Identifier" ||
    type == "ExportAllDeclaration" ||
    type == "TSExportAssignment"
  );
}

/** Tests if the variables of a scope are members or exports without saying so. */
function isImplicitlyUsed({ type, block }, isDefinitionFile) {
  switch (type) {
    case "tsEnum":
    case "mappedType": return true;
    case "module":
    case "tsModule": return (isDefinitionFile || isDeclared(block)) && !hasExportList(block);
  }
  return false;
}

/** Tests if a reference uses a variable, rather than its type or the declaration itself. */
function isUse({ identifier, isValueReference }, { defs }) {
  if (defs.some(({ node }) =>
    SELF_CONTAINED.has(node.type) &&
    node.range[0] <= identifier.range[0] && identifier.range[1] <= node.range[1]
  )) return false;
  if (defs.some(({ type }) => type == "ImportBinding")) return true;
  let { parent } = identifier;
  while (parent.type == "TSQualifiedName") ({ parent } = parent);
  return parent.type != "TSTypeQuery" && (isValueReference || !defs.some(({ type }) => type == "Variable"));
}

/**
 * Stands in for typescript-eslint's plugin, which needs the JavaScript API TypeScript 7 no longer
 * has. Its only rule in use is ESLint's own `no-unused-vars` plus knowledge of TypeScript.
 */
export const plugin = {
  meta: { name: "toilscript" },
  rules: {
    "no-unused-vars": {
      ...noUnusedVars,
      create(context) {
        const { "Program:exit": check, ...listeners } = noUnusedVars.create(context);
        return {
          ...listeners,
          "Program:exit"(program) {
            const { scopes } = context.sourceCode.scopeManager;
            const isDefinitionFile = context.filename.endsWith(".d.ts");
            const references = new Map();
            for (const scope of scopes) {
              const implicitlyUsed = isImplicitlyUsed(scope, isDefinitionFile);
              for (const variable of scope.variables) {
                if (implicitlyUsed && variable.defs.every(({ type }) => type != "ImportBinding")) {
                  variable.eslintUsed = true;
                }
                references.set(variable, variable.references);
                variable.references = variable.references.filter(reference => isUse(reference, variable));
              }
            }
            try {
              check(program);
            } finally {
              for (const [ variable, original ] of references) variable.references = original;
            }
          }
        };
      }
    }
  }
};
