import { spawnSync } from "child_process";
import fs from "fs";
import { globSync } from "glob";
import { createRequire } from "module";
import os from "os";
import pathUtil from "path";
import { SyntaxKind, isTypeNode } from "typescript/unstable/ast";
import { API } from "typescript/unstable/sync";
import { fileURLToPath } from 'url';
import { debuglog } from "util";

const __dirname = pathUtil.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const tsc = pathUtil.join(pathUtil.dirname(require.resolve("typescript/package.json")), "bin", "tsc");
const debug = debuglog("dts");

/**
 * A TypeScript session for one definition bundle. The TypeScript 7 API reads programs and syntax
 * trees and prints nodes, but does not emit, so declarations are emitted by `tsc` into a temporary
 * directory that only lives as long as the session.
 */
class Compiler {
  static run(callback) {
    const compiler = new Compiler();
    try {
      return callback(compiler);
    } finally {
      compiler.close();
    }
  }

  constructor() {
    this.tempDir = fs.realpathSync(fs.mkdtempSync(pathUtil.join(os.tmpdir(), "toilscript-dts-")));
    this.numDirs = 0;
    this.api = new API({ cwd: pathUtil.resolve(__dirname, "..") });
    this.snapshots = [];
  }

  close() {
    try {
      for (const snapshot of this.snapshots) snapshot.dispose();
      this.api.close();
    } finally {
      fs.rmSync(this.tempDir, { recursive: true, force: true });
    }
  }

  /** Creates an empty temporary directory. */
  createDir() {
    const dir = pathUtil.join(this.tempDir, String(this.numDirs++));
    fs.mkdirSync(dir);
    return dir;
  }

  /** Writes a temporary project, returning the path to its `tsconfig.json`. */
  writeProject(dir, config) {
    const configFile = pathUtil.join(dir, "tsconfig.json");
    fs.writeFileSync(configFile, JSON.stringify(config));
    return configFile;
  }

  /** Opens the project of the specified `tsconfig.json`. */
  openProject(configFile) {
    const snapshot = this.api.updateSnapshot({ openProjects: [ configFile ] });
    this.snapshots.push(snapshot);
    const project = snapshot.getProject(configFile);
    if (!project) throw new Error(`Unable to open project "${configFile}"`);
    return project;
  }

  /** Opens the declaration files in the specified directory for their syntax only. */
  openDeclarations(dir) {
    return this.openProject(this.writeProject(dir, {
      compilerOptions: { noLib: true, noResolve: true, types: [] },
      include: [ "**/*.d.ts" ]
    }));
  }

  /** Parses declaration source text, returning its source file and the project containing it. */
  parseDeclaration(text) {
    const dir = this.createDir();
    const filename = pathUtil.join(dir, "source.d.ts");
    fs.writeFileSync(filename, text);
    const project = this.openDeclarations(dir);
    return { project, sourceFile: project.program.getSourceFile(filename) };
  }

  /** Emits the declarations of the specified project, returning the directory containing them. */
  emitDeclarations(configFile) {
    const outDir = this.createDir();
    const { status, stdout, stderr, error } = spawnSync(process.execPath, [
      tsc,
      "--project", configFile,
      "--declaration",
      "--emitDeclarationOnly",
      "--outDir", outDir,
      "--pretty", "false"
    ], { encoding: "utf8" });
    if (error) throw error;
    if (status !== 0) {
      const failure = new Error(`Declaration generation failed\n${stdout}${stderr}`);
      failure.name = "EmitterError";
      throw failure;
    }
    return outDir;
  }
}

