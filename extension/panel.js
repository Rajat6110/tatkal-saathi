(async function () {
  const T = globalThis.TFF;
  const F = globalThis.TFFFill;
  let data = await T.load();
  let busy = false;
  let lastPage = '';

  const host = document.createElement('div');
  host.id = 'tff-panel';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      :host { all: initial; position: fixed; right: 16px; bottom: 16px; z-index: 2147483000; }
      * { box-sizing: border-box; font: 14px/1.4 system-ui, sans-serif; }
      [hidden] { display: none !important; }
      section { width: 272px; background: #fff; color: #1b2a41; border: 1px solid #b9c2cf; border-radius: 8px; box-shadow: 0 6px 24px #0003; overflow: hidden; }
      header { display: flex; justify-content: space-between; align-items: center; background: #1b2a41; color: #fff; padding: 6px 6px 6px 12px; }
      header b { font-weight: 600; }
      header button { background: none; border: 0; color: #fff; padding: 4px 10px; cursor: pointer; }
      main { padding: 12px; display: grid; gap: 10px; }
      select { width: 100%; padding: 6px; border: 1px solid #8a97a8; border-radius: 5px; background: #fff; color: inherit; }
      #clock b { font-size: 24px; font-weight: 650; font-variant-numeric: tabular-nums; display: block; line-height: 1.2; }
      #fill { background: #c2410c; color: #fff; border: 0; border-radius: 5px; padding: 10px; font-weight: 600; cursor: pointer; }
      #fill:disabled { background: #d5dae1; color: #4a5768; cursor: default; }
      ul { margin: 0; padding: 0; list-style: none; max-height: 180px; overflow: auto; }
      li { padding: 3px 0; overflow-wrap: anywhere; }
      li.bad { color: #a61b1b; }
      #ids { display: flex; flex-wrap: wrap; gap: 6px; }
      .small { background: #fff; border: 1px solid #8a97a8; border-radius: 5px; padding: 4px 8px; color: inherit; cursor: pointer; }
      :focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
    </style>
    <section>
      <header><b>Tatkal Saathi</b><button id="toggle" aria-expanded="true">Hide</button></header>
      <main>
        <select id="trip" aria-label="Trip"></select>
        <div id="clock"></div>
        <button id="fill"></button>
        <div id="ids"></div>
        <ul id="log" aria-live="polite"></ul>
      </main>
    </section>`;
  const $ = (id) => root.getElementById(id);
  const trip = () => data.trips.find((t) => t.id === data.activeTripId) || data.trips[0];

  function log(lines) {
    $('log').replaceChildren(...lines.map(([text, bad]) => {
      const li = document.createElement('li');
      li.textContent = text;
      if (bad) li.className = 'bad';
      return li;
    }));
  }

  function renderTrips() {
    $('trip').replaceChildren(...data.trips.map((t) => {
      const label = `${t.from || '?'} to ${t.to || '?'}, ${t.date ? T.irctcDate(t.date) : 'no date'}, ${t.cls}`;
      return new Option(label, t.id, false, t.id === trip()?.id);
    }));
    $('trip').hidden = !data.trips.length;
    lastPage = '';
  }

  function tick() {
    const t = trip();
    const page = F.pageType();
    const opens = t && T.tatkalOpensAt(t);
    const left = opens - Date.now();
    const b = document.createElement('b');
    if (opens && left > 0) {
      b.textContent = T.countdown(left);
      $('clock').replaceChildren('Tatkal opens in', b);
    } else {
      $('clock').replaceChildren(opens ? 'Tatkal opening time has passed' : '');
    }
    const label = { search: 'Fill journey details', results: 'Find my train', passengers: 'Fill passenger details' }[page];
    $('fill').disabled = busy || !t || !label;
    $('fill').textContent = busy ? 'Filling…' : label || 'Nothing to fill on this page';
    if (page === lastPage) return;
    lastPage = page;
    const issues = t ? T.problems(data, t) : ['No trips saved. Click the extension icon to add one.'];
    log(issues.map((i) => [i, true]));
    const withId = page === 'passengers' && t ? T.tripPassengers(data, t).filter((p) => p.idNumber) : [];
    $('ids').replaceChildren(...withId.map((p) => {
      const copy = document.createElement('button');
      copy.className = 'small';
      copy.textContent = `Copy ID: ${p.name}`;
      copy.onclick = async () => {
        await navigator.clipboard.writeText(p.idNumber);
        copy.textContent = `Copied: ${p.name}`;
      };
      return copy;
    }));
  }

  async function fill() {
    const t = trip();
    if (busy || !t) return;
    const issues = T.problems(data, t);
    if (issues.length) return log(issues.map((i) => [i, true]));
    busy = true;
    tick();
    try {
      const results = await F.fill(data, t);
      const bad = results.filter((r) => r.problem);
      const ok = results.length - bad.length;
      log([
        ...bad.map((r) => [`${r.label}: ${r.problem}`, true]),
        [`${ok} of ${results.length} done. Check the page, then continue yourself.`, false],
      ]);
    } catch (e) {
      log([[`Stopped: ${e.message}. Complete the rest by hand.`, true]]);
    } finally {
      busy = false;
      tick();
    }
  }

  $('fill').onclick = fill;
  $('trip').onchange = () => { data.activeTripId = $('trip').value; T.save({ activeTripId: data.activeTripId }); lastPage = ''; tick(); };
  $('toggle').onclick = () => {
    const main = root.querySelector('main');
    main.hidden = !main.hidden;
    $('toggle').textContent = main.hidden ? 'Show' : 'Hide';
    $('toggle').setAttribute('aria-expanded', String(!main.hidden));
  };
  document.addEventListener('keydown', (e) => {
    if (e.isTrusted && e.altKey && e.shiftKey && e.code === 'KeyF') { e.preventDefault(); fill(); }
  });
  chrome.storage.onChanged.addListener(async () => { data = await T.load(); renderTrips(); tick(); });

  document.documentElement.append(host);
  renderTrips();
  tick();
  setInterval(tick, 500);
})();
