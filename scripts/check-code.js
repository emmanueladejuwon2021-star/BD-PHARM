#!/usr/bin/env node
/**
 * Permanent static safeguard checker for BD-Pharm / PharmaLink.
 *
 * Catches the 3 classes of credibility-damaging bugs BEFORE deploy:
 *  1. Syntax errors & undeclared identifiers (`no-undef` typos like `selectedDepartment` -> `selectedDept`)
 *  2. Static `require()` of ESM-only packages (which crash Vercel with ERR_REQUIRE_ESM)
 *  3. Broken Vercel serverless entrypoint (`api/index.js`) load errors
 */
const fs = require('fs');
const path = require('path');
const parser = require('@babel/parser');
const traverse = require('@babel/traverse').default;

const ROOT = path.resolve(__dirname, '..');

const BROWSER_GLOBALS = new Set([
  'window', 'document', 'navigator', 'location', 'history', 'screen', 'localStorage', 'sessionStorage',
  'fetch', 'Request', 'Response', 'Headers', 'URL', 'URLSearchParams', 'FormData', 'Blob', 'File',
  'FileReader', 'Image', 'Audio', 'Video', 'HTMLElement', 'Element', 'Node', 'Event', 'CustomEvent',
  'KeyboardEvent', 'MouseEvent', 'MutationObserver', 'IntersectionObserver', 'ResizeObserver',
  'AbortController', 'AbortSignal', 'EventSource', 'WebSocket', 'Notification', 'ServiceWorker',
  'caches', 'indexedDB', 'crypto', 'atob', 'btoa', 'TextEncoder', 'TextDecoder', 'DOMParser',
  'XMLSerializer', 'XMLHttpRequest', 'requestAnimationFrame', 'cancelAnimationFrame', 'matchMedia',
  'getComputedStyle', 'alert', 'confirm', 'prompt', 'performance', 'queueMicrotask', 'structuredClone',
  'ClipboardItem', 'DataTransfer', 'CanvasRenderingContext2D', 'CSS', 'Selection', 'Range', 'NodeFilter',
  'scrollTo', 'scrollBy', 'open', 'close', 'print', 'focus', 'blur', 'devicePixelRatio', 'innerWidth',
  'innerHeight', 'self', 'top', 'parent', 'frames', 'globalThis', 'Intl', 'console', 'setTimeout',
  'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate',
  'URLSearchParams', 'ReadableStream', 'WritableStream', 'TransformStream', 'MessageChannel'
]);

const NODE_GLOBALS = new Set([
  'require', 'module', 'exports', '__dirname', '__filename', 'process', 'Buffer', 'global', 'globalThis',
  'console', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate',
  'URL', 'URLSearchParams', 'TextEncoder', 'TextDecoder', 'AbortController', 'AbortSignal',
  'fetch', 'Headers', 'Request', 'Response', 'FormData', 'Blob', 'crypto', 'Intl', 'queueMicrotask',
  'structuredClone', 'performance', 'atob', 'btoa'
]);

const TEST_GLOBALS = new Set([
  'describe', 'it', 'test', 'expect', 'beforeAll', 'afterAll', 'beforeEach', 'afterEach',
  'jest', 'vi', 'vitest', 'fail', 'pending', 'global'
]);

const STANDARD_JS_GLOBALS = new Set([
  'Object', 'Array', 'String', 'Number', 'Boolean', 'Symbol', 'BigInt', 'Function', 'Date', 'RegExp',
  'Error', 'TypeError', 'ReferenceError', 'SyntaxError', 'RangeError', 'URIError', 'EvalError',
  'Map', 'Set', 'WeakMap', 'WeakSet', 'Promise', 'Proxy', 'Reflect', 'JSON', 'Math', 'parseInt',
  'parseFloat', 'isNaN', 'isFinite', 'encodeURI', 'decodeURI', 'encodeURIComponent', 'decodeURIComponent',
  'escape', 'unescape', 'NaN', 'Infinity', 'undefined', 'eval', 'arguments', 'ArrayBuffer', 'DataView',
  'Uint8Array', 'Uint16Array', 'Uint32Array', 'Int8Array', 'Int16Array', 'Int32Array', 'Float32Array',
  'Float64Array', 'AggregateError', 'FinalizationRegistry', 'WeakRef', 'React'
]);

function walkFiles(dir, exts) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

function getEsmOnlyPackages() {
  const esmOnly = new Set();
  const candidates = [
    path.join(ROOT, 'node_modules'),
    path.join(ROOT, 'backend', 'node_modules')
  ];
  const backendPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'backend', 'package.json'), 'utf8'));
  const deps = Object.keys(backendPkg.dependencies || {});

  for (const dep of deps) {
    for (const nm of candidates) {
      const pkgJsonPath = path.join(nm, dep, 'package.json');
      if (!fs.existsSync(pkgJsonPath)) continue;
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));
        if (pkg.type === 'module') {
          const exportsField = pkg.exports;
          const hasRequireExport =
            exportsField &&
            typeof exportsField === 'object' &&
            (Boolean(exportsField.require) ||
              (exportsField['.'] && typeof exportsField['.'] === 'object' && Boolean(exportsField['.'].require)));
          if (!hasRequireExport) {
            esmOnly.add(dep);
          }
        }
      } catch (_) {
        // Ignore unreadable package metadata
      }
      break;
    }
  }
  return esmOnly;
}

