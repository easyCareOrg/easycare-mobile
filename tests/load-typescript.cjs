// Exercise the production TypeScript with Node's runner, without a native React Native runtime.
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');

function createTypescriptLoader(overrides = {}) {
  const cache = new Map();
  function loadTypescript(relativePath) {
    let filename = path.resolve(root, relativePath);
    if (!path.extname(filename)) filename += '.ts';
    if (cache.has(filename)) return cache.get(filename).exports;
    const module = { exports: {} };
    cache.set(filename, module);
    const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: {
        target: ts.ScriptTarget.ES2020,
        module: ts.ModuleKind.CommonJS,
        experimentalDecorators: true,
      },
      fileName: filename,
    });
    const localRequire = (specifier) => {
      if (Object.hasOwn(overrides, specifier)) return overrides[specifier];
      if (specifier.startsWith('@/')) return loadTypescript(`src/${specifier.slice(2)}`);
      if (specifier.startsWith('.')) {
        return loadTypescript(path.resolve(path.dirname(filename), specifier));
      }
      return require(specifier);
    };
    new Function('require', 'module', 'exports', outputText)(localRequire, module, module.exports);
    return module.exports;
  }
  return loadTypescript;
}

module.exports = { loadTypescript: createTypescriptLoader(), createTypescriptLoader };
