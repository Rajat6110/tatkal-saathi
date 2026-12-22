// Fills IRCTC's forms. It never clicks Search, Book, Continue or Pay, and never touches login, CAPTCHA or OTP.
// If IRCTC changes its page, SELECTORS is the place to update.
(function () {
  const T = globalThis.TFF;
  const SELECTORS = {
    origin: ['p-autocomplete[formcontrolname="origin"] input', '#origin input', 'input#origin'],
    destination: ['p-autocomplete[formcontrolname="destination"] input', '#destination input', 'input#destination'],
    date: ['p-calendar[formcontrolname="journeyDate"] input', '#jDate input', 'input#jDate'],
    cls: ['[formcontrolname="journeyClass"]', '#journeyClass'],
    quota: ['[formcontrolname="journeyQuota"]', '#journeyQuota'],
    suggestion: ['li[role="option"]', '.ui-autocomplete-list-item', '.p-autocomplete-item'],
    dropdownOption: ['li[role="option"]', '.ui-dropdown-item', '.p-dropdown-item'],
    train: ['app-train-avl-enq'],
    trainName: ['.train-heading'],
    classTile: ['.pre-avl'],
    age: ['input[formcontrolname="passengerAge"]'],
    name: ['p-autocomplete[formcontrolname="passengerName"] input', 'input[formcontrolname="passengerName"]'],
    addPassenger: ['.prenext'],
    mobile: ['input[formcontrolname="mobileNumber"]', 'input#mobileNumber'],
    autoUpgrade: ['input[formcontrolname="autoUpgradationSelected"]', '[formcontrolname="autoUpgradationSelected"] input', 'input#autoUpgradation'],
    confirmOnly: ['input[formcontrolname="bookOnlyIfCnf"]', '[formcontrolname="bookOnlyIfCnf"] input', 'input#confirmberths'],
  };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const visible = (el) => el.getClientRects().length > 0;
  const all = (key, scope = document) => [...scope.querySelectorAll(SELECTORS[key].join(','))];
  const find = (key, scope) => all(key, scope).find(visible) || all(key, scope)[0] || null;

  async function until(fn, ms = 3000) {
    const end = Date.now() + ms;
    for (;;) {
      const v = fn();
      if (v) return v;
      if (Date.now() > end) return null;
      await sleep(40);
    }
  }

  const key = (el, type, code, name) =>
    el.dispatchEvent(new KeyboardEvent(type, { key: name, keyCode: code, which: code, bubbles: true }));

  // The native setter plus these events is what Angular and PrimeNG listen for.
  function type(el, value) {
    el.focus();
    key(el, 'keydown', 229, 'Unidentified'); // PrimeNG's calendar ignores input that has no keydown first
    const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    key(el, 'keyup', 229, 'Unidentified');
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  const blur = (el) => { el.dispatchEvent(new Event('blur')); el.blur(); };

  async function setText(el, value) {
    if (!el) return 'field not found';
    if (el.maxLength > 0 && String(value).length > el.maxLength) return `IRCTC allows only ${el.maxLength} characters`;
    type(el, value);
    blur(el);
    await sleep(20);
    return el.value === String(value) ? '' : 'the page did not accept it';
  }

  async function setStation(el, wanted) {
    if (!el) return 'field not found';
    const code = new RegExp(`-\\s*${T.norm(wanted)}\\b`, 'i');
    if (code.test(el.value)) return '';
    const old = new Set(all('suggestion').filter(visible).map((o) => o.textContent));
    type(el, wanted);
    const hit = await until(() => {
      const options = all('suggestion').filter(visible);
      const i = T.pickStation(options.map((o) => o.textContent.trim()), wanted);
      return i >= 0 && !(old.size && old.has(options[i].textContent)) ? options[i] : null;
    }, 4000);
    if (!hit) return `no exact match for "${wanted}"; use the station code, or pick it yourself`;
    const label = hit.textContent.trim();
    hit.click();
    const done = await until(() => el.value && el.value !== wanted && T.norm(label).includes(T.norm(el.value).split(' ')[0]), 1000);
    return done ? '' : 'the page did not accept it';
  }

  async function setDate(el, iso) {
    if (!el) return 'field not found';
    const value = T.irctcDate(iso);
    type(el, value);
    key(el, 'keydown', 27, 'Escape'); // closes the calendar popup
    blur(el);
    await sleep(100);
    return el.value === value ? '' : 'the page did not accept it';
  }

  const words = (a, b) => ` ${T.norm(a)} `.includes(` ${T.norm(b)} `);

  // Handles both a plain <select> and PrimeNG's p-dropdown. `code` is an option value, `label` its text.
  async function choose(el, code, label) {
    if (!el) return 'field not found';
    const matches = (text) => T.norm(text) === T.norm(label);
    const select = el.matches('select') ? el : null;
    if (select) {
      const options = [...select.options];
      const option = (code && options.find((o) => o.value === code || o.value.endsWith(`: ${code}`))) || options.find((o) => matches(o.text));
      if (!option) return `"${label}" is not offered here`;
      type(select, option.value);
      await sleep(20);
      return select.value === option.value ? '' : 'the page did not accept it';
    }
    const shown = () => el.querySelector('.ui-dropdown-label, .p-dropdown-label')?.textContent || '';
    const fits = (text) => matches(text) || (code && new RegExp(`\\(${code}\\)`).test(text));
    if (fits(shown())) return '';
    (el.querySelector('.ui-dropdown, .p-dropdown') || el).click();
    const option = await until(() => all('dropdownOption', el).concat(all('dropdownOption')).find((o) => visible(o) && fits(o.textContent)), 1500);
    if (!option) {
      key(el.querySelector('input') || el, 'keydown', 27, 'Escape');
      return `"${label}" is not offered here`;
    }
    option.click();
    return (await until(() => fits(shown()), 1000)) ? '' : 'the page did not accept it';
  }

  async function setChecked(el, on) {
    if (!el) return 'not offered on this page';
    if (el.checked !== on) el.click();
    await sleep(30);
    return el.checked === on ? '' : 'the page did not accept it';
  }

  async function setRadio(selector) {
    const el = document.querySelector(selector);
    if (!el) return 'not offered on this page';
    return setChecked(el, true);
  }

  function pageType() {
    if (find('age')) return 'passengers';
    if (find('train')) return 'results';
    if (find('origin') && find('date')) return 'search';
    return 'other';
  }

  async function fillSearch(trip, report) {
    report('From', await setStation(find('origin'), trip.from));
    report('To', await setStation(find('destination'), trip.to));
    report('Date', await setDate(find('date'), trip.date));
    report('Class', await choose(find('cls'), trip.cls, T.CLASSES[trip.cls]));
    report('Quota', await choose(find('quota'), '', trip.quota));
  }

  async function showTrain(trip, report) {
    document.querySelectorAll('[data-tff-mark]').forEach((el) => { el.style.outline = ''; el.removeAttribute('data-tff-mark'); });
    const mark = (el) => { el.style.outline = '3px solid #e8590c'; el.setAttribute('data-tff-mark', ''); };
    if (!trip.train) return report('Train', 'no train number saved for this trip');
    const card = all('train').find((c) => (find('trainName', c) || c).textContent.includes(trip.train));
    if (!card) return report('Train', `${trip.train} is not in this list`);
    mark(card);
    card.scrollIntoView({ block: 'center' });
    report('Train', '');
    const tile = all('classTile', card).find((t) => t.textContent.includes(`(${trip.cls})`));
    if (tile) mark(tile);
    report('Class', tile ? '' : `${trip.cls} is not shown for this train`);
  }

  function rowOf(age) {
    let row = age.closest('app-passenger');
    if (row) return row;
    row = age.parentElement;
    while (row.parentElement && !all('name', row).length) row = row.parentElement;
    return row;
  }
  const rows = () => all('age').filter(visible).map(rowOf);

  async function fillId(row, p, report) {
    const named = (re, tag) => [...row.querySelectorAll('[formcontrolname]')]
      .find((el) => re.test(el.getAttribute('formcontrolname')) && el.matches(tag));
    const typeEl = named(/(card|id).*type/i, 'select, p-dropdown');
    const numEl = named(/(card|id).*(num|no$)/i, 'input');
    if (!typeEl && !numEl) return;
    if (typeEl && p.idType) {
      const option = [...(typeEl.options || [])].find((o) => words(o.text, p.idType) || words(o.text, p.idType.split(' ')[0]));
      report(`${p.name}: ID type`, await choose(typeEl, '', option ? option.text : p.idType));
    }
    if (numEl && p.idNumber) report(`${p.name}: ID number`, await setText(numEl, p.idNumber));
  }

  async function fillPassengers(trip, people, report) {
    for (let i = 0; i < people.length; i++) {
      const p = people[i];
      if (rows().length <= i) {
        const add = all('addPassenger').find((el) => visible(el) && /add passenger/i.test(el.textContent));
        add?.click();
        if (!add || !(await until(() => rows().length > i, 2000))) {
          report(p.name, 'could not add another passenger row');
          break;
        }
      }
      const field = (name) => rows()[i].querySelector(`[formcontrolname="${name}"]`);
      report(`${p.name}: name`, await setText(find('name', rows()[i]), p.name.trim()));
      report(`${p.name}: age`, await setText(find('age', rows()[i]), String(p.age)));
      report(`${p.name}: gender`, await choose(field('passengerGender'), p.gender, T.GENDERS[p.gender]));
      if (p.nationality && field('passengerNationality')) {
        report(`${p.name}: nationality`, await choose(field('passengerNationality'), p.nationality, p.nationality));
      }
      if (p.berth) report(`${p.name}: berth`, await choose(field('passengerBerthChoice'), p.berth, T.BERTHS[p.berth]));
      if (p.food && field('passengerFoodChoice')) {
        report(`${p.name}: food`, await choose(field('passengerFoodChoice'), p.food, T.FOODS[p.food]));
      }
      await fillId(rows()[i], p, report);
      if (Number(p.age) < 12) report(`${p.name}: child`, 'check the child berth option yourself');
    }
    if (rows().length > people.length) report('Passengers', `the page has ${rows().length} rows; remove the extra ones`);

    if (trip.mobile) report('Mobile', await setText(find('mobile'), trip.mobile));
    if (trip.autoUpgrade || find('autoUpgrade')) report('Auto upgrade', await setChecked(find('autoUpgrade'), trip.autoUpgrade));
    if (trip.confirmOnly || find('confirmOnly')) report('Confirmed berths only', await setChecked(find('confirmOnly'), trip.confirmOnly));
    if (trip.insurance) {
      report('Insurance', await setRadio(`input[type="radio"][name^="travelInsuranceOpted"][value="${trip.insurance === 'yes'}"]`));
    }
    if (trip.payment) report('Payment type', await setRadio(`input[type="radio"][name="paymentType"][value="${trip.payment}"]`));
  }

  async function fill(data, trip) {
    const results = [];
    const report = (label, problem) => results.push({ label, problem });
    const page = pageType();
    if (page === 'search') await fillSearch(trip, report);
    if (page === 'results') await showTrain(trip, report);
    if (page === 'passengers') await fillPassengers(trip, T.tripPassengers(data, trip), report);
    return results;
  }

  globalThis.TFFFill = { fill, pageType };
})();
