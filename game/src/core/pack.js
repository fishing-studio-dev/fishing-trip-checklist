// Saves in less room (PLAN_R9 の保存の直し): a browser keeps only about 5 MB per page in localStorage, and one player's saves (the main
// save, its backup, the copy made for the playtest save, the voyage in progress) had grown past it, so 「保存できませんでした」.
// Text is packed with LZW over its UTF-8 bytes, one 15-bit code per character (character code = code + 32, so no surrogates). The
// packed text starts with 'LZ1:'; anything else is taken as plain text, so every old save is read as before.
/* global TextEncoder, TextDecoder */
const PREFIX = 'LZ1:';
const MAX = 32767;

/** Pack text. Returns a string that starts with 'LZ1:'. */
export function packText(str) {
  const bytes = new TextEncoder().encode(str);
  const dict = new Map();
  let next = 256;
  let w = -1;
  const codes = [];
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (w < 0) {
      w = b;
      continue;
    }
    const k = (w << 8) | b;
    const c = dict.get(k);
    if (c !== undefined) w = c;
    else {
      codes.push(w);
      if (next < MAX) dict.set(k, next++);
      w = b;
    }
  }
  if (w >= 0) codes.push(w);
  let out = PREFIX;
  for (let i = 0; i < codes.length; i += 4096) out += String.fromCharCode(...codes.slice(i, i + 4096).map((c) => c + 32));
  return out;
}

/** The text of something packed with packText; text that is not packed comes back as it is. */
export function unpackText(raw) {
  if (typeof raw !== 'string' || !raw.startsWith(PREFIX)) return raw;
  const n = raw.length - PREFIX.length;
  if (n <= 0) return '';
  const prefix = new Int32Array(MAX + 1);
  const suffix = new Uint8Array(MAX + 1);
  const first = new Uint8Array(MAX + 1);
  for (let c = 0; c < 256; c++) first[c] = c;
  let next = 256;
  const out = [];
  const tmp = [];
  const emit = (code) => {
    tmp.length = 0;
    let c = code;
    while (c >= 256) {
      tmp.push(suffix[c]);
      c = prefix[c];
    }
    tmp.push(c);
    for (let i = tmp.length - 1; i >= 0; i--) out.push(tmp[i]);
  };
  let prev = raw.charCodeAt(PREFIX.length) - 32;
  emit(prev);
  for (let i = PREFIX.length + 1; i < raw.length; i++) {
    const k = raw.charCodeAt(i) - 32;
    let f;
    if (k < next) {
      f = first[k];
      emit(k);
    } else {
      f = first[prev];
      emit(prev);
      out.push(f);
    }
    if (next < MAX) {
      prefix[next] = prev;
      suffix[next] = f;
      first[next] = first[prev];
      next++;
    }
    prev = k;
  }
  return new TextDecoder().decode(Uint8Array.from(out));
}

export const isPacked = (raw) => typeof raw === 'string' && raw.startsWith(PREFIX);
