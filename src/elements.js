// ============================================================================
// ELEMENT REGISTRY, NAMED ALLOYS & UNIVERSAL DYNAMIC MIXING ENGINE
// ============================================================================

const STATE_EMPTY = 0;
const STATE_SOLID = 1;
const STATE_POWDER = 2;
const STATE_LIQUID = 3;
const STATE_GAS = 4;
const STATE_MACHINE = 5;

const CATEGORIES = [
  { id: 'metals',   label: 'Metals' },
  { id: 'alloys',   label: 'Alloys' },
  { id: 'earth',    label: 'Earth' },
  { id: 'liquids',  label: 'Liquids' },
  { id: 'acids',    label: 'Acids' },
  { id: 'potions',  label: 'Potions' },
  { id: 'gases',    label: 'Gases' },
  { id: 'boom',     label: 'Boom' },
  { id: 'life',     label: 'Life' },
  { id: 'machines', label: 'Machines' },
  { id: 'tools',    label: 'Tools' },
];

const ELEMENTS = [];      // Indexed by material ID (0..65535)
const EL = {};            // Name-to-ID map (e.g., EL.GOLD, EL.IRON)
const BASE_ELEMENT_IDS = [];
const DYNAMIC_START_ID = 256;
let nextDynamicId = DYNAMIC_START_ID;

function defEl(key, cfg) {
  const id = ELEMENTS.length;
  const el = {
    id,
    key,
    name: cfg.name,
    short: cfg.short || cfg.name,
    cat: cfg.cat || 'earth',
    state: cfg.state ?? STATE_SOLID,
    color: cfg.color || [160, 150, 140],
    grain: cfg.grain ?? 14,
    density: cfg.density ?? 5.0,
    mp: cfg.mp ?? Infinity,        // Melting point °C
    bp: cfg.bp ?? Infinity,        // Boiling point °C
    fp: cfg.fp ?? -Infinity,       // Freezing point °C
    cond: cfg.cond ?? 0.15,        // Thermal conductivity 0..1
    elec: cfg.elec ?? 0,           // Electrical conductivity 0..1
    acidRes: cfg.acidRes ?? 0,     // 0=weak, 1=moderate, 2=strong(aqua regia/HF), 3=immune
    flammable: cfg.flammable ?? 0, // 0..1
    burnTemp: cfg.burnTemp ?? 300,
    radioactive: cfg.radioactive ?? 0,
    isMetal: !!cfg.isMetal,
    isAlloy: !!cfg.isAlloy,
    isAcid: !!cfg.isAcid,
    isBase: !!cfg.isBase,
    isOrganic: !!cfg.isOrganic,
    isExplosive: !!cfg.isExplosive,
    viscosity: cfg.viscosity ?? 0, // 0=fast liquid, 0.9=tar/honey
    pattern: cfg.pattern || 0,     // 1=brick, 2=wood, 3=crystal, 4=metal
    defaultTemp: cfg.defaultTemp ?? 20,
    meltTo: cfg.meltTo || null,    // Optional target key on melt (e.g. Sand->GLASS)
    boilTo: cfg.boilTo || null,
    freezeTo: cfg.freezeTo || null,
    desc: cfg.desc || '',
    dynamic: false,
    recipe: cfg.recipe || null,
    parents: null,
  };
  ELEMENTS.push(el);
  EL[key] = id;
  if (id > 0) BASE_ELEMENT_IDS.push(id);
  return id;
}

// 0: EMPTY
defEl('EMPTY', { name: 'Empty', cat: 'tools', state: STATE_EMPTY, color: [18, 16, 14], grain: 0, density: 0, cond: 0.04, desc: 'Air' });

// ==================== METALS (25) ====================
defEl('IRON',      { name: 'Iron',      cat: 'metals', state: STATE_SOLID,  color: [138, 142, 148], grain: 14, density: 7.9,  mp: 1538, cond: 0.72, elec: 0.70, acidRes: 0, isMetal: true, pattern: 4, desc: 'Strong metal. Melts at 1538°C; alloys with Gold, Coal, Chromium, Nickel.' });
defEl('GOLD',      { name: 'Gold',      cat: 'metals', state: STATE_SOLID,  color: [232, 188, 58],  grain: 16, density: 19.3, mp: 1064, cond: 0.94, elec: 0.95, acidRes: 2, isMetal: true, pattern: 4, desc: 'Noble dense metal. Melts at 1064°C; only Aqua Regia dissolves it!' });
defEl('SILVER',    { name: 'Silver',    cat: 'metals', state: STATE_SOLID,  color: [212, 214, 220], grain: 12, density: 10.5, mp: 962,  cond: 0.98, elec: 0.99, acidRes: 1, isMetal: true, pattern: 4, desc: 'Highest conductivity metal. Melts at 962°C; dissolved by Nitric/Aqua Regia.' });
defEl('COPPER',    { name: 'Copper',    cat: 'metals', state: STATE_SOLID,  color: [198, 114, 68],  grain: 14, density: 8.9,  mp: 1085, cond: 0.96, elec: 0.97, acidRes: 1, isMetal: true, pattern: 4, desc: 'Warm conductor. Melts at 1085°C; forms Bronze with Tin & Brass with Zinc.' });
defEl('TIN',       { name: 'Tin',       cat: 'metals', state: STATE_SOLID,  color: [176, 178, 182], grain: 12, density: 7.3,  mp: 232,  cond: 0.65, elec: 0.65, acidRes: 0, isMetal: true, pattern: 4, desc: 'Low-melting metal (232°C). Forms Bronze with Copper & Solder with Lead.' });
defEl('ZINC',      { name: 'Zinc',      cat: 'metals', state: STATE_SOLID,  color: [152, 160, 168], grain: 13, density: 7.1,  mp: 420,  cond: 0.70, elec: 0.68, acidRes: 0, isMetal: true, pattern: 4, desc: 'Melts at 420°C. Forms Brass with Copper; fizzes in acids.' });
defEl('ALUMINUM',  { name: 'Aluminum',  cat: 'metals', state: STATE_SOLID,  color: [196, 200, 206], grain: 10, density: 2.7,  mp: 660,  cond: 0.86, elec: 0.85, acidRes: 0, isMetal: true, pattern: 4, desc: 'Light silvery metal (660°C). Forms aerospace Ti-Al Alloy with Titanium.' });
defEl('LEAD',      { name: 'Lead',      cat: 'metals', state: STATE_SOLID,  color: [98, 100, 108],  grain: 12, density: 11.3, mp: 327,  cond: 0.45, elec: 0.50, acidRes: 1, isMetal: true, pattern: 4, desc: 'Heavy soft metal (327°C). Forms low-melt Solder with Tin.' });
defEl('TITANIUM',  { name: 'Titanium',  cat: 'metals', state: STATE_SOLID,  color: [148, 152, 162], grain: 12, density: 4.5,  mp: 1668, cond: 0.50, elec: 0.55, acidRes: 2, isMetal: true, pattern: 4, desc: 'Ultra-tough metal (1668°C). Resists most acids except Aqua Regia & HF.' });
defEl('TUNGSTEN',  { name: 'Tungsten',  cat: 'metals', state: STATE_SOLID,  color: [84, 86, 92],    grain: 10, density: 19.3, mp: 3422, cond: 0.75, elec: 0.72, acidRes: 3, isMetal: true, pattern: 4, desc: 'Highest melting point metal (3422°C). Ideal for smelter crucibles!' });
defEl('NICKEL',    { name: 'Nickel',    cat: 'metals', state: STATE_SOLID,  color: [174, 170, 160], grain: 12, density: 8.9,  mp: 1455, cond: 0.72, elec: 0.72, acidRes: 1, isMetal: true, pattern: 4, desc: 'Corrosion-resistant metal (1455°C). Forms Nichrome & White Gold.' });
defEl('CHROMIUM',  { name: 'Chromium',  cat: 'metals', state: STATE_SOLID,  color: [204, 208, 214], grain: 10, density: 7.2,  mp: 1907, cond: 0.68, elec: 0.68, acidRes: 2, isMetal: true, pattern: 4, desc: 'Hard lustrous metal (1907°C). Alloys with Steel into Stainless Steel.' });
defEl('COBALT',    { name: 'Cobalt',    cat: 'metals', state: STATE_SOLID,  color: [108, 118, 146], grain: 14, density: 8.9,  mp: 1495, cond: 0.70, elec: 0.70, acidRes: 1, isMetal: true, pattern: 4, desc: 'Deep steel-slate metal (1495°C). Mixes into superalloys.' });
defEl('PLATINUM',  { name: 'Platinum',  cat: 'metals', state: STATE_SOLID,  color: [218, 216, 210], grain: 10, density: 21.4, mp: 1768, cond: 0.80, elec: 0.82, acidRes: 2, isMetal: true, pattern: 4, desc: 'Ultra-dense noble metal (1768°C). Only Aqua Regia dissolves it.' });
defEl('MAGNESIUM', { name: 'Magnesium', cat: 'metals', state: STATE_SOLID,  color: [206, 206, 198], grain: 14, density: 1.7,  mp: 650,  cond: 0.80, elec: 0.80, acidRes: 0, isMetal: true, flammable: 0.7, burnTemp: 470, pattern: 4, desc: 'Light reactive metal. Ignites >470°C with intense white-warm sparks!' });
defEl('LITHIUM',   { name: 'Lithium',   cat: 'metals', state: STATE_SOLID,  color: [188, 184, 180], grain: 12, density: 0.53, mp: 180,  cond: 0.75, elec: 0.75, acidRes: 0, isMetal: true, flammable: 0.6, burnTemp: 180, desc: 'Ultra-light alkali metal. Reacts furiously with Water!' });
defEl('SODIUM',    { name: 'Sodium',    cat: 'metals', state: STATE_SOLID,  color: [198, 194, 186], grain: 12, density: 0.97, mp: 98,   cond: 0.82, elec: 0.82, acidRes: 0, isMetal: true, flammable: 0.7, burnTemp: 120, desc: 'Soft alkali metal (98°C). Explodes violently on contact with Water!' });
defEl('POTASSIUM', { name: 'Potassium', cat: 'metals', state: STATE_SOLID,  color: [182, 176, 186], grain: 14, density: 0.86, mp: 64,   cond: 0.78, elec: 0.78, acidRes: 0, isMetal: true, flammable: 0.8, burnTemp: 90,  desc: 'Hyper-reactive alkali metal (64°C). Massive explosion on Water!' });
defEl('CALCIUM',   { name: 'Calcium',   cat: 'metals', state: STATE_SOLID,  color: [204, 198, 188], grain: 14, density: 1.55, mp: 842,  cond: 0.65, elec: 0.65, acidRes: 0, isMetal: true, desc: 'Reactive alkaline metal. Fizzes in water releasing Hydrogen + heat.' });
defEl('URANIUM',   { name: 'Uranium',   cat: 'metals', state: STATE_SOLID,  color: [116, 134, 92],  grain: 16, density: 19.1, mp: 1132, cond: 0.55, elec: 0.55, acidRes: 1, isMetal: true, radioactive: 1, pattern: 4, desc: 'Radioactive heavy metal. Self-heats and radiates warm decay sparks.' });
defEl('PLUTONIUM', { name: 'Plutonium', cat: 'metals', state: STATE_SOLID,  color: [134, 112, 92],  grain: 18, density: 19.8, mp: 640,  cond: 0.55, elec: 0.55, acidRes: 1, isMetal: true, radioactive: 2, pattern: 4, desc: 'Intensely radioactive! Self-heats past 850°C and melts nearby metals.' });
defEl('MERCURY',   { name: 'Mercury',   cat: 'metals', state: STATE_LIQUID, color: [186, 192, 200], grain: 8,  density: 13.5, fp: -39, bp: 357, cond: 0.75, elec: 0.85, acidRes: 1, isMetal: true, desc: 'Dense liquid metal. Conducts electricity & forms Amalgams with Gold/Silver!' });
defEl('BISMUTH',   { name: 'Bismuth',   cat: 'metals', state: STATE_SOLID,  color: [176, 148, 168], grain: 28, density: 9.8,  mp: 271,  cond: 0.35, elec: 0.45, acidRes: 1, isMetal: true, pattern: 3, desc: 'Iridescent crystalline metal with low 271°C melting point.' });
defEl('GALLIUM',   { name: 'Gallium',   cat: 'metals', state: STATE_SOLID,  color: [184, 190, 202], grain: 10, density: 5.9,  mp: 30,   cond: 0.65, elec: 0.70, acidRes: 0, isMetal: true, pattern: 4, desc: 'Melts at just 30°C — warm water or mild heat turns it liquid!' });
defEl('RUST',      { name: 'Rust',      cat: 'metals', state: STATE_POWDER, color: [158, 72, 38],   grain: 20, density: 5.2,  mp: 1565, cond: 0.20, elec: 0.05, acidRes: 0, desc: 'Iron oxide powder. Phosphoric Acid restores it back to Iron.' });