// © 2015-2019 SitePen, Inc. New BSD License.
// see: https://github.com/SitePen/dts-generator
const generate = (() => {
  // declare some constants so we don't have magic integers without explanation
  const DTS = ".d.ts";
  const DTSLEN = DTS.length;

  function processTree(sourceFile, replacer) {
    let code = "";
    let cursorPosition = 0;
    function skip(node) {
      cursorPosition = node.end;
    }
    function readThrough(node) {
      code += sourceFile.text.slice(cursorPosition, node.pos);
      cursorPosition = node.pos;
    }
    function visit(node) {
      readThrough(node);
      const replacement = replacer(node);
      if (replacement != null) {
        code += replacement;
        skip(node);
      } else {
        node.forEachChild(visit);
      }
    }
    visit(sourceFile);
    code += sourceFile.text.slice(cursorPosition);
    return code;
  }

  const isNodeKind = kind => value => value?.kind === kind;
  const isNodeKindImportDeclaration = isNodeKind(SyntaxKind.ImportDeclaration);
  const isNodeKindStringLiteral = isNodeKind(SyntaxKind.StringLiteral);
  const isNodeKindExportDeclaration = isNodeKind(SyntaxKind.ExportDeclaration);
  const isNodeKindModuleDeclaration = isNodeKind(SyntaxKind.ModuleDeclaration);

  function generate(compiler, options) {
    let tsconfigFilename;
    if (options.project) {
      // if project is a directory, assume we want tsconfig.json in that directory.  If it is a
      // file, though use that as our tsconfig.json.  This allows for projects that have more than
      // one tsconfig.json file.
      tsconfigFilename = fs.lstatSync(options.project).isDirectory()
        ? pathUtil.join(options.project, "tsconfig.json")
        : options.project;
      if (!fs.existsSync(tsconfigFilename)) {
        debug(`No "tsconfig.json" found at "${tsconfigFilename}"!`);
        throw new Error("Unable to resolve configuration.");
      }
    } else {
      tsconfigFilename = compiler.writeProject(compiler.createDir(), {
        compilerOptions: { target: "esnext", rootDir: options.baseDir, skipLibCheck: true },
        files: options.files
      });
    }
    debug(`project = "${tsconfigFilename}"`);

    const nonEmptyLineStart = /\n(?!\n|$)/g;
    const { compilerOptions, program } = compiler.openProject(tsconfigFilename);
    const baseDir = pathUtil.resolve(compilerOptions.rootDir || options.project);
    const outDir = compiler.emitDeclarations(tsconfigFilename);
    const declarations = compiler.openDeclarations(outDir).program;

    debug(`baseDir = "${baseDir}"`);
    debug(`outDir = ${outDir}`);

    const exclusions = new Set();

    options.exclude ||= [];
    options.exclude.push("node_modules/**/*.d.ts");

    for (const filename of globSync(options.exclude, { cwd: baseDir })) {
      exclusions.add(pathUtil.resolve(baseDir, filename));
    }

    debug("exclude:");
    for (const name of exclusions) debug("  " + name);

    const output = options.stdout;
    let declaredExternalModules = [];

    {
      if (options.externs) {
        for (const path of options.externs) {
          debug(`Writing external dependency ${path}`);
          output.push(`/// <reference path="${path}" />\n`);
        }
      }

      debug("processing:");
      for (const sourceFileName of program.getSourceFileNames()) {
        const sourceFile = program.getSourceFile(sourceFileName);
        processTree(sourceFile, node => {
          if (isNodeKindModuleDeclaration(node)) {
            const name = node.name;
            if (isNodeKindStringLiteral(name)) {
              declaredExternalModules.push(name.text);
            }
          }
          return null;
        });

        // Source file is a default library, or other dependency from another project, that should not be included in
        // our bundled output
        const normalizedFileName = pathUtil.normalize(sourceFile.fileName);
        if (normalizedFileName.indexOf(baseDir + pathUtil.sep) !== 0) continue;
        if (exclusions.has(normalizedFileName)) continue;

        debug(`  ${sourceFile.fileName}`);
        // Source file is already a declaration file so should does not need to be pre-processed by the emitter
        if (sourceFile.fileName.slice(-DTSLEN) === DTS) {
          writeDeclaration(sourceFile, false);
          continue;
        }
        const declarationFileName = pathUtil.join(
          outDir,
          pathUtil.relative(baseDir, normalizedFileName).replace(/\.ts$/, DTS)
        );
        const declarationFile = declarations.getSourceFile(declarationFileName);
        if (!declarationFile) throw new Error(`Missing declarations of "${sourceFile.fileName}"`);
        writeDeclaration(declarationFile, true);
      }
    }

    function writeDeclaration(declarationFile, isOutput) {
      // resolving is important for dealting with relative outDirs
      const filename = pathUtil.resolve(declarationFile.fileName);
      // use the outDir here, not the baseDir, because the declarationFiles are
      // outputs of the build process; baseDir points instead to the inputs.
      // However we have to account for .d.ts files in our inputs that this code
      // is also used for.
      const outputDir = isOutput ? outDir : baseDir;
      // I give up; this needs Windows-to-POSIX conversion:
      const sourceModuleId = pathUtil
        .relative(outputDir, filename)
        .slice(0, -DTSLEN)
        .replaceAll(pathUtil.sep, "/");
      function resolveModuleImport(moduleId) {
        const isDeclaredExternalModule = declaredExternalModules.indexOf(moduleId) !== -1;
        let resolved;
        if (options.resolveModuleImport) {
          resolved = options.resolveModuleImport({
            importedModuleId: moduleId,
            currentModuleId: sourceModuleId,
            isDeclaredExternalModule
          });
        }
        if (!resolved) {
          // resolve relative imports relative to the current module id.
          resolved = moduleId.charAt(0) === "."
            ? pathUtil.posix.join(pathUtil.posix.dirname(sourceModuleId), moduleId)
            : moduleId;

          // prefix the import with options.prefix, so that both non-relative imports
          // and relative imports end up prefixed with options.prefix.  We only
          // do this when no resolveModuleImport function is given so that that
          // function has complete control of the imports that get outputed.
          // NOTE: we may want to revisit the isDeclaredExternalModule behavior.
          // discussion is on https://github.com/SitePen/dts-generator/pull/94
          // but currently there's no strong argument against this behavior.
          if (!isDeclaredExternalModule) resolved = `${options.prefix}/${resolved}`;
        }
        return resolved;
      }
      /* For some reason, SourceFile.externalModuleIndicator is missing from 1.6+, so having
        * to use a sledgehammer on the nut */
      if (declarationFile.externalModuleIndicator) {
        let resolvedModuleId = `${options.prefix}/${sourceModuleId}`;
        output.push(`declare module "${resolvedModuleId}" {\n\t`);
        const content = processTree(declarationFile, node => {
          if (node.kind === SyntaxKind.DeclareKeyword) return "";
          if (
            isNodeKindStringLiteral(node) &&
            (isNodeKindExportDeclaration(node.parent) || isNodeKindImportDeclaration(node.parent))
          ) {
            // This block of code is modifying the names of imported modules
            const text = node.text;
            const resolved = resolveModuleImport(text);
            if (resolved) return ` "${resolved}"`;
          }
        });
        output.push(content.replace(nonEmptyLineStart, "$&\t"));
        output.push("\n}\n");
      } else {
        output.push(declarationFile.text);
      }
    }
  }
  return generate;
})();

