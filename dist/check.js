'use strict';
const { validate } = require('../vendor/validate.js');
const { locate, lineFor } = require('./locate.js');

// Advisory checks on top of the schema. These never make a file invalid on
// their own; they fail the run only when fail-on-warnings is true.
function warnings(doc, now = new Date()) {
  const out = [];
  const w = (path, msg) => out.push(`${path}: ${msg}`);
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return out;
  if (typeof doc.updated === 'string' && Date.parse(doc.updated) > now.getTime() + 36e5) w('$.updated', 'is in the future');
  if (typeof doc.expires === 'string' && Date.parse(doc.expires) < now.getTime()) w('$.expires', 'has passed, so readers may treat these rules as stale');
  if (!('source' in doc)) w('$', 'no "source" link to the human-readable policy page');
  if (!('contact' in doc)) w('$', 'no "contact" for permission requests or corrections');
  const pl = doc.place;
  if (pl && typeof pl === 'object') {
    if (!('geometry' in pl)) w('$.place', 'no "geometry", so map and nearby lookups cannot place it');
    if (!('url' in pl)) w('$.place', 'no "url"');
    if (typeof pl.timezone === 'string') {
      try { new Intl.DateTimeFormat('en', { timeZone: pl.timezone }); } catch { w('$.place.timezone', `"${pl.timezone}" is not a known IANA time zone`); }
    }
  }
  if (doc.rules && typeof doc.rules === 'object' && !Array.isArray(doc.rules) && Object.keys(doc.rules).length === 0) w('$.rules', 'is empty, so it states no rules');
  for (const k of ['place.url', 'source', 'contact.url']) {
    const v = k.split('.').reduce((o, p) => (o && typeof o === 'object' ? o[p] : undefined), doc);
    if (typeof v === 'string' && /^http:\/\//i.test(v)) w(`$.${k}`, 'uses http://; prefer https://');
  }
  return out;
}

// Validate raw text. Returns { valid, errors: [{message,line,column}], warnings: [...] }.
function checkText(text, opts = {}) {
  let doc, map;
  try {
    map = locate(text);
  } catch (e) {
    return { valid: false, parsed: false, errors: [{ message: `Invalid JSON: ${e.message}`, line: e.line || 1, column: e.column || 1 }], warnings: [] };
  }
  try { doc = JSON.parse(text.replace(/^\ufeff/, '')); } catch (e) {
    return { valid: false, parsed: false, errors: [{ message: `Invalid JSON: ${e.message}`, line: 1, column: 1 }], warnings: [] };
  }
  const res = validate(doc);
  const at = (m) => ({ message: m, ...lineFor(map, m) });
  return { valid: res.valid, parsed: true, errors: res.errors.map(at), warnings: warnings(doc, opts.now).map(at) };
}

module.exports = { checkText, warnings };