// ==================== ALLOYS (14 Pre-selectable + Unlimited Dynamic!) ====================
defEl('AURIC_IRON',      { name: 'Auric Iron',      short: 'AuricFe', cat: 'alloys', state: STATE_SOLID, color: [198, 166, 98],  grain: 20, density: 13.6, mp: 1240, cond: 0.85, elec: 0.84, acidRes: 2, isMetal: true, isAlloy: true, pattern: 4, recipe: 'Gold + Iron', desc: 'Shimmering gold-flecked steel forged from molten Gold + Iron.' });
defEl('BRONZE',          { name: 'Bronze',          cat: 'alloys', state: STATE_SOLID, color: [186, 134, 72],  grain: 15, density: 8.8,  mp: 950,  cond: 0.80, elec: 0.78, acidRes: 1, isMetal: true, isAlloy: true, pattern: 4, recipe: 'Copper + Tin', desc: 'Classic warm antique alloy of Copper + Tin.' });
defEl('BRASS',           { name: 'Brass',           cat: 'alloys', state: STATE_SOLID, color: [216, 184, 82],  grain: 14, density: 8.5,  mp: 930,  cond: 0.82, elec: 0.80, acidRes: 1, isMetal: true, isAlloy: true, pattern: 4, recipe: 'Copper + Zinc', desc: 'Bright golden-yellow alloy of Copper + Zinc.' });
defEl('STEEL',           { name: 'Steel',           cat: 'alloys', state: STATE_SOLID, color: [112, 116, 124], grain: 12, density: 7.85, mp: 1450, cond: 0.65, elec: 0.65, acidRes: 1, isMetal: true, isAlloy: true, pattern: 4, recipe: 'Iron + Coal', desc: 'Hardened carbon steel forged from molten Iron + Coal/Charcoal.' });
defEl('STAINLESS_STEEL', { name: 'Stainless Steel', short: 'Stainless', cat: 'alloys', state: STATE_SOLID, color: [188, 194, 200], grain: 10, density: 7.9, mp: 1510, cond: 0.62, elec: 0.62, acidRes: 2, isMetal: true, isAlloy: true, pattern: 4, recipe: 'Steel + Chromium', desc: 'Acid-resistant lustrous alloy of Steel + Chromium.' });
defEl('ROSE_GOLD',       { name: 'Rose Gold',       cat: 'alloys', state: STATE_SOLID, color: [224, 152, 128], grain: 14, density: 15.2, mp: 1020, cond: 0.92, elec: 0.92, acidRes: 2, isMetal: true, isAlloy: true, pattern: 4, recipe: 'Gold + Copper', desc: 'Warm rosy precious alloy of Gold + Copper.' });
defEl('ELECTRUM',        { name: 'Electrum',        cat: 'alloys', state: STATE_SOLID, color: [232, 214, 146], grain: 14, density: 14.8, mp: 990,  cond: 0.96, elec: 0.96, acidRes: 2, isMetal: true, isAlloy: true, pattern: 4, recipe: 'Gold + Silver', desc: 'Pale champagne gold alloy of Gold + Silver.' });
defEl('WHITE_GOLD',      { name: 'White Gold',      cat: 'alloys', state: STATE_SOLID, color: [226, 222, 208], grain: 12, density: 16.0, mp: 1140, cond: 0.88, elec: 0.88, acidRes: 2, isMetal: true, isAlloy: true, pattern: 4, recipe: 'Gold + Nickel', desc: 'Lustrous pale alloy of Gold + Nickel or Platinum.' });
defEl('SOLDER',          { name: 'Solder',          cat: 'alloys', state: STATE_SOLID, color: [152, 156, 162], grain: 10, density: 8.8,  mp: 183,  cond: 0.60, elec: 0.65, acidRes: 0, isMetal: true, isAlloy: true, pattern: 4, recipe: 'Lead + Tin', desc: 'Ultra-low melting alloy (183°C) of Lead + Tin.' });
defEl('PEWTER',          { name: 'Pewter',          cat: 'alloys', state: STATE_SOLID, color: [148, 150, 154], grain: 12, density: 7.4,  mp: 240,  cond: 0.60, elec: 0.60, acidRes: 0, isMetal: true, isAlloy: true, pattern: 4, recipe: 'Tin + Bismuth', desc: 'Matte silver-grey alloy of Tin + Bismuth/Lead.' });
defEl('NICHROME',        { name: 'Nichrome',        cat: 'alloys', state: STATE_SOLID, color: [140, 134, 130], grain: 12, density: 8.4,  mp: 1400, cond: 0.50, elec: 0.60, acidRes: 2, isMetal: true, isAlloy: true, pattern: 4, recipe: 'Nickel + Chromium', desc: 'Heating-element wire! Gets red-hot when Electricity flows through it.' });
defEl('TI_AL_ALLOY',     { name: 'Ti-Al Alloy',     cat: 'alloys', state: STATE_SOLID, color: [176, 180, 190], grain: 12, density: 3.9,  mp: 1480, cond: 0.68, elec: 0.68, acidRes: 2, isMetal: true, isAlloy: true, pattern: 4, recipe: 'Titanium + Aluminum', desc: 'Lightweight aerospace superalloy of Titanium + Aluminum.' });
defEl('GOLD_AMALGAM',    { name: 'Gold Amalgam',    short: 'Au-Hg', cat: 'alloys', state: STATE_SOLID, color: [216, 198, 138], grain: 14, density: 16.0, mp: 120, cond: 0.82, elec: 0.85, acidRes: 1, isMetal: true, isAlloy: true, recipe: 'Mercury + Gold', desc: 'Soft silvery-gold amalgam formed when Mercury touches Gold.' });
defEl('SILVER_AMALGAM',  { name: 'Silver Amalgam',  short: 'Ag-Hg', cat: 'alloys', state: STATE_SOLID, color: [198, 202, 208], grain: 12, density: 11.8, mp: 110, cond: 0.85, elec: 0.88, acidRes: 1, isMetal: true, isAlloy: true, recipe: 'Mercury + Silver', desc: 'Metallic amalgam formed when Mercury touches Silver.' });

// ==================== EARTH & MINERALS (31) ====================
defEl('SAND',            { name: 'Sand',            cat: 'earth', state: STATE_POWDER, color: [214, 186, 128], grain: 22, density: 2.6,  mp: 1100, cond: 0.14, meltTo: 'GLASS', desc: 'Classic granular sand. Melts >1100°C into Glass.' });
defEl('RED_SAND',        { name: 'Red Sand',        cat: 'earth', state: STATE_POWDER, color: [194, 108, 68],  grain: 22, density: 2.65, mp: 1100, cond: 0.14, meltTo: 'GLASS', desc: 'Iron-rich desert sand. Melts into Glass at high heat.' });
defEl('SOIL',            { name: 'Soil',            cat: 'earth', state: STATE_POWDER, color: [108, 76, 48],   grain: 22, density: 1.9,  cond: 0.12, desc: 'Fertile dirt. Absorbs Water to become Mud where Seeds sprout.' });
defEl('MUD',             { name: 'Mud',             cat: 'earth', state: STATE_POWDER, color: [78, 54, 36],    grain: 18, density: 2.1,  cond: 0.18, desc: 'Wet fertile soil. Sprouts Seeds into branching trees! Dries >110°C.' });
defEl('CLAY',            { name: 'Clay',            cat: 'earth', state: STATE_POWDER, color: [164, 118, 92],  grain: 14, density: 2.2,  cond: 0.15, desc: 'Soft mineral earth. Bakes into solid Brick above 600°C!' });
defEl('BRICK',           { name: 'Brick',           cat: 'earth', state: STATE_SOLID,  color: [166, 76, 56],   grain: 14, density: 2.4,  mp: 1550, cond: 0.035, acidRes: 1, pattern: 1, desc: 'Baked masonry solid with brick-bond texture.' });
defEl('GRAVEL',          { name: 'Gravel',          cat: 'earth', state: STATE_POWDER, color: [132, 128, 122], grain: 28, density: 2.8,  mp: 1300, cond: 0.16, meltTo: 'LAVA', desc: 'Coarse rocky rubble.' });
defEl('STONE',           { name: 'Stone',           cat: 'earth', state: STATE_SOLID,  color: [122, 118, 114], grain: 18, density: 2.7,  mp: 1300, cond: 0.06, meltTo: 'LAVA', desc: 'Sturdy rock. Melts into Lava >1300°C.' });
defEl('GRANITE',         { name: 'Granite',         cat: 'earth', state: STATE_SOLID,  color: [142, 132, 126], grain: 28, density: 2.75, mp: 1260, cond: 0.18, acidRes: 1, meltTo: 'LAVA', desc: 'Speckled igneous stone.' });
defEl('BASALT',          { name: 'Basalt',          cat: 'earth', state: STATE_SOLID,  color: [68, 66, 68],    grain: 16, density: 2.9,  mp: 1200, cond: 0.18, acidRes: 1, meltTo: 'LAVA', desc: 'Dark volcanic rock formed from cooling Lava.' });
defEl('OBSIDIAN',        { name: 'Obsidian',        cat: 'earth', state: STATE_SOLID,  color: [44, 38, 52],    grain: 12, density: 2.6,  mp: 1350, cond: 0.15, acidRes: 2, meltTo: 'LAVA', desc: 'Ultra-hard volcanic glass from rapid Lava quenching.' });
defEl('LIMESTONE',       { name: 'Limestone',       cat: 'earth', state: STATE_SOLID,  color: [198, 190, 168], grain: 16, density: 2.5,  mp: 1300, cond: 0.15, desc: 'Sedimentary rock. Fizzes violently in acids releasing CO2!' });
defEl('CHALK',           { name: 'Chalk',           cat: 'earth', state: STATE_POWDER, color: [228, 224, 214], grain: 12, density: 2.0,  cond: 0.10, desc: 'Soft white carbonate powder. Fizzes in acids into CO2.' });
defEl('MARBLE',          { name: 'Marble',          cat: 'earth', state: STATE_SOLID,  color: [218, 214, 206], grain: 20, density: 2.7,  mp: 1340, cond: 0.18, desc: 'Veined metamorphic stone. Slowly reacts with strong acids.' });
defEl('QUARTZ',          { name: 'Quartz',          cat: 'earth', state: STATE_SOLID,  color: [224, 218, 210], grain: 16, density: 2.65, mp: 1450, cond: 0.22, acidRes: 2, meltTo: 'GLASS', pattern: 3, desc: 'Hard crystal mineral. Melts into Glass; dissolved by HF Acid.' });
defEl('CRYSTAL',         { name: 'Crystal',         cat: 'earth', state: STATE_SOLID,  color: [186, 134, 178], grain: 24, density: 2.6,  mp: 1400, cond: 0.22, acidRes: 2, meltTo: 'GLASS', pattern: 3, desc: 'Faceted warm mineral crystal. Slowly grows in Salt Water!' });
defEl('COAL',            { name: 'Coal',            cat: 'earth', state: STATE_SOLID,  color: [46, 44, 42],    grain: 14, density: 1.5,  cond: 0.12, flammable: 0.55, burnTemp: 380, desc: 'Burns long & hot. Alloys with molten Iron into Steel!' });
defEl('CHARCOAL',        { name: 'Charcoal',        cat: 'earth', state: STATE_POWDER, color: [54, 50, 48],    grain: 16, density: 1.2,  cond: 0.10, flammable: 0.70, burnTemp: 320, desc: 'Hot-burning carbon powder. Also turns molten Iron into Steel!' });
defEl('SULFUR',          { name: 'Sulfur',          cat: 'earth', state: STATE_POWDER, color: [224, 206, 62],  grain: 16, density: 2.0,  mp: 115, cond: 0.12, flammable: 0.75, burnTemp: 230, desc: 'Yellow mineral. Melts at 115°C & burns into hot flames + Acid Gas.' });
defEl('SALT',            { name: 'Salt',            cat: 'earth', state: STATE_POWDER, color: [236, 232, 226], grain: 10, density: 2.1,  mp: 801, cond: 0.16, desc: 'Dissolves in Water to create conductive Salt Water.' });
defEl('CONCRETE_POWDER', { name: 'Concrete Pwdr',   short: 'Cement', cat: 'earth', state: STATE_POWDER, color: [168, 166, 158], grain: 14, density: 2.3, cond: 0.12, desc: 'Dry cement powder. Cures into solid Concrete on touching Water!' });
defEl('CONCRETE',        { name: 'Concrete',        cat: 'earth', state: STATE_SOLID,  color: [142, 140, 136], grain: 14, density: 2.5,  mp: 1500, cond: 0.16, acidRes: 1, desc: 'Cured hard structural rock.' });
defEl('GLASS',           { name: 'Glass',           cat: 'earth', state: STATE_SOLID,  color: [194, 204, 210], grain: 8,  density: 2.5,  mp: 1100, cond: 0.14, acidRes: 2, desc: 'Resists HCl, H2SO4 & Aqua Regia! Dissolved by HF Acid. Melts >1100°C.' });
defEl('ASH',             { name: 'Ash',             cat: 'earth', state: STATE_POWDER, color: [112, 108, 104], grain: 16, density: 0.9,  cond: 0.08, desc: 'Fine powdery residue from burned organics.' });
defEl('SLAG',            { name: 'Slag',            cat: 'earth', state: STATE_POWDER, color: [88, 80, 74],    grain: 20, density: 3.1,  mp: 1250, cond: 0.15, meltTo: 'LAVA', desc: 'Smelting byproduct crust.' });
defEl('LAVA',            { name: 'Lava',            cat: 'earth', state: STATE_LIQUID, color: [238, 102, 28],  grain: 20, density: 3.1,  fp: 750, cond: 0.35, viscosity: 0.45, defaultTemp: 1250, freezeTo: 'BASALT', desc: 'Molten rock (~1250°C). Cools into Basalt/Obsidian; boils Water.' });
defEl('MAGMA',           { name: 'Magma',           cat: 'earth', state: STATE_LIQUID, color: [252, 154, 42],  grain: 20, density: 3.2,  fp: 950, cond: 0.45, viscosity: 0.30, defaultTemp: 1850, freezeTo: 'OBSIDIAN', desc: 'Superheated ~1850°C volcanic fluid. Melts Iron & Stone!' });
defEl('ICE',             { name: 'Ice',             cat: 'earth', state: STATE_SOLID,  color: [176, 194, 218], grain: 12, density: 0.92, mp: 1, cond: 0.25, defaultTemp: -15, meltTo: 'WATER', desc: 'Frozen water (-15°C). Melts into Water above 1°C.' });
defEl('SNOW',            { name: 'Snow',            cat: 'earth', state: STATE_POWDER, color: [234, 238, 244], grain: 10, density: 0.4,  mp: 2, cond: 0.12, defaultTemp: -8, meltTo: 'WATER', desc: 'Light drifting snow. Melts into Water above 2°C.' });
defEl('DRY_ICE',         { name: 'Dry Ice',         cat: 'earth', state: STATE_SOLID,  color: [212, 216, 226], grain: 10, density: 1.56, cond: 0.20, defaultTemp: -80, desc: 'Solid CO2 (-80°C). Sublimates straight into heavy CO2 gas!' });
defEl('PERMAFROST',      { name: 'Permafrost',      cat: 'earth', state: STATE_SOLID,  color: [114, 118, 128], grain: 16, density: 2.0,  mp: 2, cond: 0.20, defaultTemp: -18, meltTo: 'MUD', desc: 'Frozen ground. Thaws into Mud when warmed.' });

