// src/config/categories.js
//
// The original PHP had 7 near-identical listing pages (CPU.php, GPU.php,
// Motherboard.php, RAM.php, ssd.php, psu.php, cases.php) and 7 near-identical
// "add to build" pages (addcpu.php, addgpu.php, ...). This config drives a
// single generic listing view and a single generic "add" route for all of
// them, instead of duplicating the same ~90 lines seven times over.
//
// Every SQL query aliases columns to lowercase in the SELECT itself
// (e.g. "NAME AS name"). MySQL column-name matching is case-insensitive,
// so these aliases work regardless of how your actual database defines the
// column casing — this also fixes a real bug in the original recommend.php,
// which queried different column names/casing than the rest of the app.

const categories = {
  cpu: {
    key: 'cpu',
    table: 'cpu',
    label: 'CPU',
    pluralLabel: 'CPUs',
    icon: '🖥',
    formField: 'cpu',
    addRoute: '/addcpu.php',
    listRoute: '/CPU.php',
    nextRoute: '/Motherboard.php',
    nextLabel: 'Next: Add Motherboard →',
    orderBy: 'price',
    dropdownSql: `SELECT NAME AS name, PRICE AS price FROM cpu ORDER BY PRICE ASC`,
    listSql: `SELECT NAME AS name, \`date\` AS date, NO_OF_CORES AS no_of_cores,
                      NO_OF_THREADS AS no_of_threads, FABRICATION AS fabrication,
                      INSTRUCTION_SET AS instruction_set, CACHE AS cache_mb,
                      MAX_TDP AS max_tdp, BASE_FREQUENCY AS base_frequency,
                      MAX_FREQUENCY AS max_frequency, PRICE AS price
               FROM cpu ORDER BY PRICE ASC`,
    dropdownLabel: (row) => `${row.name} — ₹${Number(row.price).toLocaleString('en-IN')}`,
    specRows: [
      [
        { label: 'Release Date', value: (r) => r.date },
        { label: 'Cores', value: (r) => r.no_of_cores },
        { label: 'Threads', value: (r) => r.no_of_threads },
        { label: 'Fabrication', value: (r) => `${r.fabrication} nm` },
      ],
      [
        { label: 'Instruction Set', value: (r) => `${r.instruction_set}-bit` },
        { label: 'Cache', value: (r) => `${r.cache_mb} MB` },
        { label: 'Max TDP', value: (r) => `${r.max_tdp} W` },
        { label: 'Base Freq', value: (r) => `${r.base_frequency} GHz` },
      ],
      [
        { label: 'Max Freq', value: (r) => `${r.max_frequency} GHz` },
      ],
    ],
  },

  gpu: {
    key: 'gpu',
    table: 'gpu',
    label: 'GPU',
    pluralLabel: 'GPUs',
    icon: '🎮',
    formField: 'gpu',
    addRoute: '/addgpu.php',
    listRoute: '/GPU.php',
    nextRoute: '/RAM.php',
    nextLabel: 'Next: Add RAM →',
    dropdownSql: `SELECT NAME AS name, PRICE AS price FROM gpu ORDER BY PRICE ASC`,
    listSql: `SELECT NAME AS name, ARCHITECTURE AS architecture, VARIANT AS variant,
                      LAUNCH_DATE AS launch_date, TDP AS tdp, PRICE AS price,
                      FABRICATION AS fabrication, M_SIZE AS m_size,
                      M_BANDWIDTH AS m_bandwidth, M_TYPE AS m_type
               FROM gpu ORDER BY PRICE ASC`,
    dropdownLabel: (row) => `${row.name} — ₹${Number(row.price).toLocaleString('en-IN')}`,
    specRows: [
      [
        { label: 'Architecture', value: (r) => r.architecture },
        { label: 'Variant', value: (r) => r.variant },
        { label: 'Launch Date', value: (r) => r.launch_date },
        { label: 'TDP', value: (r) => `${r.tdp} W` },
      ],
      [
        { label: 'Fabrication', value: (r) => `${r.fabrication} nm` },
        { label: 'Memory', value: (r) => `${r.m_size} GB` },
        { label: 'Bandwidth', value: (r) => `${r.m_bandwidth} GB/s` },
        { label: 'Mem Type', value: (r) => r.m_type },
      ],
    ],
  },

  mb: {
    key: 'mb',
    table: 'motherboard',
    label: 'Motherboard',
    pluralLabel: 'Motherboards',
    icon: '🔧',
    formField: 'mb',
    addRoute: '/addmb.php',
    listRoute: '/Motherboard.php',
    nextRoute: '/GPU.php',
    nextLabel: 'Next: Add GPU →',
    dropdownSql: `SELECT NAME AS name, PRICE AS price, SOCKETS AS sockets FROM motherboard ORDER BY PRICE ASC`,
    listSql: `SELECT NAME AS name, PRICE AS price, RELEASE_YEAR AS release_year,
                      SIZE AS size, SOCKETS AS sockets, CHIPSET AS chipset,
                      M_PROTOCOL AS m_protocol, M_FREQUENCY AS m_frequency,
                      M_CAPACITY AS m_capacity, M_CHANNELS AS m_channels
               FROM motherboard ORDER BY PRICE ASC`,
    dropdownLabel: (row) => `${row.name} (${row.sockets}) — ₹${Number(row.price).toLocaleString('en-IN')}`,
    specRows: [
      [
        { label: 'Year', value: (r) => r.release_year },
        { label: 'Form Factor', value: (r) => r.size },
        { label: 'Socket', value: (r) => r.sockets },
        { label: 'Chipset', value: (r) => r.chipset },
      ],
      [
        { label: 'Memory Type', value: (r) => r.m_protocol },
        { label: 'Max Freq', value: (r) => `${r.m_frequency} MHz` },
        { label: 'Max Capacity', value: (r) => `${r.m_capacity} GB` },
        { label: 'Channels', value: (r) => r.m_channels },
      ],
    ],
  },

  ram: {
    key: 'ram',
    table: 'ram',
    label: 'RAM',
    pluralLabel: 'RAM',
    icon: '💾',
    formField: 'ram',
    addRoute: '/addram.php',
    listRoute: '/RAM.php',
    nextRoute: '/ssd.php',
    nextLabel: 'Next: Add SSD →',
    dropdownSql: `SELECT NAME AS name, PRICE AS price, PROTOCOL AS protocol FROM ram ORDER BY PRICE ASC`,
    listSql: `SELECT NAME AS name, PRICE AS price, MEMORY AS memory, AGE AS age,
                      FREQUENCY AS frequency, LATENCY AS latency, PROTOCOL AS protocol
               FROM ram ORDER BY PRICE ASC`,
    dropdownLabel: (row) => `${row.name} (${row.protocol}) — ₹${Number(row.price).toLocaleString('en-IN')}`,
    specRows: [
      [
        { label: 'Memory', value: (r) => `${r.memory} GB` },
        { label: 'Frequency', value: (r) => `${r.frequency} MHz` },
        { label: 'Latency', value: (r) => `${r.latency} ns` },
        { label: 'Protocol', value: (r) => r.protocol },
      ],
    ],
  },

  ssd: {
    key: 'ssd',
    table: 'ssd',
    label: 'SSD',
    pluralLabel: 'SSDs',
    icon: '⚡',
    formField: 'ssd',
    addRoute: '/addssd.php',
    listRoute: '/ssd.php',
    nextRoute: '/psu.php',
    nextLabel: 'Next: Add PSU →',
    dropdownSql: `SELECT NAME AS name, PRICE AS price, STORAGE AS storage FROM ssd ORDER BY PRICE ASC`,
    listSql: `SELECT NAME AS name, STORAGE AS storage, PRICE AS price, AGE AS age,
                      READ_SPEED AS read_speed, WRITE_SPEED AS write_speed
               FROM ssd ORDER BY PRICE ASC`,
    dropdownLabel: (row) => `${row.name} (${row.storage}GB) — ₹${Number(row.price).toLocaleString('en-IN')}`,
    specRows: [
      [
        { label: 'Storage', value: (r) => `${r.storage} GB` },
        { label: 'Read Speed', value: (r) => `${r.read_speed} MB/s` },
        { label: 'Write Speed', value: (r) => `${r.write_speed} MB/s` },
        { label: 'Age', value: (r) => `${r.age} months` },
      ],
    ],
  },

  psu: {
    key: 'psu',
    table: 'psu',
    label: 'PSU',
    pluralLabel: 'PSUs',
    icon: '🔌',
    formField: 'psu',
    addRoute: '/addpsu.php',
    listRoute: '/psu.php',
    nextRoute: '/cases.php',
    nextLabel: 'Next: Add Case →',
    dropdownSql: `SELECT NAME AS name, PRICE AS price, POWER AS power FROM psu ORDER BY PRICE ASC`,
    listSql: `SELECT NAME AS name, PRICE AS price, POWER AS power, RATING AS rating FROM psu ORDER BY PRICE ASC`,
    dropdownLabel: (row) => `${row.name} (${row.power}W) — ₹${Number(row.price).toLocaleString('en-IN')}`,
    specRows: [
      [
        { label: 'Power', value: (r) => `${r.power} W` },
        { label: 'Efficiency Rating', value: (r) => r.rating },
      ],
    ],
  },

  case: {
    key: 'case',
    table: 'pc_cabinet',
    label: 'Case',
    pluralLabel: 'Cases',
    icon: '🖥',
    formField: 'case',
    addRoute: '/addcase.php',
    listRoute: '/cases.php',
    nextRoute: '/mainbuild.php',
    nextLabel: '⚡ View Build Summary',
    dropdownSql: `SELECT NAME AS name, MAX_VC_LENGTH AS max_vc_length FROM pc_cabinet ORDER BY NAME ASC`,
    listSql: `SELECT NAME AS name, VOLUME AS volume, MAX_MOTHERBOARD_SIZE AS max_motherboard_size,
                      MAX_COOLER_HEIGHT AS max_cooler_height, WEIGHT AS weight,
                      MAX_VC_LENGTH AS max_vc_length, WATER_COOLING_SUPPORT AS water_cooling_support,
                      NO_OF_EXPANSION_SLOTS AS no_of_expansion_slots
               FROM pc_cabinet ORDER BY NAME ASC`,
    dropdownLabel: (row) => `${row.name} (Max GPU ${row.max_vc_length}mm)`,
    specRows: [
      [
        { label: 'Volume', value: (r) => `${r.volume} L` },
        { label: 'Max MB Size', value: (r) => r.max_motherboard_size },
        { label: 'Max Cooler Height', value: (r) => `${r.max_cooler_height} mm` },
        { label: 'Weight', value: (r) => `${r.weight} kg` },
      ],
      [
        { label: 'Max GPU Length', value: (r) => `${r.max_vc_length} mm` },
        { label: 'Water Cooling', value: (r) => (r.water_cooling_support ? '✅ Yes' : '❌ No') },
        { label: 'Expansion Slots', value: (r) => r.no_of_expansion_slots },
      ],
    ],
  },
};

module.exports = categories;
