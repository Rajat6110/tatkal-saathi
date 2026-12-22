(async function () {
  const T = globalThis.TFF;
  const data = await T.load();
  const save = () => { T.save(data); refresh(); };
  const refreshers = [];
  const refresh = () => refreshers.forEach((fn) => fn());

  function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  }
  function text(obj, key, label, props = {}, clean = (v) => v) {
    const input = el('input', { value: obj[key], name: key, ...props });
    input.oninput = () => { obj[key] = clean(input.value); save(); };
    return el('label', {}, label, input);
  }
  function select(obj, key, label, options) {
    const input = el('select', { name: key }, ...options.map(([v, l]) => new Option(l, v, false, String(obj[key]) === String(v))));
    input.onchange = () => { obj[key] = input.value; save(); };
    return el('label', {}, label, input);
  }
  function check(obj, key, label) {
    const input = el('input', { type: 'checkbox', checked: obj[key], name: key });
    input.onchange = () => { obj[key] = input.checked; save(); };
    return el('label', { className: 'check' }, input, label);
  }
  const remove = (label, fn) => el('button', { className: 'remove', textContent: label, onclick: () => { if (confirm(`${label}?`)) { fn(); save(); render(); } } });
  const upper = (v) => v.trim().toUpperCase();

  const passengerCard = (p) => el('div', { className: 'card' },
    el('div', { className: 'grid' },
      text(p, 'name', 'Full name, as on ID'),
      text(p, 'age', 'Age', { type: 'number', min: 1, max: 125 }),
      select(p, 'gender', 'Gender', Object.entries(T.GENDERS)),
      select(p, 'berth', 'Berth preference', Object.entries(T.BERTHS)),
      select(p, 'food', 'Food, if the train offers it', Object.entries(T.FOODS)),
      text(p, 'nationality', 'Nationality (2-letter code)', { maxLength: 2 }, upper),
      select(p, 'idType', 'ID type (optional)', T.ID_TYPES.map((t) => [t, t || 'None'])),
      text(p, 'idNumber', 'ID number (optional)', { autocomplete: 'off' }, (v) => v.trim())),
    remove('Remove passenger', () => {
      data.passengers = data.passengers.filter((x) => x !== p);
      data.trips.forEach((t) => { t.passengerIds = t.passengerIds.filter((id) => id !== p.id); });
    }));

  function tripCard(t) {
    const people = el('fieldset');
    const issues = el('ul', { className: 'issues' });
    refreshers.push(() => {
      people.replaceChildren(el('legend', { textContent: `Passengers (up to ${T.maxPassengers(t)})` }), ...data.passengers.map((p) => {
        const input = el('input', { type: 'checkbox', checked: t.passengerIds.includes(p.id) });
        input.onchange = () => {
          t.passengerIds = input.checked ? [...t.passengerIds, p.id] : t.passengerIds.filter((id) => id !== p.id);
          save();
        };
        return el('label', { className: 'check' }, input, p.name || 'Unnamed passenger');
      }));
      issues.replaceChildren(...T.problems(data, t).map((i) => el('li', { textContent: i })));
    });
    return el('div', { className: 'card' },
      el('div', { className: 'grid' },
        text(t, 'from', 'From (station code, e.g. NDLS)', {}, upper),
        text(t, 'to', 'To (station code, e.g. MMCT)', {}, upper),
        text(t, 'date', 'Journey date', { type: 'date' }),
        text(t, 'train', 'Train number', { inputMode: 'numeric', maxLength: 5 }, (v) => v.trim()),
        select(t, 'cls', 'Class', Object.entries(T.CLASSES).map(([k, v]) => [k, `${v} (${k})`])),
        select(t, 'quota', 'Quota', T.QUOTAS.map((q) => [q, q])),
        select(t, 'originOffset', 'Train leaves its first station', [[0, 'Same day you board'], [1, '1 day earlier'], [2, '2 days earlier'], [3, '3 days earlier']]),
        text(t, 'mobile', 'Mobile number', { inputMode: 'numeric', maxLength: 10 }, (v) => v.trim()),
        select(t, 'insurance', 'Travel insurance', [['', 'Leave as is'], ['yes', 'Yes'], ['no', 'No']]),
        select(t, 'payment', 'Payment type', Object.entries(T.PAYMENTS))),
      people,
      el('fieldset', {}, check(t, 'confirmOnly', 'Book only if confirmed berths are allotted'), check(t, 'autoUpgrade', 'Consider for auto upgrade')),
      issues,
      remove('Remove trip', () => { data.trips = data.trips.filter((x) => x !== t); }));
  }

  function render() {
    refreshers.length = 0;
    const list = (id, items, card, empty) =>
      document.getElementById(id).replaceChildren(...(items.length ? items.map(card) : [el('p', { className: 'empty', textContent: empty })]));
    list('passengers', data.passengers, passengerCard, 'Add everyone who might travel. You can reuse them across trips.');
    list('trips', data.trips, tripCard, 'Add a trip, then select its passengers.');
    refresh();
  }
  document.getElementById('addPassenger').onclick = () => { data.passengers.push(T.newPassenger()); save(); render(); };
  document.getElementById('addTrip').onclick = () => {
    const t = T.newTrip();
    data.trips.push(t);
    data.activeTripId = t.id;
    save();
    render();
  };
  render();
})();