// ==================== LIQUIDS (18) ====================
defEl('WATER',           { name: 'Water',           cat: 'liquids', state: STATE_LIQUID, color: [68, 118, 178],  grain: 10, density: 1.0,  fp: 0,   bp: 100, cond: 0.30, elec: 0.35, freezeTo: 'ICE', boilTo: 'STEAM', desc: 'Flows smoothly, extinguishes Fire, boils >100°C, freezes <0°C.' });
defEl('SALT_WATER',      { name: 'Salt Water',      cat: 'liquids', state: STATE_LIQUID, color: [78, 130, 174],  grain: 10, density: 1.08, fp: -15, bp: 105, cond: 0.32, elec: 0.72, freezeTo: 'ICE', boilTo: 'STEAM', desc: 'Conductive brine. Freezes at -15°C; leaves Salt when boiled.' });
defEl('HEAVY_WATER',     { name: 'Heavy Water',     cat: 'liquids', state: STATE_LIQUID, color: [64, 96, 152],   grain: 10, density: 1.15, fp: 4,   bp: 102, cond: 0.40, elec: 0.30, freezeTo: 'ICE', boilTo: 'STEAM', desc: 'Dense deuterium water. Moderates & cools Uranium/Plutonium!' });
defEl('OIL',             { name: 'Oil',             cat: 'liquids', state: STATE_LIQUID, color: [72, 58, 42],    grain: 10, density: 0.82, bp: 310, cond: 0.14, flammable: 0.65, burnTemp: 240, viscosity: 0.15, desc: 'Floats on Water. Burns steadily with thick dark Smoke.' });
defEl('CRUDE_OIL',       { name: 'Crude Oil',       cat: 'liquids', state: STATE_LIQUID, color: [42, 36, 32],    grain: 10, density: 0.88, bp: 340, cond: 0.14, flammable: 0.60, burnTemp: 260, viscosity: 0.35, desc: 'Heavy dark petroleum. Burns long with heavy soot.' });
defEl('PETROL',          { name: 'Petrol',          cat: 'liquids', state: STATE_LIQUID, color: [204, 168, 76],  grain: 8,  density: 0.72, bp: 95,  cond: 0.15, flammable: 0.95, burnTemp: 130, desc: 'Ultra-volatile fuel. Floats on water & flashes into roaring Fire!' });
defEl('DIESEL',          { name: 'Diesel',          cat: 'liquids', state: STATE_LIQUID, color: [168, 134, 66],  grain: 8,  density: 0.84, bp: 260, cond: 0.15, flammable: 0.75, burnTemp: 210, viscosity: 0.12, desc: 'Dense sustained-burn fuel oil.' });
defEl('TAR',             { name: 'Tar',             cat: 'liquids', state: STATE_LIQUID, color: [34, 30, 28],    grain: 8,  density: 1.15, cond: 0.10, flammable: 0.45, burnTemp: 320, viscosity: 0.85, desc: 'Thick sticky viscous fuel.' });
defEl('ALCOHOL',         { name: 'Alcohol',         cat: 'liquids', state: STATE_LIQUID, color: [198, 188, 174], grain: 6,  density: 0.79, bp: 78,  cond: 0.18, flammable: 0.92, burnTemp: 140, desc: 'Clean-burning volatile solvent.' });
defEl('NAPALM',          { name: 'Napalm',          cat: 'liquids', state: STATE_LIQUID, color: [194, 96, 44],   grain: 12, density: 0.90, cond: 0.14, flammable: 0.90, burnTemp: 150, viscosity: 0.65, desc: 'Sticky burning gel that clings and burns intensely!' });
defEl('NITROGLYCERIN',   { name: 'Nitroglycerin',   short: 'Nitro', cat: 'liquids', state: STATE_LIQUID, color: [216, 198, 146], grain: 8, density: 1.6, cond: 0.16, isExplosive: true, flammable: 0.9, burnTemp: 90, desc: 'Hyper-sensitive liquid explosive! Detonates from heat, spark, or shock.' });
defEl('SLIME',           { name: 'Slime',           cat: 'liquids', state: STATE_LIQUID, color: [118, 168, 72],  grain: 14, density: 1.12, cond: 0.14, viscosity: 0.70, desc: 'Viscous bouncy organic goo.' });
defEl('HONEY',           { name: 'Honey',           cat: 'liquids', state: STATE_LIQUID, color: [218, 152, 42],  grain: 10, density: 1.42, cond: 0.14, viscosity: 0.80, desc: 'Thick golden syrup. Attracts Ants; caramelizes at >180°C.' });
defEl('WAX',             { name: 'Wax',             cat: 'liquids', state: STATE_SOLID,  color: [228, 214, 182], grain: 10, density: 0.93, mp: 62, cond: 0.10, flammable: 0.35, burnTemp: 280, viscosity: 0.35, desc: 'Solid at room temp; melts at 62°C and solidifies when cooled.' });
defEl('LIQUID_N2',       { name: 'Liquid N2',       cat: 'liquids', state: STATE_LIQUID, color: [164, 178, 206], grain: 10, density: 0.81, bp: -165, cond: 0.45, defaultTemp: -196, boilTo: 'STEAM', desc: 'Cryogenic -196°C liquid! Instantly freezes Water & quenches Lava.' });
defEl('LIQUID_O2',       { name: 'Liquid O2',       cat: 'liquids', state: STATE_LIQUID, color: [132, 156, 202], grain: 10, density: 1.14, bp: -155, cond: 0.40, defaultTemp: -183, boilTo: 'OXYGEN', desc: 'Cryogenic -183°C oxidizer. Supercharges Fire & Fuel into huge blasts!' });
defEl('LIQUID_H2',       { name: 'Liquid H2',       cat: 'liquids', state: STATE_LIQUID, color: [192, 184, 210], grain: 10, density: 0.35, bp: -220, cond: 0.35, defaultTemp: -253, boilTo: 'HYDROGEN', flammable: 1.0, burnTemp: -100, desc: 'Cryogenic -253°C rocket fuel. Flashes into huge Hydrogen fireball!' });
defEl('BLEACH',          { name: 'Bleach',          cat: 'liquids', state: STATE_LIQUID, color: [224, 222, 198], grain: 8,  density: 1.11, cond: 0.25, desc: 'Strong oxidizer. Destroys Virus & Mold; mixes with Ammonia -> Chlorine!' });
defEl('PEROXIDE',        { name: 'Peroxide',        cat: 'liquids', state: STATE_LIQUID, color: [196, 206, 220], grain: 8,  density: 1.45, cond: 0.25, desc: 'Hydrogen Peroxide. Decomposes into Oxygen + Steam on metals/heat!' });
defEl('SOAP_FOAM',       { name: 'Soap Foam',       cat: 'liquids', state: STATE_LIQUID, color: [232, 228, 224], grain: 14, density: 0.45, cond: 0.10, viscosity: 0.55, desc: 'Bubbly light foam that floats on water and smothers fire.' });

// ==================== ACIDS & BASES (8) ====================
defEl('HCL_ACID',        { name: 'HCl Acid',        cat: 'acids', state: STATE_LIQUID, color: [164, 194, 72],  grain: 12, density: 1.18, cond: 0.25, elec: 0.60, isAcid: true, desc: 'Dissolves Iron, Zinc, Aluminum, Limestone & Wood. Safe in Glass, Gold or Crucible.' });
defEl('SULFURIC_ACID',   { name: 'Sulfuric Acid',   short: 'H2SO4', cat: 'acids', state: STATE_LIQUID, color: [188, 178, 62], grain: 12, density: 1.84, cond: 0.28, elec: 0.65, isAcid: true, viscosity: 0.20, desc: 'Dense strong acid! Chars Wood/Sugar/Plant into Coal & eats metals.' });
defEl('NITRIC_ACID',     { name: 'Nitric Acid',     short: 'HNO3', cat: 'acids', state: STATE_LIQUID, color: [212, 162, 68], grain: 12, density: 1.51, cond: 0.25, elec: 0.60, isAcid: true, desc: 'Dissolves Copper, Silver & Iron with fuming Acid Gas.' });
defEl('AQUA_REGIA',      { name: 'Aqua Regia',      cat: 'acids', state: STATE_LIQUID, color: [228, 118, 42],  grain: 14, density: 1.40, cond: 0.28, elec: 0.65, isAcid: true, desc: 'Dissolves Gold, Platinum & Titanium (plus other metals). Store safely in Glass or Crucible.' });
defEl('HF_ACID',         { name: 'HF Acid',         cat: 'acids', state: STATE_LIQUID, color: [174, 184, 146], grain: 10, density: 1.15, cond: 0.25, elec: 0.55, isAcid: true, desc: 'Eats straight through Glass, Quartz, Sand & Crystal! Store safely in Crucible, Wall or Lead.' });
defEl('PHOSPHORIC',      { name: 'Phosphoric',      cat: 'acids', state: STATE_LIQUID, color: [192, 186, 152], grain: 10, density: 1.68, cond: 0.22, elec: 0.50, isAcid: true, viscosity: 0.25, desc: 'Rust converter! Turns Rust back into clean Iron & etches Limestone.' });
defEl('LYE',             { name: 'Lye (NaOH)',      short: 'Lye', cat: 'acids', state: STATE_LIQUID, color: [196, 174, 206], grain: 10, density: 1.52, cond: 0.28, elec: 0.70, isBase: true, desc: 'Strong alkali base. Neutralizes ANY acid into Salt + Water + Steam!' });
defEl('BAKING_SODA',     { name: 'Baking Soda',     short: 'B.Soda', cat: 'acids', state: STATE_POWDER, color: [238, 234, 224], grain: 10, density: 2.2, cond: 0.12, isBase: true, desc: 'Powder base. Fizzes violently with any acid into CO2 + Salt + Water!' });

// ==================== GASES (14) ====================
defEl('FIRE',            { name: 'Fire',            cat: 'gases', state: STATE_GAS, color: [248, 142, 34],  grain: 26, density: -0.6, cond: 0.35, defaultTemp: 820, desc: 'Rising warm flames. Heats & ignites flammables.' });
defEl('PLASMA',          { name: 'Plasma',          cat: 'gases', state: STATE_GAS, color: [246, 214, 152], grain: 30, density: -0.9, cond: 0.65, elec: 0.95, defaultTemp: 3800, desc: '3800°C superheated ionized gas! Melts even Tungsten.' });
defEl('STEAM',           { name: 'Steam',           cat: 'gases', state: STATE_GAS, color: [204, 208, 214], grain: 14, density: -0.5, cond: 0.20, defaultTemp: 120, desc: 'Hot rising vapor. Condenses back into Water when cooled.' });
defEl('SMOKE',           { name: 'Smoke',           cat: 'gases', state: STATE_GAS, color: [76, 72, 68],    grain: 14, density: -0.35, cond: 0.10, defaultTemp: 85, desc: 'Rising dark soot from combustion.' });
defEl('METHANE',         { name: 'Methane',         cat: 'gases', state: STATE_GAS, color: [164, 158, 126], grain: 12, density: -0.45, cond: 0.12, flammable: 0.95, burnTemp: 250, desc: 'Flammable rising gas. Explodes when sparked or heated.' });
defEl('HYDROGEN',        { name: 'Hydrogen',        cat: 'gases', state: STATE_GAS, color: [206, 178, 188], grain: 12, density: -0.95, cond: 0.18, flammable: 1.0, burnTemp: 200, desc: 'Super-light explosive gas! Flashes violently on spark.' });
defEl('OXYGEN',          { name: 'Oxygen',          cat: 'gases', state: STATE_GAS, color: [152, 168, 198], grain: 10, density: -0.15, cond: 0.15, desc: 'Oxidizer gas. Supercharges Fire & explosions.' });
defEl('CO2',             { name: 'CO2',             cat: 'gases', state: STATE_GAS, color: [118, 118, 124], grain: 10, density: 0.25,  cond: 0.10, desc: 'Heavy sinking gas that smothers Fire!' });
defEl('CHLORINE',        { name: 'Chlorine',        cat: 'gases', state: STATE_GAS, color: [176, 192, 98],  grain: 14, density: 0.28,  cond: 0.12, desc: 'Heavy toxic gas. Kills Plants/Virus/Bugs & corrodes metals.' });
defEl('ACID_GAS',        { name: 'Acid Gas',        cat: 'gases', state: STATE_GAS, color: [186, 198, 108], grain: 14, density: -0.30, cond: 0.15, isAcid: true, desc: 'Rising corrosive fumes that etch stone & metal from above.' });
defEl('AMMONIA',         { name: 'Ammonia',         cat: 'gases', state: STATE_GAS, color: [182, 196, 178], grain: 10, density: -0.55, cond: 0.12, isBase: true, desc: 'Pungent rising gas. Reacts with Bleach into Chlorine!' });
defEl('PROPANE',         { name: 'Propane',         cat: 'gases', state: STATE_GAS, color: [178, 148, 126], grain: 12, density: 0.20,  cond: 0.12, flammable: 0.95, burnTemp: 220, desc: 'Heavy flammable gas that pools low and ignites dramatically.' });
defEl('HELIUM',          { name: 'Helium',          cat: 'gases', state: STATE_GAS, color: [216, 206, 198], grain: 8,  density: -1.0,  cond: 0.16, desc: 'Ultra-light inert gas that rises super fast.' });
defEl('CLOUD',           { name: 'Cloud',           cat: 'gases', state: STATE_GAS, color: [218, 216, 212], grain: 16, density: -0.70, cond: 0.10, desc: 'Drifts overhead and rains Water (or Snow when cold).' });

