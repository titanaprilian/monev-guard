import path from 'node:path';
import process from 'node:process';
import type { ESLint, Rule } from 'eslint';

function normalizeSlashes(p: string): string {
  return p.replace(/\\/g, '/');
}

function getImporterModuleName(normalizedFilename: string): string | null {
  const match = normalizedFilename.match(
    /(?:^|\/)(?:src\/modules|test\/unit)\/([^/]+)/
  );
  return match?.[1] ?? null;
}

function getTargetModuleName(normalizedPath: string): string | null {
  const match = normalizedPath.match(/(?:^|\/)src\/modules\/([^/]+)/);
  return match?.[1] ?? null;
}

function findWorkspaceRoot(normalizedFilename: string): string {
  const match = normalizedFilename.match(/^(.*?)(?:^|\/)(?:src|test)\//);
  if (match) {
    return match[1] || '/';
  }
  return normalizeSlashes(process.cwd());
}

function resolveImportPath(
  importPath: string,
  normalizedFilename: string
): string {
  if (importPath.startsWith('.') || path.posix.isAbsolute(importPath)) {
    return path.posix.resolve(
      path.posix.dirname(normalizedFilename),
      importPath
    );
  }
  if (importPath.startsWith('src/')) {
    return path.posix.resolve(
      findWorkspaceRoot(normalizedFilename),
      importPath
    );
  }
  if (importPath.startsWith('@/')) {
    return path.posix.resolve(
      findWorkspaceRoot(normalizedFilename),
      'src',
      importPath.slice(2)
    );
  }
  return importPath;
}

export const noCrossModuleInternalImportsRule: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: {
      description:
        "Strictly forbid importing anything from a path matching */internal/* unless the importing file is located within that exact same module's directory structure.",
    },
    schema: [],
  },
  create(context) {
    function checkImport(node: Rule.Node, importPath: unknown): void {
      if (typeof importPath !== 'string') return;

      const normalizedImport = normalizeSlashes(importPath);
      const segments = normalizedImport.split('/');
      if (!segments.includes('internal')) {
        return;
      }

      const normalizedFilename = normalizeSlashes(context.filename);
      const importerModule = getImporterModuleName(normalizedFilename);
      const resolvedPath = resolveImportPath(
        normalizedImport,
        normalizedFilename
      );
      const targetModule = getTargetModuleName(resolvedPath);

      if (targetModule && importerModule !== targetModule) {
        context.report({
          node,
          message: `Importing from the internal folder of module "${targetModule}" is not allowed from ${
            importerModule ? `module "${importerModule}"` : 'outside the module'
          }.`,
        });
      }
    }

    return {
      ImportDeclaration(node) {
        checkImport(node, node.source.value);
      },
      ExportNamedDeclaration(node) {
        if (node.source) {
          checkImport(node, node.source.value);
        }
      },
      ExportAllDeclaration(node) {
        if (node.source) {
          checkImport(node, node.source.value);
        }
      },
      ImportExpression(node) {
        if (node.source && node.source.type === 'Literal') {
          checkImport(node, node.source.value);
        }
      },
    };
  },
};

export const deepModulesPlugin: ESLint.Plugin = {
  rules: {
    'no-cross-module-internal-imports': noCrossModuleInternalImportsRule,
  },
};
