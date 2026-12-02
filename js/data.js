// Mama's Pizza – tutti i contenuti del sito in un solo posto.
// Menù e prezzi: trascritti dai poster pubblicati su instagram.com/mamaspizza_ (settembre 2026).
// Le voci con "verified: false" o "TODO" vanno confermate dal titolare prima della messa online.

export const BRAND = {
  name: "Mama's Pizza",
  tagline: 'Qualità, passione e tanto gusto',
  instagram: 'https://www.instagram.com/mamaspizza_/',
};

// ---------------------------------------------------------------- SEDI
export const LOCATIONS = [
  {
    id: 'iseo',
    name: 'Iseo',
    address: 'Via Roma 11, 25049 Iseo (BS)', // TODO: indirizzo da una sola fonte web, da confermare
    addressVerified: false,
    phones: [
      { label: 'Fisso', display: '030 982 2247', tel: '+390309822247' },
      { label: 'Cellulare', display: '333 786 9455', tel: '+393337869455' },
    ],
    hours: null, // TODO: orari non pubblici (storia "ORARI" su Instagram, serve login)
  },
  {
    id: 'provaglio',
    name: "Provaglio d'Iseo",
    address: "Via Sebina, 25050 Provaglio d'Iseo (BS)", // TODO: manca il numero civico
    addressVerified: false,
    phones: [
      { label: 'Fisso', display: '030 982 3505', tel: '+390309823505' },
      { label: 'Cellulare', display: '334 255 9179', tel: '+393342559179' },
    ],
    // da swipein.restaurant (fonte terza): da confermare
    hours: [
      ['Lunedì', 'Chiuso'],
      ['Mar – Sab', '11:45–14:00 · 17:45–22:00'],
      ['Domenica', '17:45–22:00'],
    ],
  },
  {
    id: 'cazzago',
    name: 'Cazzago San Martino',
    address: null, // TODO: indirizzo non trovato
    addressVerified: false,
    phones: [
      { label: 'Fisso', display: '030 775 1301', tel: '+390307751301' },
      { label: 'Cellulare', display: '393 851 9318', tel: '+393938519318' },
    ],
    hours: null,
  },
];

// ---------------------------------------------------------------- CONSEGNA
// ATTENZIONE: tariffe e zone di ESEMPIO. Il titolare deve sostituirle con quelle reali.
export const DELIVERY = {
  confirmed: false,
  zones: {
    1: { label: 'Zona 1', fee: 1.5, min: 10, eta: '25–35 min' },
    2: { label: 'Zona 2', fee: 2.5, min: 15, eta: '35–45 min' },
    3: { label: 'Zona 3', fee: 3.5, min: 20, eta: '45–60 min' },
  },
  // [località, sede che consegna, zona]
  towns: [
    ['Iseo', 'iseo', 1], ['Pilzone', 'iseo', 1], ['Clusane', 'iseo', 2],
    ['Sulzano', 'iseo', 2], ['Sale Marasino', 'iseo', 3], ['Polaveno', 'iseo', 3],
    ["Provaglio d'Iseo", 'provaglio', 1], ['Provezze', 'provaglio', 1], ['Fantecolo', 'provaglio', 1],
    ['Timoline', 'provaglio', 2], ['Corte Franca', 'provaglio', 2], ['Monticelli Brusati', 'provaglio', 2],
    ['Ome', 'provaglio', 3], ['Rodengo Saiano', 'provaglio', 3],
    ['Cazzago San Martino', 'cazzago', 1], ['Bornato', 'cazzago', 1], ['Calino', 'cazzago', 1],
    ['Pedrocca', 'cazzago', 1], ['Passirano', 'cazzago', 2], ['Rovato', 'cazzago', 2],
    ['Erbusco', 'cazzago', 3], ['Paderno Franciacorta', 'cazzago', 3],
  ],
};

// ---------------------------------------------------------------- INGREDIENTI
// key -> etichetta mostrata. Le chiavi pilotano anche la grafica 3D (vedi pizza3d.js).
export const INGREDIENTS = {
  pomodoro: 'pomodoro', mozzarella: 'mozzarella', aglio: 'aglio', origano: 'origano',
  acciughe: 'acciughe', capperi: 'capperi', olive: 'olive nere', crudo: 'prosciutto crudo di Parma',
  cotto: 'prosciutto cotto', funghi: 'funghi', carciofi: 'carciofi', gorgonzola: 'gorgonzola',
  scamorza: 'scamorza', grana: 'grana', cipolla: 'cipolla', salsiccia: 'salsiccia',
  salameDolce: 'salame dolce', salamePiccante: 'salame piccante', peperoni: 'peperoni',
  porcini: 'funghi porcini', wurstel: 'würstel', patatine: 'patatine*', melanzane: 'melanzane',
  zucchine: 'zucchine', asparagi: 'asparagi', uovo: 'uovo', pancetta: 'pancetta',
  kebab: 'kebab', brie: 'brie', speck: 'speck', pomodorini: 'pomodorini', basilico: 'basilico',
  bufala: 'mozzarella di bufala', ananas: 'ananas', fruttiMare: 'frutti di mare misti*',
  salmone: 'salmone', gamberetti: 'gamberetti', tonno: 'tonno', calamari: 'calamari fritti*',
  rucola: 'rucola', bresaola: 'bresaola', pera: 'pera', ricotta: 'ricotta', spinaci: 'spinaci',
  friarielli: 'friarielli (cime di rapa)',
};