// ==================== EXPLOSIVES & PYRO (11) ====================
defEl('GUNPOWDER',       { name: 'Gunpowder',       cat: 'boom', state: STATE_POWDER, color: [66, 64, 62],    grain: 16, density: 1.7, cond: 0.12, isExplosive: true, flammable: 0.95, burnTemp: 190, desc: 'Explosive powder! Instant chain detonation from fire or spark.' });
defEl('BLACK_POWDER',    { name: 'Black Powder',    short: 'BlkPwdr', cat: 'boom', state: STATE_POWDER, color: [52, 50, 48], grain: 18, density: 1.8, cond: 0.12, isExplosive: true, flammable: 0.90, burnTemp: 210, desc: 'Coarse smoky explosive powder.' });
defEl('TNT',             { name: 'TNT',             cat: 'boom', state: STATE_SOLID,  color: [188, 62, 48],   grain: 14, density: 1.65, cond: 0.10, isExplosive: true, flammable: 0.85, burnTemp: 240, pattern: 1, desc: 'Heavy explosive block! Big blast radius & flying sparks.' });
defEl('C4',              { name: 'C4',              cat: 'boom', state: STATE_SOLID,  color: [198, 190, 156], grain: 10, density: 1.6,  cond: 0.10, isExplosive: true, flammable: 0, desc: 'Stable plastic explosive! Detonates ONLY from Electricity or huge blast.' });
defEl('THERMITE',        { name: 'Thermite',        cat: 'boom', state: STATE_POWDER, color: [134, 68, 56],   grain: 20, density: 4.2,  cond: 0.25, flammable: 0.60, burnTemp: 420, desc: 'Burns at 2400°C! Melts straight through Steel, Iron, Stone & Glass.' });
defEl('FUSE',            { name: 'Fuse',            cat: 'boom', state: STATE_SOLID,  color: [164, 136, 94],  grain: 12, density: 1.4,  cond: 0.12, flammable: 0.80, burnTemp: 180, desc: 'Burns cleanly at steady speed along a line to trigger explosives.' });
defEl('SPARKLER',        { name: 'Sparkler',        cat: 'boom', state: STATE_SOLID,  color: [154, 146, 136], grain: 16, density: 2.2,  cond: 0.25, flammable: 0.70, burnTemp: 260, desc: 'Slow-burning pyrotechnic stick that showers warm golden sparks.' });
defEl('FIREWORK',        { name: 'Firework',        cat: 'boom', state: STATE_POWDER, color: [196, 86, 68],   grain: 16, density: 1.5,  cond: 0.12, flammable: 0.85, burnTemp: 180, desc: 'Launches skyward when lit and bursts into warm pixel sparks!' });
defEl('FLASH_POWDER',    { name: 'Flash Powder',    short: 'Flash', cat: 'boom', state: STATE_POWDER, color: [208, 202, 188], grain: 14, density: 1.9, cond: 0.18, isExplosive: true, flammable: 1.0, burnTemp: 160, desc: 'Ultra-fast pyrotechnic detonation powder.' });
defEl('NAPALM_BOMB',     { name: 'Napalm Bomb',     short: 'N-Bomb', cat: 'boom', state: STATE_SOLID, color: [172, 74, 38], grain: 14, density: 1.8, cond: 0.14, isExplosive: true, flammable: 0.85, burnTemp: 220, desc: 'Explodes into spraying burning Napalm droplets!' });
defEl('ANTIMATTER',      { name: 'Antimatter',      short: 'Anti-M', cat: 'boom', state: STATE_POWDER, color: [196, 92, 168], grain: 26, density: 2.0, cond: 0.10, desc: 'Annihilates ANY non-Wall pixel it touches in a crisp kinetic burst!' });

// ==================== LIFE & ORGANIC (16) ====================
defEl('WOOD',            { name: 'Wood',            cat: 'life', state: STATE_SOLID,  color: [128, 86, 52],   grain: 16, density: 0.7,  cond: 0.08, flammable: 0.55, burnTemp: 270, isOrganic: true, pattern: 2, desc: 'Textured timber. Burns into Charcoal & Ash.' });
defEl('BAMBOO',          { name: 'Bamboo',          cat: 'life', state: STATE_SOLID,  color: [132, 152, 74],  grain: 14, density: 0.65, cond: 0.08, flammable: 0.65, burnTemp: 240, isOrganic: true, pattern: 2, desc: 'Fast-growing segmented plant stalk. Burns crisp.' });
defEl('PLANT',           { name: 'Plant',           cat: 'life', state: STATE_SOLID,  color: [74, 146, 58],   grain: 18, density: 0.6,  cond: 0.10, flammable: 0.75, burnTemp: 190, isOrganic: true, desc: 'Organic greenery. Grows organically when touching Water.' });
defEl('VINE',            { name: 'Vine',            cat: 'life', state: STATE_SOLID,  color: [62, 128, 52],   grain: 16, density: 0.6,  cond: 0.10, flammable: 0.75, burnTemp: 190, isOrganic: true, desc: 'Trailing vine that climbs & drapes downward near Water.' });
defEl('SEED',            { name: 'Seed',            cat: 'life', state: STATE_POWDER, color: [188, 164, 96],  grain: 14, density: 1.1,  cond: 0.10, flammable: 0.70, burnTemp: 200, isOrganic: true, desc: 'Falls onto Soil/Mud; when wet, sprouts into a branching tree!' });
defEl('GRASS',           { name: 'Grass',           cat: 'life', state: STATE_SOLID,  color: [98, 162, 64],   grain: 18, density: 0.5,  cond: 0.10, flammable: 0.80, burnTemp: 180, isOrganic: true, desc: 'Spreads across top of Soil & Mud.' });
defEl('MOSS',            { name: 'Moss',            cat: 'life', state: STATE_SOLID,  color: [86, 124, 58],   grain: 18, density: 0.6,  cond: 0.10, flammable: 0.50, burnTemp: 210, isOrganic: true, desc: 'Spreads slowly over damp Stone, Brick & Wood.' });
defEl('FLOWER',          { name: 'Flower',          cat: 'life', state: STATE_SOLID,  color: [224, 118, 96],  grain: 28, density: 0.5,  cond: 0.10, flammable: 0.80, burnTemp: 170, isOrganic: true, desc: 'Warm colorful blossoms that grow atop Plant & Grass.' });
defEl('FUNGUS',          { name: 'Fungus',          cat: 'life', state: STATE_SOLID,  color: [168, 134, 98],  grain: 18, density: 0.7,  cond: 0.10, flammable: 0.50, burnTemp: 220, isOrganic: true, desc: 'Spreads over damp Wood, Soil & organics.' });
defEl('MOLD',            { name: 'Mold',            cat: 'life', state: STATE_SOLID,  color: [112, 132, 92],  grain: 16, density: 0.6,  cond: 0.10, flammable: 0.55, burnTemp: 200, isOrganic: true, desc: 'Spreads over damp organics, Honey & Flesh. Killed by Bleach.' });
defEl('VIRUS',           { name: 'Virus',           cat: 'life', state: STATE_POWDER, color: [162, 68, 126],  grain: 20, density: 1.0,  cond: 0.10, flammable: 0.80, burnTemp: 120, isOrganic: true, desc: 'Infects organics, Soil & Slime! Killed by Fire, Liquid N2 & Bleach.' });
defEl('TERMITE',         { name: 'Termites',         cat: 'life', state: STATE_POWDER, color: [184, 126, 72],  grain: 16, density: 1.1,  cond: 0.10, flammable: 0.80, burnTemp: 110, isOrganic: true, desc: 'Tiny pixel bugs that crawl & tunnel through Wood, Bamboo & Soil!' });
defEl('ANT',             { name: 'Ant',             cat: 'life', state: STATE_POWDER, color: [88, 52, 38],    grain: 14, density: 1.1,  cond: 0.10, flammable: 0.80, burnTemp: 110, isOrganic: true, desc: 'Tiny wandering bugs attracted to Sugar & Honey.' });
defEl('FLESH',           { name: 'Flesh',           cat: 'life', state: STATE_SOLID,  color: [186, 102, 96],  grain: 16, density: 1.1,  cond: 0.14, flammable: 0.35, burnTemp: 320, isOrganic: true, desc: 'Organic tissue. Cooks/chars at high heat; dissolves in acid.' });
defEl('BONE',            { name: 'Bone',            cat: 'life', state: STATE_SOLID,  color: [222, 214, 198], grain: 12, density: 1.9,  cond: 0.14, isOrganic: true, desc: 'Sturdy calcium bone. Dissolves slowly in strong acids.' });
defEl('SUGAR',           { name: 'Sugar',           cat: 'life', state: STATE_POWDER, color: [242, 236, 224], grain: 10, density: 1.6,  cond: 0.10, flammable: 0.45, burnTemp: 240, isOrganic: true, desc: 'Dissolves in Water; caramelizes & chars into Charcoal >180°C.' });

// ==================== MACHINES & BLOCKS (13) ====================
defEl('HEATER',          { name: 'Heater',          cat: 'machines', state: STATE_MACHINE, color: [204, 82, 36],  grain: 10, density: 99, cond: 0.90, elec: 1.0, acidRes: 3, desc: 'Starts OFF — wire to Battery/Switch to power ON! Heats neighbors up to 2000°C to melt metals.' });
defEl('ARC_FURNACE',     { name: 'Arc Furnace',     short: 'ArcFurn', cat: 'machines', state: STATE_MACHINE, color: [238, 148, 54], grain: 14, density: 99, cond: 0.95, elec: 1.0, acidRes: 3, desc: 'Starts OFF — wire to Battery/Switch to power ON! Ultra-heater (3800°C) that melts Tungsten & makes Plasma.' });
defEl('COOLER',          { name: 'Cooler',          cat: 'machines', state: STATE_MACHINE, color: [92, 114, 168], grain: 10, density: 99, cond: 0.90, elec: 1.0, acidRes: 3, desc: 'Starts OFF — wire to Battery/Switch to power ON! Chills to -196°C to solidify molten alloys & freeze liquids.' });
defEl('CRYO_WALL',       { name: 'Cryo Wall',       cat: 'machines', state: STATE_MACHINE, color: [76, 92, 144],  grain: 10, density: 99, cond: 0.95, elec: 1.0, acidRes: 3, desc: 'Starts OFF — wire to Battery/Switch to power ON! Extreme -255°C cryo block that condenses gases.' });
defEl('CRUCIBLE',        { name: 'Crucible',        cat: 'earth',    state: STATE_SOLID,   color: [112, 92, 78],  grain: 14, density: 99, mp: 4200, cond: 0.012, acidRes: 3, pattern: 1, desc: 'Ultra-high-heat refractory bowl material (4200°C). Draw pots to melt & mix any metal!' });
defEl('INSULATOR',       { name: 'Insulator',       cat: 'machines', state: STATE_SOLID,   color: [118, 94, 72],  grain: 12, density: 99, cond: 0.002, acidRes: 3, pattern: 1, desc: 'Zero heat transfer! Perfect for smelter crucible walls.' });
defEl('BATTERY',         { name: 'Battery',         cat: 'machines', state: STATE_MACHINE, color: [198, 152, 46], grain: 10, density: 99, cond: 0.30, elec: 1.0, acidRes: 3, desc: 'Power source! Connect Battery → Wire → Switch → Wire → Lamp, Gate, Igniter or Electromagnet.' });
defEl('WIRE',            { name: 'Red Wire',        short: 'RedWire',  cat: 'machines', state: STATE_SOLID,   color: [201, 56, 46],  grain: 6,  density: 8.5, cond: 0.60, elec: 1.0, acidRes: 2, desc: 'Red insulated wire! Connects Battery, Switch & Machines with a steady warm glow. Insulated from Blue Wire for side-by-side circuits.' });
defEl('BLUE_WIRE',       { name: 'Blue Wire',       short: 'BlueWire', cat: 'machines', state: STATE_SOLID,   color: [43, 92, 230],  grain: 6,  density: 8.5, cond: 0.60, elec: 1.0, acidRes: 2, desc: 'Royal-blue insulated wire! Connects Battery, Switch & Machines with a steady cobalt glow. Insulated from Red Wire for side-by-side circuits.' });
defEl('BURNER',          { name: 'Burner',          cat: 'machines', state: STATE_MACHINE, color: [168, 56, 36],  grain: 10, density: 99, cond: 0.40, elec: 1.0, acidRes: 3, desc: 'Starts OFF — wire to Battery/Switch to power ON! Emits rising Fire from its top edge when powered.' });
defEl('FAN',             { name: 'Fan',             cat: 'machines', state: STATE_MACHINE, color: [116, 122, 132], grain: 12, density: 99, cond: 0.25, elec: 1.0, acidRes: 3, desc: 'Starts OFF — wire to Battery/Switch to power ON! Blows gases, powders & light liquids to the right.' });
defEl('CLONE',           { name: 'Clone',           cat: 'machines', state: STATE_MACHINE, color: [182, 136, 58], grain: 10, density: 99, cond: 0.10, acidRes: 3, desc: 'Copies the first element touching it (even custom alloys!) & emits it.' });
defEl('VOID',            { name: 'Void',            cat: 'machines', state: STATE_MACHINE, color: [26, 22, 28],   grain: 6,  density: 99, cond: 0.05, acidRes: 3, desc: 'Black-hole drain that deletes any element touching it.' });
defEl('WALL',            { name: 'Wall',            cat: 'machines', state: STATE_SOLID,   color: [86, 82, 78],   grain: 10, density: 99, cond: 0.015, acidRes: 3, desc: 'Indestructible barrier. Resists acid, thermite, plasma & antimatter.' });
defEl('SPONGE',          { name: 'Sponge',          cat: 'machines', state: STATE_SOLID,   color: [196, 168, 72], grain: 22, density: 1.2, cond: 0.10, flammable: 0.4, burnTemp: 260, desc: 'Soaks up adjacent liquids; steams them out when heated!' });


