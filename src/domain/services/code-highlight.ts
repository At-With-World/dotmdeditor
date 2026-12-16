/**
 * Pure, zero-dependency syntax tokenizer for fenced code blocks.
 * Runs identically in SSR (Cloudflare Workers) and browser without heavy parser bundles.
 */

export type CodeTokenType =
  | 'plain'
  | 'comment'
  | 'string'
  | 'keyword'
  | 'number'
  | 'function'
  | 'operator'
  | 'punctuation'
  | 'tag'
  | 'attr'
  | 'property'
  | 'boolean';

export interface CodeToken {
  readonly type: CodeTokenType;
  readonly value: string;
}

const JS_KEYWORDS = new Set([
  'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue',
  'debugger', 'default', 'delete', 'do', 'else', 'enum', 'export', 'extends',
  'finally', 'for', 'from', 'function', 'if', 'implements', 'import', 'in',
  'instanceof', 'interface', 'let', 'new', 'of', 'private', 'protected',
  'public', 'readonly', 'return', 'static', 'super', 'switch', 'this', 'throw',
  'try', 'type', 'typeof', 'var', 'void', 'while', 'with', 'yield', 'as',
]);

const PY_KEYWORDS = new Set([
  'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def',
  'del', 'elif', 'else', 'except', 'finally', 'for', 'from', 'global', 'if',
  'import', 'in', 'is', 'lambda', 'nonlocal', 'not', 'or', 'pass', 'raise',
  'return', 'try', 'while', 'with', 'yield',
]);

const SQL_KEYWORDS = new Set([
  'select', 'from', 'where', 'insert', 'into', 'values', 'update', 'set',
  'delete', 'create', 'table', 'alter', 'drop', 'index', 'join', 'inner',
  'left', 'right', 'outer', 'on', 'as', 'and', 'or', 'not', 'null', 'order',
  'by', 'group', 'having', 'limit', 'offset', 'distinct', 'primary', 'key',
  'foreign', 'references', 'default', 'unique', 'union', 'all', 'case', 'when',
  'then', 'else', 'end', 'is', 'in', 'like', 'between', 'exists', 'desc', 'asc',
]);

const SH_KEYWORDS = new Set([
  'if', 'then', 'else', 'elif', 'fi', 'for', 'in', 'do', 'done', 'while',
  'until', 'case', 'esac', 'function', 'return', 'export', 'local', 'readonly',
  'set', 'unset', 'shift', 'exit', 'echo', 'cd', 'ls', 'cat', 'grep', 'awk',
  'sed', 'curl', 'npm', 'npx', 'git', 'docker', 'sudo',
]);

const GO_RUST_KEYWORDS = new Set([
  'break', 'case', 'chan', 'const', 'continue', 'default', 'defer', 'else',
  'enum', 'extern', 'fn', 'for', 'func', 'go', 'if', 'impl', 'import', 'in',
  'interface', 'let', 'loop', 'map', 'match', 'mod', 'move', 'mut', 'package',
  'pub', 'range', 'ref', 'return', 'select', 'self', 'Self', 'static', 'struct',
  'switch', 'trait', 'type', 'unsafe', 'use', 'var', 'where', 'while', 'async', 'await',
]);

const BOOLEANS = new Set(['true', 'false', 'null', 'undefined', 'nil', 'None', 'True', 'False']);

type LanguageFamily = 'js' | 'py' | 'sql' | 'sh' | 'go_rust' | 'json' | 'html' | 'css' | 'yaml' | 'generic';

function resolveFamily(language?: string): LanguageFamily {
  const lang = (language ?? '').toLowerCase().trim();
  if (!lang) return 'generic';
  if (['js', 'javascript', 'ts', 'typescript', 'jsx', 'tsx', 'mjs', 'cjs'].includes(lang)) return 'js';
  if (['py', 'python'].includes(lang)) return 'py';
  if (['sql', 'sqlite', 'postgres', 'postgresql', 'mysql'].includes(lang)) return 'sql';
  if (['sh', 'bash', 'zsh', 'shell', 'console', 'terminal'].includes(lang)) return 'sh';
  if (['go', 'golang', 'rs', 'rust', 'c', 'cpp', 'java', 'kotlin', 'swift'].includes(lang)) return 'go_rust';
  if (['json', 'jsonc'].includes(lang)) return 'json';
  if (['html', 'xml', 'svg', 'vue', 'svelte'].includes(lang)) return 'html';
  if (['css', 'scss', 'less'].includes(lang)) return 'css';
  if (['yaml', 'yml'].includes(lang)) return 'yaml';
  return 'generic';
}

function getKeywords(family: LanguageFamily): ReadonlySet<string> | null {
  switch (family) {
    case 'js':
    case 'generic':
      return JS_KEYWORDS;
    case 'py':
      return PY_KEYWORDS;
    case 'sql':
      return SQL_KEYWORDS;
    case 'sh':
      return SH_KEYWORDS;
    case 'go_rust':
      return GO_RUST_KEYWORDS;
    default:
      return null;
  }
}