// Ingredienti messi "a fine cottura" o "dopo cottura" (come sul menù).
const AFTER = { crudo: 1, salameDolce: 1, pancetta: 1, speck: 1, bresaola: 1, bufala: 1 };

const P = (id, name, price, toppings, opts = {}) => ({ id, name, price, toppings, ...opts });
const R = ['pomodoro', 'mozzarella']; // base rossa
const B = ['mozzarella']; // base bianca

export const MENU = [
  {
    id: 'classiche',
    title: 'Le nostre pizze',
    items: [
      P('marinara', 'Marinara', 5.5, ['pomodoro', 'aglio', 'origano']),
      P('margherita', 'Margherita', 6.5, [...R], { star: true }),
      P('napoli', 'Napoli', 8, [...R, 'acciughe', 'origano']),
      P('romana', 'Romana', 9, [...R, 'acciughe', 'capperi', 'origano']),
      P('siciliana', 'Siciliana', 9, ['pomodoro', 'acciughe', 'capperi', 'olive', 'origano']),
      P('crudo', 'Crudo', 11, [...R, 'crudo']),
      P('cotto', 'Cotto', 9, [...R, 'cotto']),
      P('prosciutto-funghi', 'Prosciutto e funghi', 9.5, [...R, 'cotto', 'funghi']),
      P('prosciutto-carciofi', 'Prosciutto e carciofi', 9.5, [...R, 'cotto', 'carciofi']),
      P('capricciosa', 'Capricciosa', 10, [...R, 'funghi', 'carciofi', 'cotto']),
      P('quattro-stagioni', 'Quattro Stagioni', 10, [...R, 'funghi', 'carciofi', 'cotto'], { layout: 'quarters' }),
      P('quattro-formaggi', 'Quattro Formaggi', 10.5, [...R, 'gorgonzola', 'scamorza', 'grana']),
      P('gorgonzola', 'Gorgonzola', 10, [...R, 'gorgonzola']),
      P('pugliese', 'Pugliese', 9.5, [...R, 'cipolla', 'grana']),
      P('salsiccia', 'Salsiccia', 8.5, [...R, 'salsiccia']),
      P('salame-dolce', 'Salame Dolce', 9, [...R, 'salameDolce']),
      P('diavola', 'Diavola', 9.5, [...R, 'salamePiccante', 'peperoni', 'olive'], { hot: true }),
      P('calabrese', 'Calabrese', 9, [...R, 'salamePiccante'], { hot: true }),
      P('porcini', 'Porcini', 10, [...R, 'porcini']),
      P('americana', 'Americana', 10, [...R, 'wurstel', 'patatine']),
      P('verdure', 'Verdure', 10, [...R, 'melanzane', 'peperoni', 'zucchine', 'grana'], { veg: true }),
      P('asparagi', 'Asparagi', 9, [...R, 'asparagi', 'grana'], { veg: true }),
      P('bismark', 'Bismark', 10, [...R, 'cotto', 'uovo', 'grana']),
      P('contadina', 'Contadina', 10, [...R, 'uovo', 'grana', 'pancetta']),
      P('parmigiana', 'Parmigiana', 9, [...R, 'melanzane', 'grana'], { veg: true }),
      P('leone', 'Leone', 9.5, [...R, 'patatine']),
      P('la-nic', 'La Nic', 10, ['pomodoro', 'salsiccia', 'porcini', 'aglio', 'origano']),
      P('la-turca', 'La Turca', 11, [...R, 'kebab']),
      P('tirolese', 'Tirolese', 10.5, [...R, 'brie', 'speck']),
      P('belve', 'Belve', 10, ['pomodoro', 'salamePiccante', 'capperi', 'acciughe', 'grana'], { hot: true }),
      P('caprese', 'Caprese', 10, ['pomodoro', 'pomodorini', 'basilico', 'bufala'], { veg: true }),
      P('farcita', 'Farcita', 11, [...R, 'funghi', 'carciofi', 'cotto', 'wurstel', 'olive', 'acciughe']),
      P('duchessa', 'Duchessa', 10.5, [...R, 'cotto', 'funghi', 'carciofi', 'uovo', 'grana']),
      P('bomba', 'Bomba', 11, [...R, 'salamePiccante', 'peperoni', 'cipolla', 'uovo', 'grana'], { hot: true }),
      P('hawaii', 'Hawaii', 10, [...R, 'cotto', 'ananas']),
      P('calzone', 'Calzone', 9, [...R, 'cotto'], { shape: 'calzone' }),
      P('calzone-farcito', 'Calzone Farcito', 10, [...R, 'cotto', 'funghi', 'carciofi'], { shape: 'calzone' }),
    ],
  },
  {
    id: 'mare',
    title: 'Le pizze del nostro mare',
    items: [
      P('frutti-di-mare', 'Frutti di mare', 11, [...R, 'fruttiMare']),
      P('salmone-gamberetti', 'Salmone e Gamberetti', 11, [...R, 'salmone', 'gamberetti']),
      P('tonno', 'Tonno', 9, [...R, 'tonno']),
      P('tonno-cipolla', 'Tonno e Cipolla', 9.5, [...R, 'tonno', 'cipolla']),
      P('mare-monti', 'Mare e Monti', 12, [...R, 'porcini', 'fruttiMare']),
      P('gamberetti-zucchine', 'Gamberetti e Zucchine', 11, [...R, 'gamberetti', 'zucchine']),
      P('calamari', 'Calamari', 12, [...R, 'calamari']),
    ],
  },
  {
    id: 'bianche',
    title: 'Le pizze bianche',
    items: [
      P('italia', 'Italia', 9, [...B, 'pomodorini', 'rucola'], { veg: true }),
      P('iseana', 'Iseana', 11, [...B, 'porcini', 'grana', 'bresaola'], { star: true }),
      P('maddalena', 'Maddalena', 10, [...B, 'gorgonzola', 'pera'], { veg: true }),
      P('tramontana', 'Tramontana', 9.5, [...B, 'scamorza', 'pomodorini', 'rucola'], { veg: true }),
      P('chiarina', 'Chiarina', 10, [...B, 'bufala', 'pomodorini', 'rucola'], { veg: true }),
      P('speck-rucola', 'Speck e Rucola', 10, [...B, 'rucola', 'speck']),
      P('ricotta-spinaci', 'Ricotta e Spinaci', 9.5, [...B, 'ricotta', 'spinaci'], { veg: true }),
      P('safri', 'Safri', 10, [...B, 'salsiccia', 'friarielli']),
      P('sasa', 'Sasa', 10, [...B, 'salsiccia', 'peperoni', 'grana']),
    ],
  },
];