// ==================== V2 NEW ELEMENTS & MACHINES (16) ====================
defEl('IRON_FILINGS',     { name: 'Iron Filings',     short: 'FePowder', cat: 'metals',   state: STATE_POWDER,  color: [118, 122, 130], grain: 22, density: 7.5,  mp: 1538, cond: 0.65, elec: 0.60, acidRes: 0, isMetal: true, desc: 'Magnetic iron powder. Pulled strongly by Magnet & melts at 1538°C.' });
defEl('TUNGSTEN_CARBIDE', { name: 'Tungsten Carbide', short: 'W-Carbide', cat: 'alloys',  state: STATE_SOLID,   color: [96, 98, 108],   grain: 14, density: 15.6, mp: 2870, cond: 0.62, elec: 0.55, acidRes: 3, isMetal: true, isAlloy: true, pattern: 4, recipe: 'Tungsten + Coal', desc: 'Ultra-hard refractory alloy (2870°C MP). Acid-immune!' });
defEl('DAMASCUS_STEEL',   { name: 'Damascus Steel',   short: 'Damascus', cat: 'alloys',   state: STATE_SOLID,   color: [134, 136, 148], grain: 18, density: 7.9,  mp: 1480, cond: 0.55, elec: 0.55, acidRes: 1, isMetal: true, isAlloy: true, pattern: 2, recipe: 'Steel + Nickel', desc: 'Pattern-welded forged steel with wavy metallic grain.' });
defEl('RUBBER',           { name: 'Rubber',           cat: 'earth',    state: STATE_SOLID,   color: [56, 52, 50],    grain: 10, density: 1.2,  mp: 180,  cond: 0.05, elec: 0, acidRes: 1, flammable: 0.70, burnTemp: 320, desc: 'Insulating elastomer. Melts at 180°C and burns with thick dark smoke.' });
defEl('ASPHALT',          { name: 'Asphalt',          cat: 'earth',    state: STATE_SOLID,   color: [64, 62, 60],    grain: 18, density: 2.3,  mp: 120,  cond: 0.08, acidRes: 1, flammable: 0.35, burnTemp: 400, meltTo: 'TAR', desc: 'Road pavement. Softens and melts into hot Tar above 120°C.' });
defEl('GLASS_POWDER',     { name: 'Glass Powder',     short: 'GlassPwd', cat: 'earth',    state: STATE_POWDER,  color: [204, 210, 206], grain: 18, density: 2.5,  mp: 1100, cond: 0.10, acidRes: 2, meltTo: 'GLASS', desc: 'Crushed glass powder. Fuses into clear molten Glass at 1100°C.' });
defEl('MOLTEN_SALT',      { name: 'Molten Salt',      short: 'MoltSalt', cat: 'liquids',  state: STATE_LIQUID,  color: [232, 168, 96],  grain: 14, density: 2.0,  fp: 220,  bp: 1450, cond: 0.45, defaultTemp: 650, freezeTo: 'SALT', viscosity: 0.08, desc: 'High-temp thermal storage liquid (650°C). Freezes into Salt below 220°C.' });
defEl('MAG_RIBBON',       { name: 'Magnesium Ribbon', short: 'MgRibbon', cat: 'boom',     state: STATE_SOLID,   color: [214, 216, 222], grain: 12, density: 1.7,  mp: 650,  cond: 0.75, elec: 0.70, flammable: 0.95, burnTemp: 470, isMetal: true, pattern: 4, desc: 'Burns super-hot (>2400°C) with brilliant golden sparks!' });
defEl('BUTTER',           { name: 'Butter',           cat: 'life',     state: STATE_SOLID,   color: [244, 224, 134], grain: 8,  density: 0.9,  mp: 35,   cond: 0.12, flammable: 0.45, burnTemp: 240, isOrganic: true, desc: 'Melts cleanly at 35°C into golden liquid butter.' });
defEl('CHOCOLATE',        { name: 'Chocolate',        short: 'Choc',     cat: 'life',     state: STATE_SOLID,   color: [98, 56, 36],    grain: 10, density: 1.3,  mp: 34,   cond: 0.12, flammable: 0.30, burnTemp: 260, isOrganic: true, desc: 'Melts smoothly at 34°C; chars to charcoal if overheated.' });
defEl('CHEESE',           { name: 'Cheese',           cat: 'life',     state: STATE_SOLID,   color: [238, 190, 66],  grain: 12, density: 1.1,  mp: 65,   cond: 0.10, flammable: 0.25, burnTemp: 280, isOrganic: true, viscosity: 0.5, desc: 'Melts into gooey cheese at 65°C.' });
defEl('ICE_CREAM',        { name: 'Ice Cream',        short: 'IceCream', cat: 'life',     state: STATE_SOLID,   color: [242, 228, 212], grain: 12, density: 0.8,  mp: 0,    cond: 0.14, defaultTemp: -12, isOrganic: true, desc: 'Starts frozen (-12°C); melts into cream above 0°C.' });
defEl('MAGNET',           { name: 'Magnet',           cat: 'machines', state: STATE_MACHINE, color: [176, 56, 58],   grain: 10, density: 99,   cond: 0.30, elec: 1.0, acidRes: 3, desc: 'Starts OFF — wire to Battery/Switch to power ON! Pulls Iron, Steel, Nickel, Cobalt & Iron Filings inward.' });
defEl('LASER',            { name: 'Laser',            cat: 'machines', state: STATE_MACHINE, color: [198, 62, 50],   grain: 10, density: 99,   cond: 0.30, elec: 1.0, acidRes: 3, desc: 'Starts OFF — wire to Battery/Switch to power ON! Fires a focused warm-red thermal beam to the right.' });
defEl('GRAVITY_WELL',     { name: 'Gravity Well',     short: 'GravWell', cat: 'machines', state: STATE_MACHINE, color: [104, 78, 138],  grain: 14, density: 99,   cond: 0.10, elec: 1.0, acidRes: 3, desc: 'Starts OFF — wire to Battery/Switch to power ON! Gentle vortex that pulls nearby movable particles inward.' });


// ==================== V2 INTERACTIVE ELECTRONICS (6) ====================
defEl('SWITCH',        { name: 'Switch',        cat: 'machines', state: STATE_MACHINE, color: [88, 84, 80],    grain: 10, density: 99, cond: 0.25, elec: 1.0, acidRes: 3, desc: 'Inline power switch! Wire Battery → Wire → Switch → Wire, then TAP the Switch to toggle ON (amber) / OFF.' });
defEl('GATE',          { name: 'Powered Gate',  short: 'Gate',     cat: 'machines', state: STATE_MACHINE, color: [116, 108, 98],  grain: 12, density: 99, mp: 4200, cond: 0.15, elec: 1.0, acidRes: 3, desc: 'Solid barrier when OFF; opens when powered by Wire so molten metal, liquids & powders pour right through!' });
defEl('ELECTROMAGNET', { name: 'Electromagnet', short: 'E-Magnet', cat: 'machines', state: STATE_MACHINE, color: [148, 74, 62],   grain: 10, density: 99, cond: 0.35, elec: 1.0, acidRes: 3, desc: 'Switchable magnet! Wire to Battery + Switch — pulls Iron, Steel, Nickel & Iron Filings only while powered ON.' });
defEl('IGNITER',       { name: 'Spark Igniter', short: 'Igniter',  cat: 'machines', state: STATE_MACHINE, color: [186, 98, 42],   grain: 10, density: 99, cond: 0.40, elec: 1.0, acidRes: 3, desc: 'Remote igniter! Wire to Battery + Switch — emits sparks & heat when powered ON to ignite Fuse, TNT, C4 or Gas.' });
defEl('LAMP',          { name: 'Lamp',          cat: 'machines', state: STATE_MACHINE, color: [118, 96, 54],   grain: 8,  density: 99, cond: 0.25, elec: 1.0, acidRes: 2, desc: 'Circuit indicator light! Wire to Battery + Switch — glows bright warm golden-amber whenever electricity reaches it.' });
defEl('TEMP_SENSOR',   { name: 'Temp Sensor',   short: 'TempSens', cat: 'machines', state: STATE_MACHINE, color: [152, 82, 68],   grain: 10, density: 99, cond: 0.60, elec: 1.0, acidRes: 3, desc: 'Auto-trigger! Emits electricity into adjacent Wire whenever temperature exceeds 300°C (great for auto-pouring Gates!).' });

// ==================== V2 AQUARIUM ECOSYSTEM (6) ====================
defEl('ALGAE',         { name: 'Algae',         cat: 'life',     state: STATE_POWDER,  color: [66, 148, 62],   grain: 18, density: 1.05, mp: 180, cond: 0.10, flammable: 0.2, burnTemp: 250, isOrganic: true, desc: 'Aquarium algae. Grows gently in Water/Salt Water, releases Oxygen bubbles & feeds Fish and Shrimp.' });
defEl('KELP',          { name: 'Kelp',          cat: 'life',     state: STATE_SOLID,   color: [48, 118, 56],   grain: 16, density: 1.1,  mp: 180, cond: 0.10, flammable: 0.25, burnTemp: 250, isOrganic: true, desc: 'Underwater seaweed. Plant on underwater Sand, Gravel or Soil — grows tall swaying fronds in Water.' });
defEl('PLANKTON',      { name: 'Plankton',      cat: 'life',     state: STATE_POWDER,  color: [144, 186, 86],  grain: 20, density: 1.01, mp: 150, cond: 0.10, isOrganic: true, desc: 'Drifting micro-food. Multiplies slowly in clean Water/Salt Water; Fish swim toward it and eat it!' });
defEl('FISH',          { name: 'Fish',          cat: 'life',     state: STATE_POWDER,  color: [238, 134, 48],  grain: 18, density: 1.02, mp: 160, cond: 0.12, isOrganic: true, desc: 'Swims in Water/Salt Water, hunts & eats Algae/Plankton, and breeds when fed! Dies in boiling (>55°C), frozen, dry or polluted water.' });
defEl('SHRIMP',        { name: 'Shrimp',        cat: 'life',     state: STATE_POWDER,  color: [226, 108, 78],  grain: 16, density: 1.25, mp: 160, cond: 0.12, isOrganic: true, desc: 'Aquarium bottom-dweller. Crawls along underwater Sand, Gravel & Glass eating Algae and organic debris.' });
defEl('SHARK',         { name: 'Shark',         cat: 'life',     state: STATE_POWDER,  color: [108, 118, 132], grain: 10, density: 1.04, mp: 180, cond: 0.12, isOrganic: true, desc: 'Apex aquatic predator! Swims through Water & Salt Water, hunts and eats Fish & Shrimp. Dies if water boils, freezes, turns acidic, or dries out.' });
defEl('CORAL',         { name: 'Coral',         cat: 'life',     state: STATE_SOLID,   color: [224, 106, 98],  grain: 18, density: 2.1,  mp: 900, cond: 0.12, isOrganic: true, desc: 'Reef builder. Slowly grows branching coral formations upward in Salt Water on Stone or Sand.' });

// ==================== V2.2 EXPERIMENT ELEMENTS (6) ====================
defEl('FERROFLUID',    { name: 'Ferrofluid',    short: 'Ferro',    cat: 'liquids',  state: STATE_LIQUID,  color: [44, 46, 54],    grain: 12, density: 1.38, mp: -10, bp: 280, cond: 0.35, viscosity: 0.25, boilTo: 'SMOKE', desc: 'Glossy dark magnetic liquid! Flows smoothly, and pulls & spikes dramatically toward any powered Magnet or Electromagnet.' });
defEl('FOAM',          { name: 'Expanding Foam', short: 'Foam',    cat: 'liquids',  state: STATE_POWDER,  color: [236, 228, 210], grain: 14, density: 0.35, mp: 240, cond: 0.03, flammable: 0.35, burnTemp: 280, desc: 'Chemical foam! Expands rapidly when touching Water or Salt Water into a lightweight insulating floating barrier.' });
defEl('GLUE',          { name: 'Super Glue',    short: 'Glue',     cat: 'liquids',  state: STATE_LIQUID,  color: [218, 178, 92],  grain: 8,  density: 1.18, mp: 180, cond: 0.10, viscosity: 0.65, flammable: 0.3, burnTemp: 260, desc: 'Viscous amber adhesive! Flows slowly then cures solid on contact with surfaces, bonding structures together (melts >180°C).' });
defEl('POPCORN',       { name: 'Popcorn',       short: 'Popcorn',  cat: 'life',     state: STATE_POWDER,  color: [224, 174, 52],  grain: 16, density: 1.35, mp: 400, cond: 0.10, flammable: 0.45, burnTemp: 340, isOrganic: true, desc: 'Golden corn kernels! Heat above 165°C and watch them violently POP upward into fluffy white popcorn puffs!' });
defEl('FIREFLY',       { name: 'Firefly',       short: 'Firefly',  cat: 'life',     state: STATE_POWDER,  color: [246, 212, 82],  grain: 10, density: 0.2,  mp: 120, cond: 0.10, isOrganic: true, desc: 'Living glowing insects! Flutter freely through Air pulsing warm golden light; attracted to Plants and Flowers.' });
defEl('PUMP',          { name: 'Liquid Pump',   short: 'Pump',     cat: 'machines', state: STATE_MACHINE, color: [132, 112, 92],  grain: 10, density: 99,   cond: 0.30, elec: 1.0, acidRes: 3, desc: 'Starts OFF — wire to Battery/Switch to power ON! Sucks liquids & molten metals from below/sides and pumps them upward.' });
defEl('PIPE',          { name: 'Pipe',          short: 'Pipe',     cat: 'machines', state: STATE_MACHINE, color: [133, 116, 99],  grain: 8,  density: 99,   cond: 0.25, acidRes: 3, pattern: 1, desc: 'Hollow bronze-steel conduit! Pulls liquids, gases & powders in at one end and transports them out the open end.' });
defEl('LIQUID_FILTER', { name: 'Liquid Filter', short: 'LiqFilt',  cat: 'machines', state: STATE_MACHINE, color: [158, 114, 70],  grain: 10, density: 99,   cond: 0.20, acidRes: 3, pattern: 1, desc: 'Copper-bronze mesh! Lets Liquids & molten fluids pass straight through while blocking Powders, Solids & Gases.' });
defEl('GAS_FILTER',    { name: 'Gas Filter',    short: 'GasFilt',  cat: 'machines', state: STATE_MACHINE, color: [125, 118, 104], grain: 10, density: 99,   cond: 0.20, acidRes: 3, pattern: 1, desc: 'Dark-brass vent grate! Lets Gases & Steam pass cleanly through while blocking Liquids, Powders & Solids.' });
defEl('POWDER_SIEVE',  { name: 'Powder Sieve',  short: 'Sieve',    cat: 'machines', state: STATE_MACHINE, color: [143, 140, 132], grain: 10, density: 99,   cond: 0.20, acidRes: 3, pattern: 1, desc: 'Steel-mesh grate! Lets Powders sift straight through downward while holding back Liquids & Gases.' });

