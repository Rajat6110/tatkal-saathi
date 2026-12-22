// Shared data and pure helpers. Used by the options page, the content script and the tests.
(function (root) {
  const CLASSES = {
    '1A': 'AC First Class', '2A': 'AC 2 Tier', '3A': 'AC 3 Tier', '3E': 'AC 3 Economy',
    CC: 'AC Chair Car', EC: 'Executive Chair Car', SL: 'Sleeper', '2S': 'Second Sitting', FC: 'First Class',
  };
  const NON_AC = ['SL', '2S', 'FC'];
  const QUOTAS = ['TATKAL', 'PREMIUM TATKAL', 'GENERAL', 'LADIES'];
  const GENDERS = { M: 'Male', F: 'Female', T: 'Transgender' };
  const BERTHS = {
    '': 'No preference', LB: 'Lower', MB: 'Middle', UB: 'Upper',
    SL: 'Side Lower', SU: 'Side Upper', WS: 'Window Side',
  };
  const FOODS = { '': 'Leave as is', V: 'Veg', N: 'Non Veg', D: 'No Food' };
  const ID_TYPES = ['', 'Aadhaar', 'PAN Card', 'Passport', 'Voter ID', 'Driving Licence', 'Student ID', 'Government ID'];
  const PAYMENTS = { '': 'Leave as is', 2: 'BHIM / UPI', 3: 'Cards, net banking, wallets' };

  const isTatkal = (trip) => /TATKAL/.test(trip.quota);
  const maxPassengers = (trip) => (isTatkal(trip) ? 4 : 6);
  const newId = () => Math.random().toString(36).slice(2, 10);
  const newPassenger = () => ({
    id: newId(), name: '', age: '', gender: 'M', berth: '', food: '', nationality: 'IN', idType: '', idNumber: '',
  });
  const newTrip = () => ({
    id: newId(), from: '', to: '', date: '', train: '', cls: '3A', quota: 'TATKAL', originOffset: 0,
    passengerIds: [], mobile: '', autoUpgrade: false, confirmOnly: true, insurance: '', payment: '',
  });

  // '2026-12-25' -> '25/12/2026', the format IRCTC's date box expects
  const irctcDate = (iso) => iso.split('-').reverse().join('/');

  // Tatkal opens the day before the train leaves its first station: 10:00 IST for AC, 11:00 IST for non-AC.
  function tatkalOpensAt(trip) {
    if (!isTatkal(trip) || !trip.date) return null;
    const [y, m, d] = trip.date.split('-').map(Number);
    const hour = NON_AC.includes(trip.cls) ? 11 : 10;
    return Date.UTC(y, m - 1, d - 1 - Number(trip.originOffset || 0), hour) - 5.5 * 3600e3;
  }

  function countdown(ms) {
    const s = Math.ceil(ms / 1000);
    const pad = (n) => String(n).padStart(2, '0');
    const days = Math.floor(s / 86400);
    const clock = `${pad(Math.floor(s / 3600) % 24)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
    return days ? `${days}d ${clock}` : clock;
  }

  const tripPassengers = (data, trip) =>
    trip.passengerIds.map((id) => data.passengers.find((p) => p.id === id)).filter(Boolean);

  function problems(data, trip) {
    const out = [];
    const people = tripPassengers(data, trip);
    if (!trip.from) out.push('Add a From station.');
    if (!trip.to) out.push('Add a To station.');
    if (!trip.date) out.push('Choose a journey date.');
    if (trip.train && !/^\d{5}$/.test(trip.train)) out.push('Train number must be 5 digits.');
    if (trip.mobile && !/^[6-9]\d{9}$/.test(trip.mobile)) out.push('Mobile number must be 10 digits, without +91.');
    if (!people.length) out.push('Select at least one passenger.');
    if (people.length > maxPassengers(trip)) {
      out.push(`This quota allows ${maxPassengers(trip)} passengers; you selected ${people.length}.`);
    }
    for (const p of people) {
      const who = p.name.trim() || 'Unnamed passenger';
      if (p.name.trim().length < 3) out.push(`${who}: enter the full name.`);
      const age = Number(p.age);
      if (!Number.isInteger(age) || age < 1 || age > 125) out.push(`${who}: enter an age from 1 to 125.`);
    }
    return out;
  }

  const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

  // Picks a station only when it is unambiguous. IRCTC lists stations like "NEW DELHI - NDLS (NEW DELHI)".
  function pickStation(texts, wanted) {
    const want = norm(wanted);
    const byCode = texts.findIndex((t) => {
      const m = t.match(/-\s*([A-Za-z]{1,5})\b/);
      return m && m[1].toLowerCase() === want;
    });
    if (byCode >= 0) return byCode;
    const byName = texts.map((t, i) => [norm(t.split(' - ')[0]), i]).filter(([n]) => n === want);
    return byName.length === 1 ? byName[0][1] : -1;
  }

  root.TFF = {
    CLASSES, QUOTAS, GENDERS, BERTHS, FOODS, ID_TYPES, PAYMENTS, isTatkal, maxPassengers, newPassenger, newTrip,
    irctcDate, tatkalOpensAt, countdown, tripPassengers, problems, norm, pickStation,
    load: async () => ({ passengers: [], trips: [], activeTripId: '', ...(await chrome.storage.local.get(null)) }),
    save: (data) => chrome.storage.local.set(data),
  };
})(globalThis);