/** Replaces AS types with TS types and prints the result in TypeScript's own formatting. */
function transformTypes(compiler, source) {
  const { sourceFile } = compiler.parseDeclaration(source);
  let text = "";
  let cursorPosition = 0;
  let numReplaced = 0;
  debug("transforming:");
  function replace(node, replacement) {
    text += source.slice(cursorPosition, node.getStart(sourceFile)) + replacement;
    cursorPosition = node.end;
    ++numReplaced;
  }
  function visit(node) {
    if (isTypeNode(node)) {
      const name = node.getText(sourceFile);
      switch (name) {
        // this is wrong, but works
        case "bool": return replace(node, "boolean");
        default: if (!/^(?:Binaryen|Relooper)/.test(name)) break;
        case "i8": case "i16": case "i32": case "isize":
        case "u8": case "u16": case "u32": case "usize":
        case "f32": case "f64": return replace(node, "number");
      }
    }
    node.forEachChild(visit);
  }
  visit(sourceFile);
  text += source.slice(cursorPosition);
  debug("  replaced " + numReplaced + " AS types with TS types");
  const result = compiler.parseDeclaration(text);
  return result.project.emitter.printNode(result.sourceFile);
}

const prefix = "types:toilscript";

export function generateSrc() {
  Compiler.run(compiler => {
    const stdout = [];
    const pathToSources = pathUtil.resolve(__dirname, "..", "src");

    generate(compiler, {
      project: pathToSources,
      prefix,
      exclude: [
        "glue/**",
      ],
      stdout
    });

    stdout.push("\n");

    generate(compiler, {
      project: pathUtil.resolve(__dirname, "..", "std", "assembly", "shared"),
      prefix: prefix + "/std/assembly/shared",
      exclude: [],
      stdout
    });

    stdout.push("\n");

    generate(compiler, {
      project: pathUtil.resolve(__dirname, "..", "src", "glue"),
      prefix: prefix + "/src/glue",
      exclude: [
        "js/index.ts",
        "js/node.d.ts"
      ],
      stdout
    });

    const source = stdout.join("").replace(/\/\/\/ <reference[^>]*>\r?\n/g, "");
    fs.writeFileSync(
      pathUtil.resolve(__dirname, "..", "dist", "toilscript.generated.d.ts"),
      transformTypes(compiler, source)
    );
  });
}

export function generateCli() {
  Compiler.run(compiler => {
    const stdout = [];

    generate(compiler, {
      baseDir: pathUtil.resolve(__dirname, ".."),
      files: [
        pathUtil.resolve(__dirname, "..", "cli", "index.d.ts")
      ],
      externs: [
        "./toilscript.generated.d.ts"
      ],
      prefix,
      stdout,
      resolveModuleImport: ({ importedModuleId, currentModuleId }) => {
        if (currentModuleId == "cli/index" && importedModuleId == "../src")
          return prefix + "/src/index";

        if (importedModuleId == "binaryen")
          return "binaryen";

        return null;
      },
    });

    fs.writeFileSync(
      pathUtil.resolve(__dirname, "..", "dist", "cli.generated.d.ts"),
      transformTypes(compiler, stdout.join(""))
    );
  });
}