// ==================== TOOLS (Negative IDs so they never enter grid) ====================
const TOOLS = [
  { id: -1, key: 'HEAT',   name: 'Heat',   color: [232, 110, 42],  desc: 'Smoothly raises temperature (+40°C/frame up to 4000°C, uniform across brush sizes).' },
  { id: -2, key: 'FREEZE', name: 'Freeze', color: [108, 126, 178], desc: 'Smoothly cools pixels (-40°C/frame down to -200°C, uniform across brush sizes).' },
  { id: -3, key: 'SPARK',  name: 'Spark',  color: [242, 206, 82],  desc: 'Injects Electricity into wires/metals & triggers C4/TNT/flammables.' },
  { id: -4, key: 'BLAST',  name: 'Blast',  color: [216, 78, 48],   desc: 'Triggers a crisp kinetic explosion shockwave at your finger.' },
  { id: -5, key: 'STIR',   name: 'Stir',   color: [176, 146, 108], desc: 'Swirls molten metals, liquids & powders together to speed up mixing!' },
  { id: -6, key: 'ERASER',    name: 'Eraser',    color: [96, 88, 82],    desc: 'Erases pixels cleanly back to empty air.' },
  { id: -7, key: 'LIGHTNING', name: 'Lightning', color: [248, 222, 114], desc: 'Jagged high-voltage bolt that superheats, arcs through metals & ignites explosives!' },
  { id: -8, key: 'RIFLE',     name: 'Rifle',     color: [196, 150, 72],  desc: 'High-velocity rifle! Drag to aim & release to fire (or quick tap to shoot). Shatters glass, splashes liquids, chips brick/wood, sparks & ricochets off thick steel, and ignites explosives.' },
  { id: -9, key: 'SHOTGUN',   name: 'Shotgun',   color: [176, 98, 58],   desc: '12-gauge blast of 9 heavy pellets! Drag to aim & release to fire (or tap). Shreds glass tanks, blasts wide craters in sand/brick, and sends liquids flying.' },
  { id: -10, key: 'RAILGUN',  name: 'Railgun',   color: [232, 96, 52],   desc: 'Hypersonic superheated slug! Punches straight through thick metal armor leaving glowing molten edges, boils water into steam, and sends shockwaves through everything.' },
];

// ==================== NAMED ALLOY RECIPES ====================
// Keyed by sorted pair (min << 16) | max -> result element ID
const NAMED_ALLOYS = new Map();
const DYNAMIC_ALLOY_CACHE = new Map();
// Pure sandbox — no mix-tracking log or discovery popups

function pairKey(a, b) {
  return a < b ? (a * 65536 + b) : (b * 65536 + a);
}

function addAlloyRecipe(k1, k2, resKey) {
  const a = EL[k1], b = EL[k2], r = EL[resKey];
  if (a && b && r) {
    NAMED_ALLOYS.set(pairKey(a, b), r);
    const resEl = ELEMENTS[r];
    if (!resEl.components) resEl.components = [];
    if (!resEl.components.includes(a)) resEl.components.push(a);
    if (!resEl.components.includes(b)) resEl.components.push(b);
  }
}

// Core 25+ named real-world alloy recipes
addAlloyRecipe('GOLD', 'IRON', 'AURIC_IRON');
addAlloyRecipe('COPPER', 'TIN', 'BRONZE');
addAlloyRecipe('COPPER', 'ZINC', 'BRASS');
addAlloyRecipe('IRON', 'COAL', 'STEEL');
addAlloyRecipe('IRON', 'CHARCOAL', 'STEEL');
addAlloyRecipe('STEEL', 'CHROMIUM', 'STAINLESS_STEEL');
addAlloyRecipe('IRON', 'CHROMIUM', 'STAINLESS_STEEL');
addAlloyRecipe('GOLD', 'COPPER', 'ROSE_GOLD');
addAlloyRecipe('GOLD', 'SILVER', 'ELECTRUM');
addAlloyRecipe('GOLD', 'NICKEL', 'WHITE_GOLD');
addAlloyRecipe('GOLD', 'PLATINUM', 'WHITE_GOLD');
addAlloyRecipe('LEAD', 'TIN', 'SOLDER');
addAlloyRecipe('TIN', 'BISMUTH', 'PEWTER');
addAlloyRecipe('NICKEL', 'CHROMIUM', 'NICHROME');
addAlloyRecipe('TITANIUM', 'ALUMINUM', 'TI_AL_ALLOY');
addAlloyRecipe('MERCURY', 'GOLD', 'GOLD_AMALGAM');
addAlloyRecipe('MERCURY', 'SILVER', 'SILVER_AMALGAM');

// Extra named specialty alloys registered dynamically on first discovery
const SPECIAL_NAMED_PAIRS = [
  ['COPPER', 'NICKEL',    'Cupronickel',    [186, 174, 158], 1190, 8.9, 2],
  ['IRON', 'NICKEL',      'Invar',          [154, 156, 160], 1430, 8.1, 2],
  ['IRON', 'COBALT',      'Permendur',      [126, 134, 156], 1480, 8.2, 1],
  ['SILVER', 'COPPER',    'Sterling Silver',[216, 194, 182], 893,  10.3, 1],
  ['ALUMINUM', 'COPPER',  'Duralumin',      [198, 176, 162], 640,  2.8, 1],
  ['GOLD', 'ALUMINUM',    'Purple Gold',    [192, 124, 162], 780,  14.2, 2],
  ['LEAD', 'BISMUTH',     'Roses Metal',    [142, 126, 140], 98,   10.5, 1],
  ['TITANIUM', 'GOLD',    'Beta-Ti Gold',   [206, 184, 122], 1390, 11.8, 2],
  ['COBALT', 'CHROMIUM',  'Stellite',       [162, 168, 182], 1420, 8.4, 2],
  ['PLATINUM', 'COBALT',  'Pt-Co Magnet',   [172, 176, 188], 1580, 15.6, 2],
  ['ALUMINUM', 'ZINC',    'Zamak',          [178, 184, 190], 390,  6.6, 1],
  ['ALUMINUM', 'MAGNESIUM','Magnalium',     [206, 208, 204], 610,  2.2, 1],
  ['COPPER', 'GOLD',      'Rose Gold',      [224, 152, 128], 1020, 15.2, 2],
  ['URANIUM', 'IRON',     'Depleted Core',  [124, 138, 116], 1260, 14.0, 1],
  ['TUNGSTEN', 'COBALT',  'Tungsten Carbide',[98, 102, 114], 2780, 15.6, 3],
  ['TUNGSTEN', 'IRON',    'Ferrotungsten',  [108, 112, 118], 2450, 14.2, 2],
];
const SPECIAL_PAIR_MAP = new Map();
for (const [k1, k2, name, color, mp, density, acidRes] of SPECIAL_NAMED_PAIRS) {
  if (EL[k1] && EL[k2]) {
    SPECIAL_PAIR_MAP.set(pairKey(EL[k1], EL[k2]), { name, color, mp, density, acidRes });
  }
}

function getOrCreateMix(idA, idB, onDiscover) {
  if (idA === idB) return 0;
  const key = pairKey(idA, idB);

  // 1. Pre-defined named alloy
  const named = NAMED_ALLOYS.get(key);
  if (named) return named;

  // 2. Cached dynamic alloy
  const cached = DYNAMIC_ALLOY_CACHE.get(key);
  if (cached) return cached;

  const A = ELEMENTS[idA];
  const B = ELEMENTS[idB];
  if (!A || !B) return 0;

  // If one side is already an alloy containing the other component, absorb into that alloy!
  if (A.components && A.components.includes(idB)) return idA;
  if (B.components && B.components.includes(idA)) return idB;
  // Don't chain-mutate two already-formed dynamic alloys into gibberish
  if (A.dynamic && B.dynamic) return idA;
  if (A.dynamic && B.isMetal) return idA;
  if (B.dynamic && A.isMetal) return idB;

  // Limit dynamic pool size & prevent runaway nested alloys
  if (nextDynamicId >= 1024) return 0;

  // Check if metallic stained glass (Glass + Metal)
  const isGlassMix = (idA === EL.GLASS && B.isMetal) || (idB === EL.GLASS && A.isMetal);
  // Check if two metals/alloys
  const isMetalMix = A.isMetal && B.isMetal;
  if (!isMetalMix && !isGlassMix) return 0;

  const spec = SPECIAL_PAIR_MAP.get(key);
  const newId = nextDynamicId++;
  let name, short, color, mp, density, acidRes, isMetal;

  if (spec) {
    name = spec.name;
    short = spec.name.length > 10 ? spec.name.slice(0, 10) : spec.name;
    color = spec.color;
    mp = spec.mp;
    density = spec.density;
    acidRes = spec.acidRes;
    isMetal = true;
  } else if (isGlassMix) {
    const M = idA === EL.GLASS ? B : A;
    name = M.name + ' Glass';
    short = (M.short.slice(0, 6) + 'Gls');
    color = [
      Math.min(255, Math.round(M.color[0] * 0.65 + 75)),
      Math.min(255, Math.round(M.color[1] * 0.65 + 78)),
      Math.min(255, Math.round(M.color[2] * 0.65 + 80)),
    ];
    mp = 1080;
    density = +(2.5 + M.density * 0.15).toFixed(1);
    acidRes = 2;
    isMetal = false;
  } else {
    // Universal dynamic alloy: blend any two metals!
    const nA = A.short.split(' ')[0].slice(0, 6);
    const nB = B.short.split(' ')[0].slice(0, 6);
    name = nA + '-' + nB + ' Alloy';
    short = nA.slice(0, 4) + '-' + nB.slice(0, 4);
    color = [
      Math.min(255, Math.round((A.color[0] + B.color[0]) * 0.52)),
      Math.min(255, Math.round((A.color[1] + B.color[1]) * 0.52)),
      Math.min(255, Math.round((A.color[2] + B.color[2]) * 0.52)),
    ];
    const mpA = isFinite(A.mp) ? A.mp : (A.fp || 0);
    const mpB = isFinite(B.mp) ? B.mp : (B.fp || 0);
    // Realistic eutectic melting point dip (~8%)
    mp = Math.max(40, Math.round(((mpA + mpB) * 0.5) * 0.92));
    density = +((A.density + B.density) * 0.5).toFixed(1);
    acidRes = Math.min(3, Math.max(A.acidRes, B.acidRes));
    isMetal = true;
  }

  const newEl = {
    id: newId,
    key: 'DYN_' + newId,
    name,
    short,
    cat: 'alloys',
    state: STATE_SOLID,
    color,
    grain: 18,
    density,
    mp,
    bp: Infinity,
    fp: -Infinity,
    cond: +((A.cond + B.cond) * 0.5).toFixed(2),
    elec: +((A.elec + B.elec) * 0.5).toFixed(2),
    acidRes,
    flammable: Math.max(A.flammable, B.flammable) * 0.4,
    burnTemp: 400,
    radioactive: Math.max(A.radioactive, B.radioactive),
    isMetal,
    isAlloy: true,
    isAcid: false,
    isBase: false,
    isOrganic: false,
    isExplosive: false,
    viscosity: 0,
    pattern: isGlassMix ? 3 : 4,
    defaultTemp: 20,
    meltTo: null,
    boilTo: null,
    freezeTo: null,
    desc: `Custom forged from ${A.name} + ${B.name} (MP ${mp}°C).`,
    dynamic: true,
    recipe: `${A.name} + ${B.name}`,
    parents: [idA, idB],
    components: [idA, idB],
  };

  ELEMENTS[newId] = newEl;
  DYNAMIC_ALLOY_CACHE.set(key, newId);

  return newId;
}