export const FORMATS = [
  { id: 'family', name: 'Pizze Family', from: 15, to: 30, maxTastes: 3, note: 'La tonda grande da dividere' },
  { id: 'metro', name: 'Pizze Metro', from: 25, to: 42, maxTastes: 4, note: 'Un metro di pizza per la tavolata' },
  { id: 'mezzometro', name: 'Pizze Mezzo Metro', ask: true, note: 'Mezzo metro di pizza, per due o tre persone' }, // prezzo da avere da Mama's
  { id: 'teglia', name: 'Pizza in Teglia al trancio', from: 2.5, to: 2.5, slice: true, maxTastes: 1, note: 'Tonda e alta, più spessa delle altre: la tagliamo e la vendiamo a tranci' },
];

export const KEBAB = [
  { id: 'kebab-panino', name: 'Kebab Panino', price: 6 },
  { id: 'kebab-panino-p', name: 'Kebab Panino con patatine*', price: 7 },
  { id: 'kebab-tortillas', name: 'Piadina Kebab', price: 7 },
  { id: 'kebab-tortillas-p', name: 'Piadina Kebab con patatine*', price: 8 },
  { id: 'kebab-piatto', name: 'Kebab Piatto', price: 9 },
  { id: 'kebab-piatto-p', name: 'Kebab Piatto con patatine*', price: 10 },
  { id: 'panozzo', name: 'Panozzo Kebab', price: 9 },
  { id: 'panozzo-p', name: 'Panozzo Kebab con patatine*', price: 10 },
];
export const KEBAB_NOTE = 'Sempre con insalata, pomodori, cipolle, salsa piccante e salsa yogurt.';
export const EXTRAS = [
  { id: 'panpizza', name: 'PanPizza farcito', price: 6, priceTo: 10 },
];
// Dalle storie in evidenza su Instagram: esistono, ma i dettagli non sono pubblici.
export const ALSO = ['Menù pranzo', 'Frittura', 'Bibite', 'Senza glutine'];

export const isAfterBake = (k) => !!AFTER[k];
export const allPizzas = () => MENU.flatMap((c) => c.items.map((i) => ({ ...i, category: c.id })));
export const euro = (n) =>
  '€ ' + n.toLocaleString('it-IT', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
