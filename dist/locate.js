'use strict';
// Tiny JSON parser that records the line/column of every value, keyed by the
// same path style the validator uses ($.place.name, $.zones[0].rules ...).
// It is only used to put annotations on the right line; JSON.parse stays the
// source of truth for the data itself.

function locate(text) {
  const map = new Map();
  let i = 0, line = 1, col = 1;
  const adv = () => { if (text[i] === '\n') { line++; col = 1; } else col++; i++; };
  const ws = () => { while (i < text.length && /[ \t\r\n\ufeff]/.test(text[i])) adv(); };
  const fail = (msg) => { const e = new SyntaxError(msg); e.line = line; e.column = col; throw e; };
  const str = () => {
    if (text[i] !== '"') fail('Expected a string');
    adv(); let out = '';
    while (i < text.length && text[i] !== '"') {
      if (text[i] === '\n') fail('Unterminated string');
      if (text[i] === '\\') { adv(); out += text[i] === 'u' ? '\\u' : text[i]; }
      else out += text[i];
      adv();
    }
    if (i >= text.length) fail('Unterminated string');
    adv();
    return out;
  };
  const value = (path, at) => {
    ws();
    map.set(path, at || { line, column: col });
    const c = text[i];
    if (c === '{') {
      adv(); ws();
      if (text[i] === '}') { adv(); return; }
      for (;;) {
        ws();
        const keyAt = { line, column: col };
        const k = str(); ws();
        if (text[i] !== ':') fail('Expected ":" after a property name');
        adv();
        value(`${path}.${k}`, keyAt);
        ws();
        if (text[i] === ',') { adv(); continue; }
        if (text[i] === '}') { adv(); return; }
        fail('Expected "," or "}" in an object');
      }
    } else if (c === '[') {
      adv(); ws();
      if (text[i] === ']') { adv(); return; }
      for (let n = 0; ; n++) {
        value(`${path}[${n}]`);
        ws();
        if (text[i] === ',') { adv(); continue; }
        if (text[i] === ']') { adv(); return; }
        fail('Expected "," or "]" in an array');
      }
    } else if (c === '"') str();
    else {
      const m = /^(-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?|true|false|null)/.exec(text.slice(i, i + 64));
      if (!m) fail(i >= text.length ? 'Unexpected end of file' : `Unexpected character "${c}"`);
      for (let n = 0; n < m[0].length; n++) adv();
    }
  };
  value('$');
  ws();
  if (i < text.length) fail('Unexpected content after the JSON value');
  return map;
}

// Find the best line for a validator message like
//   '$.zones[0].rules.camera_glasses: must be one of ...' or
//   '$.place: unknown property "foo"'.
function lineFor(map, message) {
  const idx = message.indexOf(': ');
  let path = idx > 0 ? message.slice(0, idx) : '$';
  const unknown = /unknown property "([^"]*)"/.exec(message);
  if (unknown) path = `${path}.${unknown[1]}`;
  while (path) {
    if (map.has(path)) return map.get(path);
    const cut = Math.max(path.lastIndexOf('.'), path.lastIndexOf('['));
    if (cut <= 0) break;
    path = path.slice(0, cut);
  }
  return map.get('$') || { line: 1, column: 1 };
}

module.exports = { locate, lineFor };