function checkFile(filePath, mode, esmOnlyPkgs) {
  const rel = path.relative(ROOT, filePath);
  const code = fs.readFileSync(filePath, 'utf8');
  const isTest = /\.(test|spec)\.[jt]sx?$/.test(filePath);
  const errors = [];

  let ast;
  try {
    ast = parser.parse(code, {
      sourceType: 'unambiguous',
      plugins: [
        'jsx',
        'dynamicImport',
        'optionalChaining',
        'nullishCoalescingOperator',
        'objectRestSpread',
        'classProperties',
        'topLevelAwait',
        'logicalAssignment',
        'numericSeparator'
      ]
    });
  } catch (err) {
    errors.push(`${rel}:${err.loc?.line || 1}:${err.loc?.column || 1} SyntaxError: ${err.message}`);
    return errors;
  }

  const allowed = new Set([...STANDARD_JS_GLOBALS]);
  if (mode === 'frontend') {
    for (const g of BROWSER_GLOBALS) allowed.add(g);
  } else {
    for (const g of NODE_GLOBALS) allowed.add(g);
  }
  if (isTest) {
    for (const g of TEST_GLOBALS) allowed.add(g);
  }

  const seenUndef = new Set();

  traverse(ast, {
    ReferencedIdentifier(p) {
      const name = p.node.name;
      if (allowed.has(name)) return;
      if (p.scope.hasBinding(name)) return;
      // Ignore JSX intrinsic tags like <div> (Babel doesn't always emit ReferencedIdentifier for them, safety guard)
      if (p.parentPath && p.parentPath.isJSXOpeningElement() && p.key === 'name' && /^[a-z]/.test(name)) return;
      // Ignore typeof x checks
      if (p.parentPath && p.parentPath.isUnaryExpression({ operator: 'typeof' })) return;
      const line = p.node.loc?.start?.line || 0;
      const key = `${line}:${name}`;
      if (seenUndef.has(key)) return;
      seenUndef.add(key);
      errors.push(`${rel}:${line} no-undef: '${name}' is not defined`);
    },
    CallExpression(p) {
      if (mode === 'frontend') return;
      if (
        p.node.callee.type === 'Identifier' &&
        p.node.callee.name === 'require' &&
        p.node.arguments.length === 1 &&
        p.node.arguments[0].type === 'StringLiteral'
      ) {
        const target = p.node.arguments[0].value;
        const pkgName = target.startsWith('@')
          ? target.split('/').slice(0, 2).join('/')
          : target.split('/')[0];
        if (esmOnlyPkgs.has(pkgName)) {
          const line = p.node.loc?.start?.line || 0;
          errors.push(
            `${rel}:${line} esm-require: Static require('${target}') of ESM-only package will crash Vercel with ERR_REQUIRE_ESM. Use dynamic await import('${target}').`
          );
        }
      }
    }
  });

  return errors;
}

function main() {
  const esmOnlyPkgs = getEsmOnlyPackages();
  const targets = [
    { dir: path.join(ROOT, 'frontend', 'src'), exts: ['.js', '.jsx'], mode: 'frontend' },
    { dir: path.join(ROOT, 'backend', 'src'), exts: ['.js'], mode: 'backend' },
    { dir: path.join(ROOT, 'shared', 'src'), exts: ['.js'], mode: 'backend' },
    { dir: path.join(ROOT, 'api'), exts: ['.js'], mode: 'backend' }
  ];

  let allErrors = [];
  let fileCount = 0;

  for (const t of targets) {
    const files = walkFiles(t.dir, t.exts);
    for (const f of files) {
      fileCount += 1;
      allErrors = allErrors.concat(checkFile(f, t.mode, esmOnlyPkgs));
    }
  }

  // Verify Vercel serverless entrypoint loads cleanly
  try {
    require(path.join(ROOT, 'api', 'index.js'));
  } catch (err) {
    allErrors.push(`api/index.js: load-error: ${err.code || err.name}: ${err.message}`);
  }

  if (allErrors.length > 0) {
    console.error(`\n[check-code] FAILED with ${allErrors.length} issue(s) across ${fileCount} files:\n`);
    for (const e of allErrors) console.error('  ✗', e);
    console.error('');
    process.exit(1);
  }

  console.log(
    `[check-code] OK: ${fileCount} files checked, 0 syntax/no-undef errors, 0 ESM-only static requires (detected ESM-only deps: ${[...esmOnlyPkgs].join(', ') || 'none'}), api/index.js loaded cleanly.`
  );
}

main();