export function tokenizeCode(code: string, language?: string): readonly CodeToken[] {
  if (!code) return [];
  const family = resolveFamily(language);
  const tokens: CodeToken[] = [];
  let i = 0;
  const len = code.length;

  const push = (type: CodeTokenType, value: string) => {
    if (!value) return;
    const prev = tokens[tokens.length - 1];
    if (prev && prev.type === type) {
      tokens[tokens.length - 1] = { type, value: prev.value + value };
    } else {
      tokens.push({ type, value });
    }
  };

  if (family === 'html') {
    while (i < len) {
      // HTML comment
      if (code.startsWith('<!--', i)) {
        const end = code.indexOf('-->', i + 4);
        const stop = end === -1 ? len : end + 3;
        push('comment', code.slice(i, stop));
        i = stop;
        continue;
      }
      // HTML tag
      if (code.charAt(i) === '<') {
        const tagEnd = code.indexOf('>', i + 1);
        if (tagEnd !== -1) {
          const rawTag = code.slice(i, tagEnd + 1);
          const tagMatch = /^(<\/?[a-zA-Z0-9:-]+)([\s\S]*?)(\/?>)$/.exec(rawTag);
          if (tagMatch) {
            const openTag = tagMatch[1] ?? '';
            const attrs = tagMatch[2] ?? '';
            const closeTag = tagMatch[3] ?? '';
            push('tag', openTag);
            let j = 0;
            while (j < attrs.length) {
              const attrMatch = /^(\s*)([a-zA-Z0-9_:@-]+)(=)("[^"]*"|'[^']*'|[^\s>]+)/.exec(attrs.slice(j));
              if (attrMatch) {
                push('plain', attrMatch[1] ?? '');
                push('attr', attrMatch[2] ?? '');
                push('operator', attrMatch[3] ?? '');
                push('string', attrMatch[4] ?? '');
                j += attrMatch[0].length;
              } else {
                push('plain', attrs.charAt(j));
                j += 1;
              }
            }
            push('tag', closeTag);
            i = tagEnd + 1;
            continue;
          }
        }
      }
      push('plain', code.charAt(i));
      i += 1;
    }
    return tokens;
  }

  const keywords = getKeywords(family);
  const supportsHashComment = family === 'py' || family === 'sh' || family === 'yaml';
  const supportsDashComment = family === 'sql';
  const supportsSlashComment =
    family === 'js' || family === 'go_rust' || family === 'css' || family === 'json' || family === 'generic';

  while (i < len) {
    const ch = code.charAt(i);
    const nextCh = code.charAt(i + 1);

    // Line comments: //
    if (supportsSlashComment && ch === '/' && nextCh === '/') {
      const nl = code.indexOf('\n', i);
      const stop = nl === -1 ? len : nl;
      push('comment', code.slice(i, stop));
      i = stop;
      continue;
    }

    // Block comments: /* ... */
    if (supportsSlashComment && ch === '/' && nextCh === '*') {
      const end = code.indexOf('*/', i + 2);
      const stop = end === -1 ? len : end + 2;
      push('comment', code.slice(i, stop));
      i = stop;
      continue;
    }

    // Hash comments: #
    if (supportsHashComment && ch === '#') {
      const nl = code.indexOf('\n', i);
      const stop = nl === -1 ? len : nl;
      push('comment', code.slice(i, stop));
      i = stop;
      continue;
    }

    // SQL comments: --
    if (supportsDashComment && ch === '-' && nextCh === '-') {
      const nl = code.indexOf('\n', i);
      const stop = nl === -1 ? len : nl;
      push('comment', code.slice(i, stop));
      i = stop;
      continue;
    }

    // Strings: '...', "...", `...`
    if (ch === '"' || ch === "'" || (ch === '`' && family !== 'sql')) {
      const quote = ch;
      let j = i + 1;
      while (j < len) {
        if (code.charAt(j) === '\\') {
          j += 2;
          continue;
        }
        if (code.charAt(j) === quote) {
          j += 1;
          break;
        }
        if (quote !== '`' && code.charAt(j) === '\n') {
          break;
        }
        j += 1;
      }
      const raw = code.slice(i, j);
      if (family === 'json') {
        // Distinguish JSON property keys ("key":) from string values
        let k = j;
        while (k < len && (code.charAt(k) === ' ' || code.charAt(k) === '\t')) k += 1;
        push(code.charAt(k) === ':' ? 'property' : 'string', raw);
      } else {
        push('string', raw);
      }
      i = j;
      continue;
    }

    // Numbers
    if (
      (ch >= '0' && ch <= '9') ||
      (ch === '.' && i + 1 < len && nextCh >= '0' && nextCh <= '9')
    ) {
      const numMatch = /^(?:0x[0-9a-fA-F]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)(?:px|rem|em|%|ms|s)?/.exec(
        code.slice(i),
      );
      if (numMatch) {
        push('number', numMatch[0]);
        i += numMatch[0].length;
        continue;
      }
    }

    // Identifiers, keywords, properties, functions
    if (/[a-zA-Z_$@]/.test(ch)) {
      const idMatch = /^[a-zA-Z_$@][a-zA-Z0-9_$-]*/.exec(code.slice(i));
      if (idMatch) {
        const word = idMatch[0];
        const nextIdx = i + word.length;
        const lookup = family === 'sql' ? word.toLowerCase() : word;

        if (family === 'yaml' && code[nextIdx] === ':') {
          push('property', word);
        } else if (family === 'css' && code[nextIdx] === ':') {
          push('property', word);
        } else if (BOOLEANS.has(word)) {
          push('boolean', word);
        } else if (keywords && keywords.has(lookup)) {
          push('keyword', word);
        } else if (code[nextIdx] === '(') {
          push('function', word);
        } else {
          push('plain', word);
        }
        i = nextIdx;
        continue;
      }
    }

    // Operators
    if ('=+-*/<>!&|^~?:'.includes(ch)) {
      push('operator', ch);
      i += 1;
      continue;
    }

    // Punctuation
    if ('{}[](),;.'.includes(ch)) {
      push('punctuation', ch);
      i += 1;
      continue;
    }

    push('plain', ch);
    i += 1;
  }

  return tokens;
}