// ==================== v2.4 SURPRISE PACK ELEMENTS & TOOLS ====================
defEl('DUMMY',      { name: 'Test Dummy', short: 'Dummy', cat: 'life', state: STATE_SOLID, color: [214, 164, 64], grain: 6, density: 3, cond: 0.05, desc: 'Crash-test stickman! Walks, climbs, swims, panics near Fire/Lava/Acid/Sharks and ragdolls from Fans, blasts & bullets. Paint to spawn.' });
defEl('TURRET',     { name: 'Auto-Turret', short: 'Turret', cat: 'machines', state: STATE_MACHINE, color: [70, 70, 74], grain: 8, density: 99, cond: 0.25, elec: 1.0, acidRes: 3, desc: 'Starts OFF — wire to Battery + Wire + Switch. When ON (steady amber) it auto-fires ballistic rounds out of its open side, aiming at Dummies!' });
defEl('REMOTE_C4',  { name: 'Remote C4', short: 'R-C4', cat: 'machines', state: STATE_MACHINE, color: [96, 98, 60], grain: 10, density: 99, cond: 0.10, elec: 1.0, acidRes: 2, desc: 'Totally stable charge until POWERED by Battery/Wire/Switch (or set on fire / Railgun) — then all connected Remote C4 chain-detonates!' });
TOOLS.push(
  { id: -11, key: 'RPG',    name: 'RPG',    color: [204, 120, 56], desc: 'Rocket launcher! Drag to aim & release (or tap). Rocket with ember & smoke trail explodes on impact into a crater of flying debris.' },
  { id: -12, key: 'METEOR', name: 'Meteor', color: [222, 92, 40],  desc: 'Hurl a blazing molten asteroid! Drag to aim (or tap to drop from the sky) — smashes through buildings and splashes lava.' },
  { id: -13, key: 'NUKE',   name: 'Nuke',   color: [226, 150, 60], desc: 'Tap anywhere: massive warm fireball shockwave flings the city outward and raises a mushroom cloud.' }
);



// ==================== v2.5 POTIONS & NEW TOYS ====================
const TRAIT_HARDEN = 1, TRAIT_BRITTLE = 2, TRAIT_VOLATILE = 4, TRAIT_ANTIGRAV = 8, TRAIT_HEATPROOF = 16, TRAIT_CONDUCTIVE = 32, TRAIT_ACIDPROOF = 64, TRAIT_REGEN = 128;
const TRAIT_NAMES = ['Hardened', 'Brittle', 'Explosive', 'Anti-Grav', 'Heatproof', 'Conductive', 'Acid-Proof', 'Self-Healing'];
const TRAIT_TINTS = [[86, 72, 160, 0.36], [224, 204, 160, 0.22], [214, 70, 40, 0.24], [184, 76, 224, 0.28], [184, 122, 43, 0.22], [242, 190, 44, 0.22], [94, 166, 74, 0.22], [224, 107, 136, 0.24]];
const POTION_DEFS = [
  ['POTION_HARDEN', 'Harden Potion', 'Harden', [107, 78, 230], 1, 'Mix into molten metal, glass, brick, wood or stone: once solid it ricochets Rifle/Shotgun rounds, shrugs off ~85% of blasts and stops Railgun slugs.'],
  ['POTION_BRITTLE', 'Brittle Potion', 'Brittle', [200, 176, 136], 2, 'Makes anything (even Steel, Titanium, Tungsten, Stone) shatter like thin glass when shot.'],
  ['POTION_VOLATILE', 'Explosive Potion', 'Explosive', [232, 75, 40], 4, 'Infused material detonates with a shockwave when shot, sparked or heated above 160°C — chains through other Explosive cells.'],
  ['POTION_ANTIGRAV', 'Anti-Grav Potion', 'Anti-Grav', [184, 76, 224], 8, 'Infused powders, liquids, molten metal and flying debris float upward instead of falling.'],
  ['POTION_HEATPROOF', 'Heatproof Potion', 'Heatproof', [184, 122, 43], 16, 'Infused material never melts, boils or burns — Heatproof Wood survives Lava, Heatproof Ice stays frozen.'],
  ['POTION_CONDUCTIVE', 'Conductive Potion', 'Conductive', [242, 190, 44], 32, 'Turns Glass, Stone, Wood, Sand, Brick or Plastic into a steady-glow electrical conductor.'],
  ['POTION_ACIDPROOF', 'Acid-Proof Potion', 'Acid-Proof', [94, 166, 74], 64, 'Infused metal, stone, glass or wood becomes 100% immune to every Acid.'],
  ['POTION_REGEN', 'Regeneration Potion', 'Regen', [224, 107, 136], 128, 'Infused solids slowly knit holes shut again — shoot Self-Healing Steel or Glass and watch it heal.'],
];
for (const [k, n, s, c, bit, d] of POTION_DEFS) {
  defEl(k, { name: n, short: s, cat: 'potions', state: STATE_LIQUID, color: c, grain: 8, density: 1.15, cond: 0.2, desc: d });
  ELEMENTS[EL[k]].potionBit = bit;
}
defEl('OOBLECK',    { name: 'Oobleck', cat: 'liquids', state: STATE_LIQUID, color: [223, 213, 195], grain: 10, density: 1.7, viscosity: 0.8, cond: 0.2, desc: 'Non-Newtonian cornstarch goo: oozes slowly, but bullets bounce off it like armor! Slow things sink in.' });
defEl('QUICKSAND',  { name: 'Quicksand', cat: 'earth', state: STATE_POWDER, color: [196, 162, 103], grain: 18, density: 1.8, cond: 0.12, desc: 'Looks like sand — but swallows Test Dummies and drags heavy things down into it.' });
defEl('SAWDUST',    { name: 'Sawdust', cat: 'earth', state: STATE_POWDER, color: [196, 156, 104], grain: 14, density: 0.4, cond: 0.06, flammable: 0.8, burnTemp: 220, isOrganic: true, desc: 'Fine wood shavings left by Termites. Very flammable.' });
defEl('GREEK_FIRE', { name: 'Greek Fire', short: 'GreekFire', cat: 'boom', state: STATE_LIQUID, color: [240, 106, 26], grain: 12, density: 0.6, cond: 0.04, defaultTemp: 900, desc: 'Liquid fire that floats and keeps burning ON water. Water cannot put it out — smother with Sand/Soil or freeze it.' });
defEl('LANDMINE',   { name: 'Landmine', cat: 'boom', state: STATE_SOLID, color: [92, 91, 66], grain: 8, density: 6, cond: 0.1, acidRes: 2, desc: 'Sits quietly until a Dummy, falling rock/metal or bullet touches it — then blasts debris skyward.' });
defEl('CRYO_BOMB',  { name: 'Cryo-Bomb', short: 'Cryo-Bomb', cat: 'boom', state: STATE_SOLID, color: [155, 169, 196], grain: 8, density: 5, cond: 0.1, acidRes: 2, desc: 'Spark, heat or shoot it: a flash-freeze shockwave chills everything nearby to -80°C, freezes Water and quenches Lava into Stone.' });
defEl('SPIDER_WEB', { name: 'Spider Web', short: 'Web', cat: 'life', state: STATE_SOLID, color: [207, 203, 194], grain: 20, density: 0.1, cond: 0.02, flammable: 0.95, burnTemp: 90, isOrganic: true, desc: 'Sticky mesh: catches powders, slows bullets & Dummies, burns away in a flash.' });
defEl('SLIME_MOLD', { name: 'Slime Mold', short: 'SlimeMold', cat: 'life', state: STATE_SOLID, color: [217, 167, 38], grain: 18, density: 1.1, cond: 0.05, isOrganic: true, desc: 'Living golden web that creeps along surfaces hunting Wood, Algae, Flesh, Popcorn & Plants.' });
defEl('SPRING_PAD', { name: 'Spring Pad', short: 'Spring', cat: 'machines', state: STATE_MACHINE, color: [200, 155, 60], grain: 8, density: 99, cond: 0.2, acidRes: 2, desc: 'Bouncy brass bumper: launches Dummies, powders, molten blobs and bullets straight back up.' });
defEl('MIRROR',     { name: 'Mirror', cat: 'machines', state: STATE_MACHINE, color: [220, 224, 230], grain: 4, density: 99, cond: 0.2, acidRes: 3, desc: 'Polished reflector: bounces Laser beams 90° and ricochets Rifle/Shotgun rounds unharmed.' });
EL.TERMITES = EL.TERMITE;
ELEMENTS[EL.TERMITE].color = [181, 122, 59];

// ==================== v2.6 WIND, SHOCKWAVES & CHEMISTRY ====================
defEl('WET_CONCRETE', { name: 'Wet Concrete', short: 'WetConc', cat: 'earth', state: STATE_LIQUID, color: [150, 148, 142], grain: 10, density: 2.4, viscosity: 0.45, cond: 0.16, desc: 'Thick grey slurry you can pour into molds or cracks. Slowly cures into tough solid Concrete — faster near heat and open air.' });
defEl('LIQ_AMMONIA',  { name: 'Ammonia (Liquid)', short: 'AmmoniaL', cat: 'liquids', state: STATE_LIQUID, color: [232, 226, 204], grain: 6, density: 0.9, cond: 0.25, isBase: true, bp: 60, boilTo: 'AMMONIA', desc: 'Clear ivory liquid ammonia. Cleans away Grime, Slime & Moss. Mix with Bleach and it reacts into heavy toxic Chlorine Gas!' });
defEl('N2_MIST',      { name: 'Nitrogen Mist', short: 'N2 Mist', cat: 'gases', state: STATE_GAS, color: [214, 224, 236], grain: 10, density: 0.22, cond: 0.3, defaultTemp: -120, desc: 'Heavy, icy silver-white vapor boiled off Liquid Nitrogen. Sinks, chills everything it touches and snuffs flames.' });
defEl('FLOUR',        { name: 'Flour', cat: 'earth', state: STATE_POWDER, color: [236, 226, 200], grain: 8, density: 0.6, cond: 0.06, flammable: 0.3, burnTemp: 260, isOrganic: true, desc: 'Fine flour dust. Harmless in a pile, but a dust cloud near Fire (or stirred up by wind) explodes in a fuel-air burst!' });
defEl('COAL_DUST',    { name: 'Coal Dust', short: 'CoalDust', cat: 'earth', state: STATE_POWDER, color: [58, 54, 52], grain: 18, density: 0.8, cond: 0.1, flammable: 0.5, burnTemp: 300, desc: 'Powdered coal. Dust clouds ignite explosively near Fire and sparks.' });
defEl('VACUUM',       { name: 'Vacuum', cat: 'machines', state: STATE_MACHINE, color: [150, 96, 70], grain: 10, density: 99, cond: 0.25, elec: 1.0, acidRes: 3, desc: 'Starts OFF — wire to Battery/Switch to power ON! Creates suction that pulls in nearby air, gases, smoke, powders, splashes & light debris.' });
TOOLS.push(
  { id: -14, key: 'WIND_TOOL', name: 'Wind', color: [214, 222, 230], desc: 'Drag across the canvas to blow a gust of wind in the direction of your swipe! Pushes smoke, gases, fire, powders, splashes & debris.' },
  { id: -15, key: 'SHOCK_TOOL', name: 'Shockwave', color: [226, 214, 190], desc: 'Tap anywhere to fire a pure air-cannon shockwave (no fire). Shatters glass, blows out weak & rusted walls, launches debris, snuffs flames and knocks Dummies flying.' },
  { id: -16, key: 'TORNADO', name: 'Tornado', color: [176, 160, 140], desc: 'Tap to spawn a swirling vortex that sweeps across the map, lifting sand, water, fire, debris & Dummies before flinging them outward. Fades after a few seconds.' }
);

// ==================== v2.7 NUCLEAR, POWER, NANOBOTS, EXOTIC, WEAPONS, OPTICS & ALCHEMY ====================
// Upgrade existing elements with v2.7 descriptions & physics properties (no duplicate IDs!)
Object.assign(ELEMENTS[EL.URANIUM], {
  desc: 'Fissile nuclear fuel! Emits spontaneous Neutrons; splits when struck by Neutrons releasing intense heat + 2 new Neutrons. Overheating >1800°C melts down into Corium!'
});
Object.assign(ELEMENTS[EL.PLUTONIUM], {
  desc: 'Critical fissile fuel! Much more reactive than Uranium — chain-reacts rapidly with Neutrons and melts down into Corium past 1800°C!'
});
Object.assign(ELEMENTS[EL.ANTIMATTER], {
  color: [168, 92, 224],
  desc: 'Unstable violet-white exotic matter! Annihilates ANY non-empty pixel it touches (even Steel, Hardened or Wall) in a massive shockwave + heat burst!'
});
Object.assign(ELEMENTS[EL.MERCURY], {
  elec: 1.0,
  color: [196, 202, 210],
  desc: 'Super-heavy bright-silver conductive liquid metal! Sinks beneath Water/Oil/Acid, pools in heavy droplets, conducts electricity cleanly & forms Amalgams.'
});
Object.assign(ELEMENTS[EL.SPONGE], {
  elec: 0.5,
  desc: 'Porous ochre solid! Absorbs touching Water, Acid, Oil, Bleach, Ammonia or Potions (darkening as it fills) and squeezes them back out when heated >90°C or electrified!'
});
Object.assign(ELEMENTS[EL.WAX], {
  desc: 'Warm cream solid (MP 62°C)! Melts into molten wax that slowly drips down into stalactites & puddles, and fuels burning Wick like a real candle.'
});
Object.assign(ELEMENTS[EL.LASER], {
  desc: 'Starts OFF — wire to Battery/Switch/Turbine/Solar Panel! Fires a focused beam that bounces off Mirrors, splits in Prisms & Beam Splitters, focuses super-hot in Lenses, and powers Solar Panels!'
});

