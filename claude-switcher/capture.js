// Runs in the claude.ai page. Keeps only usage percentages and reset times from replies.
(() => {
  console.log('[Switcher] ready');
  const originalFetch = window.fetch;

  function report(org, five, seven) {
    const toLimit = w => w && { utilization: w.used * 100, resets_at: w.reset ? new Date(w.reset * 1000).toISOString() : null };
    console.log('[Switcher] session usage:', five ? Math.round(five.used * 100) + '%' : 'not included');
    window.postMessage({ source: 'account-switcher', org,
      usage: { five_hour: toLimit(five), seven_day: toLimit(seven), at: Date.now() } }, location.origin);
  }

  // Classic chat: text lines.
  function textReader(org) {
    const decoder = new TextDecoder();
    let rest = '', last = '';
    return (chunk, done) => {
      const lines = (rest + (done ? '' : decoder.decode(chunk, { stream: true }))).split('\n');
      rest = lines[lines.length - 1];
      for (const line of lines) {
        if (line === last || !line.startsWith('data:') || !line.includes('"message_limit"')) continue;
        try {
          const windows = JSON.parse(line.slice(5)).message_limit?.windows;
          const pick = w => w && { used: w.status === 'exceeded_limit' ? 1 : w.utilization || 0, reset: w.resets_at };
          if (windows) { last = line; report(org, pick(windows['5h']), pick(windows['7d'])); }
        } catch { /* the line is not complete yet */ }
      }
    };
  }

  // Newer chat: binary (protobuf) frames. Split a message into its fields.
  function fields(b) {
    const out = [];
    let i = 0;
    const varint = () => {
      let value = 0, scale = 1, byte;
      do {
        if (i >= b.length) throw new Error('short');
        byte = b[i++]; value += (byte & 127) * scale; scale *= 128;
      } while (byte & 128);
      return value;
    };
    while (i < b.length) {
      const wire = varint() & 7;
      if (wire === 0) out.push({ wire, value: varint() });
      else {
        const length = wire === 2 ? varint() : wire === 1 ? 8 : wire === 5 ? 4 : -1;
        if (length < 0 || i + length > b.length) throw new Error('not a message');
        out.push({ wire, data: b.subarray(i, i + length) });
        i += length;
      }
    }
    return out;
  }
  const tryFields = b => { try { return fields(b); } catch { return []; } };

  // Find the groups labelled "5h" and "7d", wherever they sit.
  function findWindows(bytes, found, depth = 0) {
    const list = tryFields(bytes);
    const label = list.map(f => f.data?.length === 2 && String.fromCharCode(...f.data)).find(t => t === '5h' || t === '7d');
    if (label) {
      const hit = { used: 0, reset: null }; // a 0% window is sent without a number
      const now = Date.now() / 1000;
      const visit = (items, level) => items.forEach(f => {
        if (f.wire === 1) {
          const n = new DataView(f.data.buffer, f.data.byteOffset, 8).getFloat64(0, true);
          if (n >= 0 && n <= 1.5) hit.used = n;
        } else if (f.wire === 0 && f.value > now - 3600 && f.value < now + 8 * 86400) hit.reset = f.value;
        else if (f.wire === 2 && level < 4) visit(tryFields(f.data), level + 1);
      });
      visit(list, 0);
      if (hit.reset) found[label] = hit;
    } else if (depth < 8) list.forEach(f => f.wire === 2 && findWindows(f.data, found, depth + 1));
    return found;
  }

  function frameReader(org) {
    let buffer = new Uint8Array(0);
    return async (chunk, done) => {
      if (done) return;
      const joined = new Uint8Array(buffer.length + chunk.length);
      joined.set(buffer); joined.set(chunk, buffer.length);
      buffer = joined;
      while (buffer.length >= 5) {
        const flags = buffer[0];
        const end = 5 + new DataView(buffer.buffer, buffer.byteOffset + 1, 4).getUint32(0);
        if (buffer.length < end) break;
        let payload = buffer.slice(5, end);
        buffer = buffer.slice(end);
        if (flags & 2) continue;
        if (flags & 1) {
          try {
            const unzipped = new Blob([payload]).stream().pipeThrough(new DecompressionStream('gzip'));
            payload = new Uint8Array(await new Response(unzipped).arrayBuffer());
          } catch { continue; }
        }
        const found = findWindows(payload, {});
        if (found['5h'] || found['7d']) report(org, found['5h'], found['7d']);
      }
    };
  }

  // Read our own copy to the end. The page keeps the original, untouched.
  async function watch(response, check) {
    const reader = response.body.getReader();
    let bytes = 0;
    try {
      for (;;) {
        const { value, done } = await reader.read();
        await check(value, done);
        if (done) break;
        bytes += value.length;
      }
      console.log('[Switcher] reply finished after', bytes, 'bytes');
    } catch (e) {
      console.log('[Switcher] reply stopped after', bytes, 'bytes:', e?.message || e);
    }
  }

  window.fetch = function (input, init) {
    const url = String(input?.url || input);
    return originalFetch.apply(this, arguments).then(r => {
      const type = r.headers.get('content-type') || '';
      const binary = type.includes('connect+proto') && url.includes('StreamTimeline');
      if (!r.body || !(binary || type.includes('text/event-stream'))) return r;
      const org = url.match(/\/organizations\/([^/?]+)/)?.[1] ||
        new Headers(init?.headers || input?.headers || {}).get('x-organization-uuid') ||
        document.cookie.match(/(?:^|; )lastActiveOrg=([^;]+)/)?.[1];
      console.log('[Switcher] watching a', binary ? 'new-style' : 'classic', 'reply');
      watch(r.clone(), (binary ? frameReader : textReader)(org));
      return r;
    });
  };
})();
