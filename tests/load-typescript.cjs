// Exercise the production TypeScript with Node's runner, without a native React Native runtime.
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');

function createTypescriptLoader(overrides = {}) {
  const cache = new Map();

  function resolveTypescriptFilename(absolutePath) {
    if (fs.existsSync(absolutePath) && fs.statSync(absolutePath).isFile()) {
      return absolutePath;
    }

    const ext = path.extname(absolutePath);
    if (ext) {
      return absolutePath;
    }

    const asTs = `${absolutePath}.ts`;
    if (fs.existsSync(asTs)) {
      return asTs;
    }

    const asTsx = `${absolutePath}.tsx`;
    if (fs.existsSync(asTsx)) {
      return asTsx;
    }

    const asIndexTs = path.join(absolutePath, 'index.ts');
    if (fs.existsSync(asIndexTs)) {
      return asIndexTs;
    }

    const asIndexTsx = path.join(absolutePath, 'index.tsx');
    if (fs.existsSync(asIndexTsx)) {
      return asIndexTsx;
    }

    return asTs;
  }

  function loadJson(filename) {
    if (cache.has(filename)) {
      return cache.get(filename).exports;
    }
    const module = { exports: JSON.parse(fs.readFileSync(filename, 'utf8')) };
    cache.set(filename, module);
    return module.exports;
  }

  function loadTypescript(relativePath) {
    let filename = path.isAbsolute(relativePath)
      ? relativePath
      : path.resolve(root, relativePath);

    if (path.extname(filename) === '.json') {
      return loadJson(filename);
    }

    filename = resolveTypescriptFilename(filename);

    if (path.extname(filename) === '.json') {
      return loadJson(filename);
    }

    if (cache.has(filename)) {
      return cache.get(filename).exports;
    }

    const module = { exports: {} };
    cache.set(filename, module);
    const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: {
        target: ts.ScriptTarget.ES2020,
        module: ts.ModuleKind.CommonJS,
        experimentalDecorators: true,
        resolveJsonModule: true,
        esModuleInterop: true,
      },
      fileName: filename,
    });
    const localRequire = (specifier) => {
      if (Object.hasOwn(overrides, specifier)) {
        return overrides[specifier];
      }
      if (specifier.startsWith('@/')) {
        return loadTypescript(`src/${specifier.slice(2)}`);
      }
      if (specifier.startsWith('.')) {
        const resolved = path.resolve(path.dirname(filename), specifier);
        if (path.extname(resolved) === '.json' || specifier.endsWith('.json')) {
          const jsonPath = path.extname(resolved) === '.json' ? resolved : `${resolved}.json`;
          return loadJson(jsonPath);
        }
        return loadTypescript(resolved);
      }
      return require(specifier);
    };
    new Function('require', 'module', 'exports', outputText)(localRequire, module, module.exports);
    return module.exports;
  }

  return loadTypescript;
}

module.exports = { loadTypescript: createTypescriptLoader(), createTypescriptLoader };