// 12 New v2.7 Elements
defEl('GRAPHITE',          { name: 'Graphite',          short: 'Graphite', cat: 'machines', state: STATE_SOLID,   color: [68, 70, 76],    grain: 8,  density: 2.2,  mp: 3500, cond: 0.65, elec: 0.70, acidRes: 3, pattern: 2, desc: 'Nuclear control rod! Safely absorbs passing Neutrons into gentle heat without chain-reacting. Erase rods to trigger a reactor meltdown!' });
defEl('CORIUM',            { name: 'Corium',            short: 'Corium',   cat: 'boom',     state: STATE_LIQUID,  color: [244, 128, 38],  grain: 14, density: 14.5, defaultTemp: 2500, cond: 0.75, radioactive: 3, desc: 'Ultra-hot molten nuclear meltdown slag (2500°C+)! Slowly eats straight down through Concrete, Steel, Brick & Stone, emits neutrons and boils Water violently into Steam.' });
defEl('TURBINE',           { name: 'Turbine',           short: 'Turbine',  cat: 'machines', state: STATE_MACHINE, color: [152, 134, 96],  grain: 10, density: 99,   cond: 0.35, elec: 1.0, acidRes: 3, pattern: 1, desc: 'Power generator! Generates live electricity into adjacent Wires & Machines whenever rising Steam, flowing Water, or fast Wind hits it — no Battery needed!' });
defEl('SOLAR_PANEL',       { name: 'Solar Panel',       short: 'Solar',    cat: 'machines', state: STATE_MACHINE, color: [56, 62, 112],   grain: 6,  density: 99,   cond: 0.30, elec: 1.0, acidRes: 3, pattern: 2, desc: 'Slate-indigo collector! Generates steady electricity into adjacent Wires & Machines whenever struck by a Laser beam, Plasma, or bright nearby Fire.' });
defEl('GREY_GOO',          { name: 'Grey Goo',          short: 'GreyGoo',  cat: 'boom',     state: STATE_POWDER,  color: [118, 112, 132], grain: 18, density: 4.2,  mp: 1500, cond: 0.25, desc: 'Self-replicating nanobot swarm! Slowly consumes touching solids (Wood, Brick, Concrete, Steel, Glass) to multiply. Freeze <-40°C, melt >1500°C, or fry with EMP!' });
defEl('REPAIR_BOT',        { name: 'Repair Bots',       short: 'RepairBt', cat: 'machines', state: STATE_POWDER,  color: [228, 174, 62],  grain: 14, density: 3.5,  mp: 1400, cond: 0.25, desc: 'Amber-gold nanobots! Crawl along Brick, Concrete, Steel, Wood & Glass structures and patch holes & cracks automatically (fried by EMP).' });
defEl('STRANGE_MATTER',    { name: 'Strange Matter',    short: 'Strange',  cat: 'boom',     state: STATE_POWDER,  color: [146, 56, 178],  grain: 20, density: 18.0, mp: 9999, cond: 0.30, desc: 'Deep magenta-indigo exotic matter! Slowly converts touching solids & liquids into more Strange Matter. Contain in air/Wall or freeze <-60°C with Liquid N2!' });
defEl('PRISM',             { name: 'Prism',             short: 'Prism',    cat: 'machines', state: STATE_SOLID,   color: [226, 214, 192], grain: 4,  density: 2.8,  mp: 1800, cond: 0.15, acidRes: 3, pattern: 3, desc: 'Faceted optical crystal! Splits any incoming Laser beam into 3 angled beams (warm red, gold & royal violet) fanning outward.' });
defEl('LENS',              { name: 'Lens',              short: 'Lens',     cat: 'machines', state: STATE_SOLID,   color: [206, 202, 218], grain: 4,  density: 2.6,  mp: 1700, cond: 0.15, acidRes: 3, pattern: 3, desc: 'Focusing optic! Amplifies any passing Laser beam into a super-hot amber-white cutting ray that melts straight through Steel, Concrete & Brick.' });
defEl('BEAM_SPLITTER',     { name: 'Beam Splitter',     short: 'Splitter', cat: 'machines', state: STATE_SOLID,   color: [184, 176, 196], grain: 6,  density: 3.0,  mp: 1800, cond: 0.18, acidRes: 3, pattern: 3, desc: 'Semi-reflective optic! Splits an incoming Laser 50/50 — one beam passes straight through while a second reflects at 90°.' });
defEl('PHILOSOPHER_STONE', { name: "Philosopher's Stone", short: 'PhilStn', cat: 'earth',   state: STATE_SOLID,   color: [196, 36, 62],   grain: 14, density: 12.0, mp: 4000, cond: 0.30, acidRes: 3, pattern: 3, desc: 'Crimson alchemical crystal! Slowly transmutes touching Lead, Iron, Steel, Stone, Brick, Copper & Tin into pure Gold with golden shimmer sparks.' });
defEl('WICK',              { name: 'Wick',              short: 'Wick',     cat: 'boom',     state: STATE_SOLID,   color: [186, 162, 122], grain: 10, density: 0.9,  cond: 0.08, flammable: 0.15, burnTemp: 170, isOrganic: true, desc: 'Braided candle cord! Burns very slowly when lit while gently melting nearby Wax — burns even longer when embedded in Wax like a real candle.' });

// 7 New v2.7 Tools
TOOLS.push(
  { id: -17, key: 'NEUTRON',       name: 'Neutrons',      color: [248, 216, 118], desc: 'Tap or drag to fire fast Neutron particles! Splits Uranium & Plutonium atoms for real chain reactions; safely absorbed by Graphite rods.' },
  { id: -18, key: 'EMP_TOOL',      name: 'EMP',           color: [126, 112, 232], desc: 'Tap anywhere to emit an indigo-silver electromagnetic pulse ring! Fries Grey Goo & Repair Bots into dust and shorts out wired machines for ~3s.' },
  { id: -19, key: 'BUNKER_BUSTER', name: 'Bunker Buster', color: [218, 124, 52],  desc: 'Armored penetrator missile! Drag to aim (or tap) — drills deep through 25-35px of Concrete, Brick & Steel before detonating underground!' },
  { id: -20, key: 'CLUSTER_BOMB',  name: 'Cluster Bomb',  color: [226, 94, 54],   desc: 'Arcing munition shell! Drag to aim (or tap) — splits midair into 11 sub-munitions that carpet-bomb a wide area with staggered blasts & shockwaves.' },
  { id: -21, key: 'FLAMETHROWER',  name: 'Flamethrower',  color: [244, 134, 42],  desc: 'Hold & drag to spray a pressurized directional stream of sticky burning fuel + wind push that coats walls, drips down ledges & pools on floors.' },
  { id: -22, key: 'PLASMA_CUTTER', name: 'Plasma Cutter', color: [250, 214, 126], desc: 'Precision super-hot amber-white cutting torch! Slices razor-thin molten cuts straight through Steel, Iron, Concrete & Hardened vaults.' },
  { id: -23, key: 'ORBITAL_LASER', name: 'Orbital Laser', color: [246, 168, 56],  desc: 'Tap anywhere to call down a fierce vertical sky beam for ~1.2s! Vaporizes a clean shaft through buildings, Steel & ground with radial shockwaves.' }
);

// ==================== v2.8 COMBINATIONS, REACTIONS OVERHAUL & 15 NEW ELEMENTS ====================
defEl('WHITE_PHOSPHORUS', { name: 'White Phosphorus', short: 'W.Phos',    cat: 'boom',     state: STATE_POWDER, color: [244, 236, 206], grain: 10, density: 1.82, mp: 44,   cond: 0.14, flammable: 0, burnTemp: 30, desc: 'Pyrophoric ivory wax! Bursts into fierce white-gold flames & thick smoke the instant it touches open air or Oxygen — only stays safe submerged underwater!' });
defEl('CAESIUM',          { name: 'Caesium',          short: 'Caesium',   cat: 'metals',   state: STATE_POWDER, color: [232, 212, 152], grain: 10, density: 1.93, mp: 28,   bp: 671, cond: 0.55, elec: 0.70, isMetal: true, desc: 'Pale golden alkali metal that melts at just 28°C! Explodes far harder than Sodium or Potassium on contact with Water, Ice, or Acids, blasting out Hydrogen & shockwaves.' });
defEl('PYRITE',           { name: 'Pyrite',           short: 'Pyrite',    cat: 'earth',    state: STATE_SOLID,  color: [214, 178, 72],  grain: 14, density: 5.0,  mp: 1180, cond: 0.35, elec: 0.25, acidRes: 1, pattern: 3, desc: "Fool's Gold! Looks like Gold, throws hot ignition sparks whenever struck by Steel, Iron or bullets (flint-and-steel trigger!), and vents Sulfur fumes above 500°C." });
defEl('LIQ_HELIUM',       { name: 'Liquid Helium',    short: 'Liq He',    cat: 'liquids',  state: STATE_LIQUID, color: [188, 178, 224], grain: 8,  density: 0.15, bp: -90,  boilTo: 'HELIUM', defaultTemp: -269, cond: 0.90, desc: 'Ultra-cold (-269°C) frictionless superfluid! Actually creeps UP solid container walls and climbs over rims to escape while flash-chilling everything it touches.' });
defEl('AEROGEL',          { name: 'Aerogel',          short: 'Aerogel',   cat: 'earth',    state: STATE_SOLID,  color: [196, 198, 208], grain: 6,  density: 0.12, mp: 1200, cond: 0.002, acidRes: 1, desc: 'Ultra-light thermal super-insulator! Blocks 99% of heat & cold (Lava on one side, Ice on the other stay unchanged), but super fragile against bullets & shockwaves.' });
defEl('KEVLAR',           { name: 'Kevlar',           short: 'Kevlar',    cat: 'alloys',   state: STATE_SOLID,  color: [198, 162, 76],  grain: 10, density: 1.44, mp: 550,  cond: 0.06, acidRes: 1, flammable: 0.22, burnTemp: 500, pattern: 1, desc: 'Tough woven ballistic armor! Stops Rifle & Shotgun bullets dead without shattering and shrugs off shockwaves — still vulnerable to Plasma, Thermite, Laser & strong Acid.' });
defEl('PYKRETE',          { name: 'Pykrete',          short: 'Pykrete',   cat: 'earth',    state: STATE_SOLID,  color: [204, 192, 166], grain: 12, density: 0.98, mp: 95,   meltTo: 'WATER', defaultTemp: -15, cond: 0.03, acidRes: 1, desc: 'Bulletproof Ice + Sawdust composite! Melts 5x slower than Ice and resists gunfire & shockwaves like Concrete. Also craftable by freezing Water + Sawdust!' });
defEl('PIEZO',            { name: 'Piezo Crystal',    short: 'Piezo',     cat: 'machines', state: STATE_SOLID,  color: [152, 108, 198], grain: 14, density: 2.65, mp: 1400, cond: 0.18, elec: 0.85, acidRes: 2, pattern: 3, desc: 'Piezoelectric crystal! Fires a live electrical pulse into touching Red/Blue Wires & machines whenever struck by a bullet, shockwave, or fast impact.' });
defEl('SUPERCONDUCTOR',   { name: 'Superconductor',   short: 'Supercond', cat: 'alloys',   state: STATE_POWDER, color: [72, 64, 124],   grain: 10, density: 6.3,  mp: 1100, cond: 0.03, elec: 1.0,  acidRes: 2, isMetal: true, desc: 'Quantum ceramic! Chill below -100°C (with Liquid N2 or Liquid Helium) to conduct power with zero loss and lock/levitate in midair above Magnets & Electromagnets!' });
defEl('THERMO_BLOCK',     { name: 'Thermochromic',    short: 'ThermoBlk', cat: 'machines', state: STATE_SOLID,  color: [216, 152, 54],  grain: 6,  density: 3.0,  mp: 1600, cond: 0.55, acidRes: 2, desc: 'Smart heat-gauge block! Shifts color live with temperature: royal indigo (<5°C), warm amber (15-45°C), fiery orange (50-250°C), and bright crimson (>250°C).' });
defEl('DETCORD',          { name: 'Detcord',          short: 'Detcord',   cat: 'boom',     state: STATE_SOLID,  color: [232, 86, 44],   grain: 8,  density: 1.6,  cond: 0.20, flammable: 0, burnTemp: 130, isExplosive: true, desc: 'Ultra-fast explosive cord! Propagates 10x faster than Fuse along the entire connected line to detonate linked C4, TNT & charges almost simultaneously!' });
defEl('BOUNCY_GEL',       { name: 'Bouncy Gel',       short: 'BouncyGel', cat: 'liquids',  state: STATE_LIQUID, color: [234, 92, 134],  grain: 10, density: 1.15, cond: 0.12, viscosity: 0.25, desc: 'Vibrant coral-magenta rubbery gel! Ricochets wildly off floors & walls on its own and launches falling powders, debris & stickmen back into the air!' });
defEl('PUMICE',           { name: 'Pumice',           short: 'Pumice',    cat: 'earth',    state: STATE_POWDER, color: [186, 174, 156], grain: 18, density: 0.65, mp: 1100, cond: 0.08, acidRes: 1, desc: 'Porous pale ash-tan volcanic rock that floats on top of Water & Salt Water! Also forms when Lava is rapidly quenched by Water. Crumbles easily under gunfire.' });
defEl('TREE_SAP',         { name: 'Tree Sap',         short: 'Tree Sap',  cat: 'life',     state: STATE_LIQUID, color: [212, 144, 34],  grain: 10, density: 1.25, cond: 0.10, viscosity: 0.78, flammable: 0.65, burnTemp: 280, isOrganic: true, desc: 'Thick sticky honey-amber sap! Traps Ants, Termites & falling debris, and slowly cures into solid golden Amber (faster when dry or warm).' });
defEl('AMBER',            { name: 'Amber',            short: 'Amber',     cat: 'life',     state: STATE_SOLID,  color: [228, 156, 28],  grain: 12, density: 1.08, mp: 200,  meltTo: 'TREE_SAP', cond: 0.09, flammable: 0.50, burnTemp: 420, isOrganic: true, pattern: 3, desc: 'Translucent golden fossil resin cured from Tree Sap! Melts back into sticky Tree Sap at ~200°C and burns cleanly if superheated.' });
