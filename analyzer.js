// ================================================================
// NAB ERP — RULE-BASED ANALYZER v2.1
// Fixes:
//   - Numeric Parser Guard (skip "IEC 60601-1", "60601-2-24", dll)
//   - Smart Threshold (turunkan threshold kalau ada keyword sharing)
//   - Robust CSV Parser (BOM, separator ;/,, wrapper quotes)
// ================================================================

// ============================================================
// STEP 1 — KAMUS SINONIM ALKES & KESEHATAN
// ============================================================
const SYNONYMS = {
  // ============ VITAL SIGNS ============
  'blood pressure': ['bp', 'tensi', 'tekanan darah', 'nibp', 'arterial pressure', 'non-invasive blood pressure'],
  'nibp': ['non-invasive', 'tensi', 'blood pressure', 'tekanan darah'],
  'ibp': ['invasive blood pressure', 'tekanan darah invasif', 'arterial line'],
  'systolic': ['sistolik', 'sys', 'syst'],
  'diastolic': ['diastolik', 'dia', 'diast'],
  'mean arterial pressure': ['map', 'map tekanan', 'map arterial'],
  'heart rate': ['hr', 'pulse', 'nadi', 'denyut jantung', 'bpm', 'detak jantung'],
  'pulse': ['nadi', 'heart rate', 'hr', 'denyut'],
  'respiratory rate': ['rr', 'respirasi', 'pernapasan', 'laju napas'],
  'temperature': ['temp', 'suhu', 'body temp', 'suhu tubuh', 't'],
  'spo2': ['saturasi oksigen', 'oxygen saturation', 'pulse oximetry', 'sao2', 'oksigen darah'],
  'pulse oximeter': ['pulse ox', 'oximeter', 'oksimeter', 'spo2 sensor'],
  'etco2': ['end-tidal co2', 'capnograph', 'capnometry', 'co2 monitor', 'karbon dioksida'],
  'ecg': ['ekg', 'electrocardiogram', 'elektrokardiogram', 'ecg 12-lead', '12-lead ecg', 'ekg 12 lead'],
  'ecg lead': ['lead ecg', 'sadapan ekg', 'lead ekg', 'sadapan ecg'],
  'eeg': ['electroencephalogram', 'elektroensefalogram', 'brain wave monitor'],
  'emg': ['electromyogram', 'elektromiogram'],
  'e t': ['etco2', 'end tidal co2'],

  // ============ INFUSION & MEDICATION ============
  'infusion': ['infus', 'iv infusion', 'infus cairan'],
  'infusion pump': ['infus pump', 'pompa infus', 'infusion device'],
  'syringe pump': ['syringe', 'pompa syringe', 'sp', 'syringe device'],
  'volumetric pump': ['pompa volumetrik', 'volumetric infusion'],
  'flow rate': ['flowrate', 'kecepatan aliran', 'laju aliran', 'flow', 'rate', 'kecepatan infus'],
  'vtbi': ['volume to be infused', 'volume infus', 'vtbi setting'],
  'dose': ['dosis', 'dosage', 'dose rate'],
  'bolus': ['bolus dose', 'dosis bolus', 'rapid dose'],
  'anti-bolus': ['anti bolus', 'anti-bolus system', 'bolus protection', 'antibolus'],
  'kvo': ['keep vein open', 'keep-vein-open', 'kvo rate', 'patency maintenance'],
  'occlusion': ['occlu', 'blockage', 'sumbatan', 'tersumbat', 'occlusion alarm'],
  'air-in-line': ['air in line', 'airline', 'air bubble', 'gelembung udara', 'udara dalam line'],
  'over-infusion': ['overinfusion', 'overdose', 'kelebihan infus'],
  'under-infusion': ['underinfusion', 'kurang infus'],
  'drug library': ['library obat', 'formulary', 'drug list', 'daftar obat', 'drug database'],
  'syringe size': ['ukuran syringe', 'volume syringe', 'syringe capacity'],
  'line pressure': ['tekanan line', 'line pressure sensor', 'pressure monitoring'],

  // ============ RESPIRATORY & VENTILATOR ============
  'ventilator': ['venti', 'respirator', 'breathing machine', 'mesin napas', 'ventilasi mekanik'],
  'cpap': ['continuous positive airway pressure', 'cpap machine'],
  'bipap': ['bilevel', 'bilevel positive airway pressure', 'bipap machine'],
  'hfnc': ['high flow nasal cannula', 'high-flow nasal', 'nasal cannula high flow'],
  'oxygen': ['o2', 'oksigen', 'oxygen therapy'],
  'oxygen concentrator': ['konsentrator oksigen', 'o2 concentrator'],
  'flow meter': ['pengukur aliran', 'flowmeter', 'oxygen flowmeter'],
  'peep': ['positive end-expiratory pressure', 'peep valve', 'peep setting'],
  'tidal volume': ['vt', 'volume tidal', 'tidal vol'],
  'minute volume': ['mv', 'minute vol', 'volume per menit'],
  'fio2': ['fraction inspired oxygen', 'fio2 setting', 'o2 concentration'],
  'nebulizer': ['nebuliser', 'nebul', 'pengabut', 'obat hirup'],
  'suction': ['penghisap', 'vacuum', 'suction pump', 'mesin hisap', 'vacuum pump'],
  'spirometer': ['spirometri', 'lung function test'],
  'peak flow': ['peak flow meter', 'puncak aliran', 'peak expiratory flow'],

  // ============ CARDIAC ============
  'defibrillator': ['defib', 'aed', 'shock device', 'alat kejut', 'defibrilator'],
  'aed': ['automated external defibrillator', 'aed device', 'defibrillator otomatis'],
  'pacemaker': ['pace maker', 'alat pacu jantung', 'cardiac pacemaker'],
  'holter': ['holter monitor', 'ekg holter', '24-hour ecg'],
  'stress test': ['treadmill test', 'uji beban', 'cardiac stress'],
  'cardiac output': ['co', 'curah jantung', 'cardiac output monitoring'],
  'stethoscope': ['stetoskop', 'stetho'],
  'echo': ['echocardiography', 'ekokardiografi', 'usg jantung', 'cardiac ultrasound'],

  // ============ IMAGING ============
  'ultrasound': ['usg', 'ultrasonography', 'ultrasonik', 'echo', 'sonography'],
  'x-ray': ['xray', 'radiografi', 'rontgen', 'sinar x'],
  'ct scan': ['ct', 'computed tomography', 'cat scan', 'tomografi komputer'],
  'mri': ['magnetic resonance imaging', 'resonansi magnetik'],
  'fluoroscopy': ['fluoro', 'fluoroskopi'],
  'mammography': ['mammogram', 'mamografi'],
  'endoscopy': ['endoskop', 'endoscope', 'endo'],
  'laparoscopy': ['laparoskop', 'laparoscope'],
  'colposcopy': ['colposcope', 'kolposkopi'],
  'ophthalmoscope': ['oftalmoskop', 'eye exam device'],
  'otoscope': ['otoskop', 'ear exam device'],

  // ============ SURGICAL & OPERATING ============
  'electrosurgical': ['esu', 'cautery', 'electrocautery', 'diatermi', 'bovie'],
  'surgical light': ['lampu operasi', 'operating light', 'surgical lamp'],
  'operating table': ['meja operasi', 'ot table', 'or table'],
  'anesthesia': ['anestesi', 'anesthesia machine', 'mesin anestesi'],
  'anesthesia machine': ['anestesi machine', 'mesin anestesi'],
  'surgical microscope': ['mikroskop operasi', 'microscope surgical'],
  'surgical drill': ['bor operasi', 'orthopedic drill'],
  'surgical saw': ['gergaji operasi', 'orthopedic saw'],
  'cusa': ['cavitron ultrasonic surgical aspirator'],
  'harmonic scalpel': ['ultrasonic scalpel', 'harmonic surgery'],

  // ============ STERILIZATION ============
  'sterilizer': ['sterilisator', 'autoclave', 'sterilisasi', 'sterilization'],
  'autoclave': ['autoklaf', 'sterilizer', 'steam sterilizer', 'steam autoclave'],
  'eto sterilizer': ['ethylene oxide', 'eto sterilization', 'gas sterilizer'],
  'plasma sterilizer': ['hydrogen peroxide plasma', 'plasma sterilization'],
  'uv sterilizer': ['uv-c sterilizer', 'ultraviolet sterilizer', 'uv sterilisasi'],
  'washer disinfector': ['wd', 'washer disinfector', 'pencuci disinfektor'],
  'sterile': ['steril', 'sterilized', 'aseptic', 'aseptis'],
  'single-use': ['single use', 'disposable', 'sekali pakai', 'habis pakai'],

  // ============ LAB EQUIPMENT ============
  'centrifuge': ['sentrifuge', 'centrifuga', 'pemusing'],
  'microscope': ['mikroskop', 'microscope'],
  'hematology analyzer': ['hematologi analyzer', 'blood analyzer', 'hema analyzer'],
  'chemistry analyzer': ['kimia analyzer', 'clinical chemistry'],
  'immunoassay': ['imunologi', 'elisa', 'immuno analyzer'],
  'coagulation analyzer': ['koagulasi', 'coag analyzer', 'pt aptt'],
  'blood gas analyzer': ['bga', 'analisa gas darah', 'blood gas'],
  'urine analyzer': ['urinalysis', 'analisa urin', 'urine test'],
  'pcr': ['polymerase chain reaction', 'pcr machine', 'thermal cycler', 'qpcr'],
  'spectrophotometer': ['spektrofotometer', 'spectro', 'uv-vis'],
  'pipette': ['pipet', 'micropipette', 'mikropipet'],
  'incubator': ['inkubator', 'incubation chamber', 'lab incubator'],
  'freezer': ['freezer lab', 'ult freezer', 'lemari pendingin'],
  'refrigerator': ['kulkas', 'lemari es', 'fridge', 'kulkas medis'],
  'water bath': ['waterbath', 'penangas air'],
  'centrifuge tube': ['tabung sentrifus', 'centrifuge tube', 'tube sentrifus'],

  // ============ PATIENT MONITORING ============
  'patient monitor': ['monitor pasien', 'multiparameter monitor', 'vital signs monitor'],
  'fetal monitor': ['monitor janin', 'cardiotocography', 'ctg', 'fetal doppler'],
  'fetal doppler': ['doppler janin', 'fetal heart monitor', 'djj'],
  'telemetry': ['telemetry monitor', 'wireless monitoring', 'central monitoring'],
  'central station': ['central monitor', 'cms', 'central monitoring station'],
  'holter monitor': ['holter', 'ambulatory ecg'],

  // ============ PHYSICAL PARAMETERS ============
  'weight': ['berat', 'bobot', 'net weight', 'mass', 'massa'],
  'dimension': ['dimensi', 'ukuran', 'size', 'dimensions', 'measurement'],
  'height': ['tinggi', 'height', 'tall'],
  'width': ['lebar', 'width', 'wide'],
  'depth': ['kedalaman', 'depth', 'deep'],
  'length': ['panjang', 'length', 'long'],
  'volume': ['volume', 'isi', 'kapasitas'],
  'capacity': ['kapasitas', 'capacity', 'volume'],
  'portable': ['portabel', 'mudah dibawa', 'ringan', 'portability', 'mobile'],
  'compact': ['kompak', 'compact size', 'hemat ruang'],
  'ip rating': ['ipx', 'ingress protection', 'waterproof', 'tahan air', 'tahan debu'],
  'ipx4': ['splash proof', 'tahan cipratan', 'ipx4 rating'],
  'ipx7': ['waterproof', 'tahan air', 'ipx7 rating'],
  'ipx8': ['submersible', 'tahan rendam', 'ipx8 rating'],

  // ============ ELECTRICAL ============
  'power': ['daya', 'listrik', 'supply', 'power supply', 'tenaga'],
  'power supply': ['psu', 'adaptor', 'power adaptor', 'catu daya'],
  'voltage': ['tegangan', 'volt', 'v', 'voltase'],
  'current': ['arus', 'ampere', 'amp', 'a'],
  'power consumption': ['konsumsi daya', 'power usage', 'daya terpakai', 'watt'],
  'battery': ['baterai', 'batere', 'accu', 'aki', 'backup power'],
  'battery life': ['durasi baterai', 'battery duration', 'masa pakai baterai', 'runtime'],
  'battery capacity': ['kapasitas baterai', 'mah', 'battery size'],
  'rechargeable': ['dapat diisi ulang', 'rechargeable battery', 'isi ulang'],
  'charging': ['pengisian', 'recharge', 'cas', 'charger', 'charge'],
  'charging time': ['waktu charging', 'charging duration', 'waktu pengisian'],
  'wireless charging': ['nirkabel charging', 'qi charging', 'wireless power'],
  'backup power': ['power backup', 'baterai cadangan', 'emergency power'],
  'ac/dc': ['ac dc', 'adaptor ac', 'dc input'],
  'frequency': ['frekuensi', 'hz', 'hertz'],
  'grounding': ['pembumian', 'grounding', 'earthing', 'ground'],
  'shock protection': ['proteksi kejut', 'shock protection', 'isolasi listrik', 'class i', 'class ii'],

  // ============ REGULATORY & STANDARDS ============
  'iec': ['standar iec', 'iec standard', 'iec 60601', 'international electrotechnical'],
  'iec 60601': ['iec 60601-1', 'iec60601', 'medical electrical safety', 'keamanan listrik medis'],
  'iec 60601-1-2': ['emc', 'electromagnetic compatibility', 'kompatibilitas elektromagnetik'],
  'iec 60601-2-24': ['infusion pump safety', 'iec 60601-2-24 pump'],
  'iec 62304': ['medical software', 'software life cycle', 'software medis'],
  'iso': ['standar iso', 'iso standard', 'international organization standardization'],
  'iso 13485': ['qms medis', 'quality management medical', 'iso13485'],
  'iso 14971': ['risk management', 'manajemen risiko', 'iso14971', 'risk mgmt'],
  'iso 9001': ['iso9001', 'quality management', 'qms'],
  'fda': ['food drug administration', 'fda 510k', 'fda approval'],
  'ce mark': ['ce', 'ce certification', 'ce approved', 'european conformity'],
  'kemenkes': ['kemenkes ri', 'kementerian kesehatan', 'ministry of health'],
  'nie': ['nomor izin edar', 'izinedar', 'nie number', 'nie akd', 'izin edar'],
  'regalkes': ['registrasi alat kesehatan', 'e-regalkes', 'regalkes'],
  'akd': ['alat kesehatan dalam negeri', 'akd', 'akl'],
  'akl': ['alat kesehatan luar negeri', 'akl', 'akd'],
  'tkdn': ['tingkat komponen dalam negeri', 'tkdn indonesia', 'local content'],
  'compliance': ['sesuai', 'memenuhi', 'certified', 'sertifikasi', 'certificate', 'compliant', 'comply'],
  'certificate': ['sertifikat', 'surat keterangan', 'certified', 'coa'],
  'gmp': ['good manufacturing practice', 'cara produksi baik', 'cpb'],
  'iso 17025': ['lab accreditation', 'laboratory competence', 'akreditasi lab'],

  // ============ CONNECTIVITY & INTERFACE ============
  'connectivity': ['konektivitas', 'interface', 'port', 'koneksi', 'sambungan'],
  'usb': ['usb port', 'usb 2.0', 'usb 3.0', 'usb-a', 'usb-c', 'usb b'],
  'rs-232': ['rs232', 'serial port', 'serial', 'rs 232', 'serial rs232'],
  'rs-485': ['rs485', 'rs 485', 'industrial serial'],
  'ethernet': ['lan', 'rj45', 'network port', 'tcp/ip', 'ethernet port'],
  'wifi': ['wi-fi', 'wireless lan', '802.11', 'wlan', 'wifi 802.11'],
  'bluetooth': ['bt', 'ble', 'bluetooth low energy', 'bluetooth 5.0'],
  'nfc': ['near field communication', 'nfc tag'],
  'rfid': ['radio frequency id', 'rfid tag', 'rfid reader'],
  'barcode': ['barcode reader', 'barcode scanner', 'qr code'],
  'hl7': ['hl7 fhir', 'health level 7', 'interop his'],
  'his': ['hospital information system', 'sistem informasi rumah sakit'],
  'emr': ['electronic medical record', 'rekam medis elektronik'],
  'ehr': ['electronic health record'],
  'pacs': ['picture archiving', 'pacs system', 'radiology system'],
  'lis': ['lab information system', 'lis sistem'],
  'nurse call': ['nurse call system', 'panggilan perawat', 'nurse station'],
  'sdk': ['software development kit', 'api', 'integration kit'],

  // ============ DISPLAY & UX ============
  'display': ['layar', 'screen', 'monitor', 'tampilan'],
  'screen': ['display', 'layar', 'monitor', 'tampilan'],
  'lcd': ['liquid crystal display', 'lcd display', 'panel lcd'],
  'led': ['light emitting diode', 'led display', 'panel led'],
  'tft': ['thin film transistor', 'tft lcd', 'tft screen'],
  'oled': ['organic led', 'oled display'],
  'touchscreen': ['touch screen', 'layar sentuh', 'touch display', 'touch screen display'],
  'touch': ['sentuh', 'tap', 'touch input'],
  'resolution': ['resolusi', 'screen resolution', 'display quality'],
  'size': ['ukuran', 'dimension', 'size layar'],
  'brightness': ['kecerahan', 'brightness', 'nits'],
  'contrast': ['kontras', 'contrast ratio'],
  'interface': ['user interface', 'ui', 'antarmuka', 'gui'],
  'language': ['bahasa', 'multilingual', 'bahasa indonesia', 'bahasa inggris'],
  'voice': ['suara', 'voice guidance', 'voice alert', 'audio alert'],
  'alarm': ['alert', 'warning', 'notifikasi', 'peringatan', 'buzzer', 'audio alarm'],
  'alarm volume': ['volume alarm', 'sound level', 'alarm sound'],

  // ============ SENSORS & MEASUREMENT ============
  'sensor': ['detector', 'pengukur', 'transducer', 'probe'],
  'accuracy': ['akurasi', 'presisi', 'precision', 'accurate', 'toleransi'],
  'calibration': ['kalibrasi', 'calibrate', 'recalibration'],
  'measurement range': ['rentang ukur', 'range pengukuran', 'measurement range'],
  'response time': ['waktu respons', 'response time', 'respon'],
  'sampling rate': ['frekuensi sampling', 'sampling freq', 'sample rate'],
  'filter': ['penyaring', 'filter', 'filtrasi'],
  'flow sensor': ['sensor aliran', 'flow sensor', 'flow detector'],

  // ============ MATERIALS & CONSTRUCTION ============
  'material': ['bahan', 'material', 'mat'],
  'stainless steel': ['stainless', 'ss', 'baja tahan karat', 'sus 304', 'sus 316'],
  'aluminum': ['aluminium', 'alumunium', 'al'],
  'plastic': ['plastik', 'abs', 'polycarbonate', 'pc'],
  'silicone': ['silikon', 'silicon rubber'],
  'glass': ['kaca', 'glass', 'tempered glass'],
  'coating': ['lapisan', 'coating', 'powder coating'],
  'housing': ['casing', 'rumah', 'enclosure', 'selubung'],
  'seal': ['segel', 'seal', 'gasket', 'oring', 'o-ring'],

  // ============ ENVIRONMENTAL ============
  'operating temperature': ['suhu operasi', 'operating temp', 'suhu kerja', 'working temp'],
  'storage temperature': ['suhu penyimpanan', 'storage temp', 'penyimpanan'],
  'humidity': ['kelembaban', 'rh', 'relative humidity', 'humiditas'],
  'altitude': ['ketinggian', 'altitude', 'elevasi'],
  'atmospheric pressure': ['tekanan atmosfer', 'atmospheric pressure'],
  'noise level': ['tingkat kebisingan', 'noise level', 'db', 'decibel'],
  'vibration': ['getaran', 'vibrasi', 'vibration resistance'],
  'shock resistance': ['tahan guncangan', 'shock resistance', 'drop test'],

  // ============ MAINTENANCE & SERVICE ============
  'maintenance': ['perawatan', 'maintenance', 'servis', 'service'],
  'spare part': ['suku cadang', 'sparepart', 'spare parts'],
  'warranty': ['garansi', 'jaminan', 'warranty period', 'masa garansi'],
  'service manual': ['manual servis', 'service book'],
  'user manual': ['manual pengguna', 'buku panduan', 'ifu', 'instruction for use'],
  'training': ['pelatihan', 'training', 'user training', 'product training'],

  // ============ GENERAL TERMS ============
  'minimum': ['min', 'minimal', 'at least', 'sekurang'],
  'maximum': ['max', 'maksimal', 'at most', 'paling banyak', 'maksimum'],
  'typical': ['tipikal', 'biasa', 'umum', 'standar'],
  'average': ['rata-rata', 'rerata', 'avg', 'mean'],
  'approximately': ['sekitar', 'kira-kira', 'approx', '±', 'lebih kurang'],
  'range': ['rentang', 'range', 'jangkauan'],
  'optimum': ['optimal', 'optimum', 'terbaik'],
};

// ============================================================
// CRITICAL KEYWORDS
// ============================================================
const CRITICAL_KEYWORDS = [
  'anti-bolus', 'occlusion', 'air-in-line', 'over-infusion', 'under-infusion',
  'fail-safe', 'emergency stop', 'emergency', 'alarm', 'warning system',
  'shock protection', 'insulation', 'grounding', 'leakage current',
  'defibrillator', 'pacemaker', 'ventilator alarm',
  'iec 60601', 'iec60601', 'iec 60601-1', 'iec 60601-1-2',
  'electrical safety', 'medical electrical',
  'nie', 'izin edar', 'regalkes', 'kemenkes',
  'iso 13485', 'iso 14971', 'iso13485', 'iso14971',
  'fda approval', 'ce mark', 'ce certification',
  'steril', 'sterile', 'sterilization', 'single-use', 'disposable',
  'aseptic', 'sterile barrier',
  'iec 62304', 'software life cycle', 'cybersecurity',
  'flow accuracy', 'dose accuracy', 'volume accuracy',
  'battery backup', 'power failure', 'auto-restart',
];

// ============================================================
// STOPWORDS
// ============================================================
const STOPWORDS = new Set([
  'dan', 'atau', 'yang', 'di', 'ke', 'dari', 'untuk', 'dengan', 'pada',
  'adalah', 'ini', 'itu', 'juga', 'sudah', 'akan', 'bisa', 'dapat',
  'harus', 'wajib', 'tidak', 'bukan', 'hanya', 'saja', 'agar', 'supaya',
  'oleh', 'secara', 'dalam', 'antara', 'setelah', 'sebelum', 'saat',
  'masa', 'waktu', 'tempat', 'hal', 'cara', 'bagi', 'guna', 'yaitu',
  'yakni', 'merupakan', 'ada', 'telah', 'sedang', 'masih', 'pernah',
  'belum', 'selalu', 'sering', 'jarang', 'kadang', 'mungkin', 'pasti',
  'the', 'a', 'an', 'and', 'or', 'of', 'for', 'with', 'is', 'are', 'was',
  'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did',
  'to', 'in', 'on', 'at', 'by', 'as', 'from', 'into', 'through', 'during',
  'before', 'after', 'above', 'below', 'up', 'down', 'out', 'off', 'over',
  'under', 'again', 'further', 'then', 'once', 'here', 'there', 'when',
  'where', 'why', 'how', 'all', 'any', 'both', 'each', 'few', 'more',
  'most', 'other', 'some', 'such', 'no', 'nor', 'not', 'only', 'own',
  'same', 'so', 'than', 'too', 'very', 'can', 'will', 'just', 'should',
  'now', 'this', 'that', 'these', 'those', 'i', 'you', 'he', 'she', 'it',
  'we', 'they', 'them', 'their', 'what', 'which', 'who', 'whom',
  'minimal', 'min', 'maksimal', 'max', 'maximal', 'at', 'least', 'most',
  'no', 'yes', 'not', 'spec', 'specification', 'description', 'value',
  'type', 'item', 'list', 'detail', 'details', 'info', 'information',
  'etc', 'dll', 'dan lain', 'sebagainya', 'dsb', 'dst'
]);

// ============================================================
// STEP 2 — HELPER FUNCTIONS
// ============================================================
function normalizeText(text) {
  if (!text) return '';
  return String(text)
    .toLowerCase()
    .replace(/[^\w\s\-\.\/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function removeStopwords(text) {
  return normalizeText(text)
    .split(' ')
    .filter(w => !STOPWORDS.has(w) && w.length > 1)
    .join(' ');
}

function extractKeywords(text) {
  return removeStopwords(text)
    .split(' ')
    .filter(w => w.length > 2);
}

function expandSynonyms(text) {
  const normalized = normalizeText(text);
  const words = normalized.split(' ').filter(w => w.length > 1);
  const expanded = new Set(words);

  words.forEach(w => {
    Object.entries(SYNONYMS).forEach(([key, values]) => {
      if (w === key || values.some(v => v === w)) {
        expanded.add(key);
        values.forEach(v => expanded.add(v));
      }
    });
  });

  const fullText = normalized;
  Object.entries(SYNONYMS).forEach(([key, values]) => {
    if (fullText.includes(key)) {
      expanded.add(key);
      values.forEach(v => expanded.add(v));
    }
    values.forEach(val => {
      if (val.includes(' ') && fullText.includes(val)) {
        expanded.add(key);
        expanded.add(val);
      }
    });
  });

  return Array.from(expanded);
}

function synonymSimilarity(text1, text2) {
  const t1 = new Set(expandSynonyms(text1));
  const t2 = new Set(expandSynonyms(text2));
  if (!t1.size || !t2.size) return 0;
  let inter = 0;
  t1.forEach(t => { if (t2.has(t)) inter++; });
  const union = new Set([...t1, ...t2]);
  return inter / union.size;
}

// ============================================================
// STEP 3 — FUZZY STRING MATCHING
// ============================================================
function levenshtein(a, b) {
  a = a || ''; b = b || '';
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const m = [];
  for (let i = 0; i <= b.length; i++) m[i] = [i];
  for (let j = 0; j <= a.length; j++) m[0][j] = j;

  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      m[i][j] = b[i-1] === a[j-1]
        ? m[i-1][j-1]
        : Math.min(m[i-1][j-1] + 1, m[i][j-1] + 1, m[i-1][j] + 1);
    }
  }
  return m[b.length][a.length];
}

function stringSimilarity(s1, s2) {
  const a = removeStopwords(s1);
  const b = removeStopwords(s2);
  if (!a && !b) return 1;
  if (!a || !b) return 0;
  const maxLen = Math.max(a.length, b.length);
  return 1 - (levenshtein(a, b) / maxLen);
}

function tokenSimilarity(text1, text2) {
  const t1 = new Set(extractKeywords(text1));
  const t2 = new Set(extractKeywords(text2));
  if (!t1.size || !t2.size) return 0;
  let inter = 0;
  t1.forEach(t => { if (t2.has(t)) inter++; });
  const union = new Set([...t1, ...t2]);
  return inter / union.size;
}

function combinedSimilarity(text1, text2) {
  const s1 = stringSimilarity(text1, text2);
  const s2 = tokenSimilarity(text1, text2);
  const s3 = synonymSimilarity(text1, text2);
  return (s1 * 0.25) + (s2 * 0.30) + (s3 * 0.45);
}

// ============================================================
// STEP 4 — NUMERIC PARSER [FIXED v2.1]
// ============================================================
function parseNumeric(text) {
  if (!text) return null;
  const str = String(text).toLowerCase();

  // ⭐ Range: "0.1-1200 ml/h"
  let m = str.match(/([\d.]+)\s*[-–~]\s*([\d.]+)\s*([a-z\/°%²³µ]+)/i);
  if (m) {
    const minVal = +m[1];
    const maxVal = +m[2];
    const unit = m[3].trim();
    // ⭐ GUARD: min harus < max, dan range harus masuk akal (bukan kode standar)
    // Skip kalau "60601-1" (min > 1000)
    // Skip kalau "0.1-1500" tapi ada "ml/h" (valid)
    if (minVal < maxVal && maxVal < 100000 && minVal < 100000) {
      return { type: 'range', min: minVal, max: maxVal, unit, raw: str };
    }
    // Kalau invalid, fall-through ke pattern berikutnya
  }

  // Min: "min 8 jam"
  m = str.match(/(?:min|minimal|at\s*least|≥|>=)\s*([\d.]+)\s*([a-z\/°%²³µ]+)/i);
  if (m) return { type: 'min', min: +m[1], unit: m[2].trim(), raw: str };

  // Max: "max 4 kg"
  m = str.match(/(?:max|maksimal|at\s*most|≤|<=)\s*([\d.]+)\s*([a-z\/°%²³µ]+)/i);
  if (m) return { type: 'max', max: +m[1], unit: m[2].trim(), raw: str };

  // ⭐ Exact: "3.5 kg" — tapi skip kalau bagian dari kode seperti "60601-1"
  // Pattern: angka diikuti unit, tapi BUKAN angka yang merupakan bagian dari pattern "XXXXX-Y"
  m = str.match(/(?:^|[\s=])([\d]+(?:\.\d+)?)\s*([a-z][a-z\/°%²³µ]*)(?:$|[\s,;])/i);
  if (m) {
    const val = +m[1];
    const unit = m[2].trim();
    // ⭐ GUARD: skip kalau angka > 10000 (kode standar, bukan nilai) atau unit aneh
    if (val < 10000 && unit.length <= 10) {
      return { type: 'exact', value: val, unit, raw: str };
    }
  }

  return null;
}

function compareNumeric(reqVal, vendVal) {
  if (!reqVal || !vendVal) return { status: 'UNKNOWN', gap: null, bonus: false };

  const unitMap = {
    'jam': 'hour', 'hours': 'hour', 'hr': 'hour', 'h': 'hour',
    'menit': 'min', 'minutes': 'min', 'mins': 'min',
    'detik': 'sec', 'seconds': 'sec', 's': 'sec',
    'kg': 'kg', 'kilogram': 'kg', 'kilograms': 'kg',
    'g': 'g', 'gram': 'g', 'grams': 'g', 'gr': 'g',
    'mg': 'mg', 'milligram': 'mg',
    'mm': 'mm', 'millimeter': 'mm',
    'cm': 'cm', 'centimeter': 'cm',
    'm': 'm', 'meter': 'm', 'meters': 'm',
    'inch': 'inch', 'in': 'inch', '"': 'inch',
    'ml': 'ml', 'milliliter': 'ml', 'cc': 'ml',
    'l': 'l', 'liter': 'l', 'liters': 'l',
    'µl': 'µl', 'ul': 'µl', 'microliter': 'µl',
    'v': 'v', 'volt': 'v', 'volts': 'v',
    'a': 'a', 'ampere': 'a', 'amp': 'a',
    'w': 'w', 'watt': 'w', 'watts': 'w',
    'ma': 'ma', 'milliampere': 'ma',
    'hz': 'hz', 'hertz': 'hz', 'khz': 'khz', 'mhz': 'mhz',
    'kb': 'kb', 'mb': 'mb', 'gb': 'gb', 'tb': 'tb',
    '%': '%', 'percent': '%', 'persen': '%',
    '°c': '°c', 'celsius': '°c', 'celcius': '°c',
    '°f': '°f', 'fahrenheit': '°f',
    'db': 'db', 'decibel': 'db',
    'rpm': 'rpm', 'psi': 'psi', 'bar': 'bar', 'kpa': 'kpa',
    'ppm': 'ppm', 'ppb': 'ppb',
  };

  const u1 = unitMap[reqVal.unit] || reqVal.unit;
  const u2 = unitMap[vendVal.unit] || vendVal.unit;

  if (u1 !== u2) {
    const conversions = {
      'g→kg': 0.001, 'kg→g': 1000,
      'ml→l': 0.001, 'l→ml': 1000,
      'cm→m': 0.01, 'm→cm': 100,
      'mm→m': 0.001, 'm→mm': 1000,
      'min→hour': 1/60, 'hour→min': 60,
      'sec→min': 1/60, 'min→sec': 60,
    };
    const key = `${u2}→${u1}`;
    if (conversions[key]) {
      const factor = conversions[key];
      const converted = {
        ...vendVal,
        value: vendVal.value ? vendVal.value * factor : undefined,
        min: vendVal.min ? vendVal.min * factor : undefined,
        max: vendVal.max ? vendVal.max * factor : undefined,
      };
      return compareNumeric(reqVal, converted);
    }
    return { status: 'UNIT_MISMATCH', gap: `${reqVal.unit} vs ${vendVal.unit}`, bonus: false };
  }

  const vendNum = vendVal.value ?? vendVal.max ?? vendVal.min;
  const reqNum = reqVal.min ?? reqVal.value ?? reqVal.max;

  switch (reqVal.type) {
    case 'min':
      if (vendNum >= reqNum) {
        const diff = vendNum - reqNum;
        return {
          status: 'MATCH',
          gap: diff > 0 ? `+${diff.toFixed(2)} ${reqVal.unit} (melebihi requirement)` : null,
          bonus: diff > 0
        };
      }
      return {
        status: 'MISMATCH',
        gap: `−${(reqNum - vendNum).toFixed(2)} ${reqVal.unit} di bawah requirement`,
        bonus: false
      };

    case 'max':
      if (vendNum <= reqNum) {
        const diff = reqNum - vendNum;
        return {
          status: 'MATCH',
          gap: diff > 0 ? `−${diff.toFixed(2)} ${reqVal.unit} (lebih baik)` : null,
          bonus: diff > 0
        };
      }
      return {
        status: 'MISMATCH',
        gap: `+${(vendNum - reqNum).toFixed(2)} ${reqVal.unit} di atas max`,
        bonus: false
      };

    case 'range': {
      const reqMin = reqVal.min, reqMax = reqVal.max;
      const vMin = vendVal.min ?? vendVal.value;
      const vMax = vendVal.max ?? vendVal.value;

      if (vMin <= reqMin && vMax >= reqMax) {
        const bonusMin = vMin < reqMin, bonusMax = vMax > reqMax;
        return {
          status: 'MATCH',
          gap: bonusMin || bonusMax ? 'Vendor range lebih luas' : null,
          bonus: bonusMin || bonusMax
        };
      }
      return {
        status: 'PARTIAL',
        gap: `Vendor: ${vMin}–${vMax}, butuh: ${reqMin}–${reqMax}`,
        bonus: false
      };
    }

    case 'exact': {
      const tolerance = Math.abs(reqNum) * 0.05 || 0.1;
      if (Math.abs(vendNum - reqNum) <= tolerance) {
        return { status: 'MATCH', gap: null, bonus: false };
      }
      return {
        status: vendNum >= reqNum ? 'MATCH' : 'MISMATCH',
        gap: `${reqNum} vs ${vendNum}`,
        bonus: vendNum > reqNum
      };
    }
  }

  return { status: 'UNKNOWN', gap: null, bonus: false };
}

// ============================================================
// STEP 5 — CRITICAL DETECTION
// ============================================================
function isCritical(text) {
  const lower = normalizeText(text);
  return CRITICAL_KEYWORDS.some(k => lower.includes(normalizeText(k)));
}

// ============================================================
// CSV PARSERS [FIXED v2.1 — Robust]
// ============================================================

// ⭐ Strip BOM di awal text
function stripBOM(text) {
  if (!text) return '';
  return String(text).replace(/^\uFEFF/, '').replace(/^\xEF\xBB\xBF/, '');
}

// ⭐ Deteksi separator otomatis (koma atau titik koma)
function detectSeparator(text) {
  const firstLine = text.split(/\r?\n/)[0] || '';
  const commas = (firstLine.match(/,/g) || []).length;
  const semicolons = (firstLine.match(/;/g) || []).length;
  return semicolons > commas ? ';' : ',';
}

function parseCSVLine(line, sep) {
  if (!sep) sep = ',';
  line = line.trim();

  // ⭐ Handle wrapper quotes: "field1,field2,field3"
  const quoteCount = (line.match(/"/g) || []).length;
  if (quoteCount === 2 && line.startsWith('"') && line.endsWith('"')) {
    line = line.slice(1, -1);
  }

  const result = [];
  let cur = '', inQuote = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') inQuote = !inQuote;
    else if (c === sep && !inQuote) { result.push(cur); cur = ''; }
    else cur += c;
  }
  result.push(cur);
  return result.map(s => s.trim());
}

function parseMarketingCSV(text) {
  text = stripBOM(text);
  const sep = detectSeparator(text);
  console.log('🔍 Marketing CSV — Separator:', sep);

  const lines = text.trim().split(/\r?\n/).filter(l => l.trim());
  console.log('🔍 Marketing CSV — Total lines:', lines.length, '| Header:', lines[0]);

  if (lines.length < 2) {
    console.error('❌ CSV hanya punya header, tidak ada data');
    return [];
  }

  const rows = lines.slice(1);
  const result = rows.map(line => {
    const cols = parseCSVLine(line, sep);
    return {
      no: parseInt(cols[0]) || 0,
      specification: cols[1] || '',
      require_status: (cols[2] || '').toUpperCase().includes('YES') ? 'YES' : 'NO'
    };
  }).filter(r => r.specification);

  console.log('🔍 Marketing CSV — Parsed:', result.length, 'baris');
  return result;
}

function parseVendorCSV(text) {
  text = stripBOM(text);
  const sep = detectSeparator(text);
  console.log('🔍 Vendor CSV — Separator:', sep);

  const lines = text.trim().split(/\r?\n/).filter(l => l.trim());
  console.log('🔍 Vendor CSV — Total lines:', lines.length, '| Header:', lines[0]);

  if (lines.length < 2) {
    console.error('❌ CSV hanya punya header, tidak ada data');
    return [];
  }

  const rows = lines.slice(1);
  const result = rows.map(line => {
    const cols = parseCSVLine(line, sep);
    return {
      no: parseInt(cols[0]) || 0,
      description: cols[1] || '',
      value: cols[2] || ''
    };
  }).filter(r => r.description);

  console.log('🔍 Vendor CSV — Parsed:', result.length, 'baris');
  if (result[0]) console.log('🔍 First row:', result[0]);
  return result;
}

// ============================================================
// MAIN ENGINE — analyzeMatching [FIXED v2.1 — Smart Threshold]
// ============================================================
function analyzeMatching(requirements, vendorSpecs) {
  const results = [];
  const usedVendorIdx = new Set();

  // ============ FASE 1: MATCHING ============
  for (const req of requirements) {
    const reqText = req.specification;
    const reqNumeric = parseNumeric(reqText);
    const reqCritical = isCritical(reqText);

    let bestMatch = null, bestScore = 0, bestIdx = -1;

    for (let i = 0; i < vendorSpecs.length; i++) {
      if (usedVendorIdx.has(i)) continue;
      const vs = vendorSpecs[i];
      const vsText = `${vs.description} ${vs.value}`;

      const textSim = combinedSimilarity(reqText, vsText);

      const vsNumeric = parseNumeric(vs.value);
      let numericBonus = 0;
      if (reqNumeric && vsNumeric && reqNumeric.unit === vsNumeric.unit) {
        numericBonus = 0.15;
      }
      const vsCritical = isCritical(vsText);
      if (reqCritical && vsCritical) numericBonus += 0.1;

      const totalScore = (textSim * 0.85) + numericBonus;
      if (totalScore > bestScore) {
        bestScore = totalScore;
        bestMatch = vs;
        bestIdx = i;
      }
    }

    // ⭐ SMART THRESHOLD: turunkan kalau ada keyword sharing
    let threshold = 0.30;
    if (bestMatch) {
      const reqKws = extractKeywords(reqText).map(k => k.toLowerCase());
      const vsKws = extractKeywords(`${bestMatch.description} ${bestMatch.value}`).map(k => k.toLowerCase());
      const shared = reqKws.filter(k => vsKws.includes(k));

      // Turunkan threshold kalau ada minimal 1 keyword share
      if (shared.length >= 1) threshold = 0.25;
      if (shared.length >= 2) threshold = 0.20;
      // Kalau critical & ada share, turunkan lebih agresif
      if (reqCritical && shared.length >= 1) threshold = 0.15;

      console.log(`📊 Req "${reqText.substring(0,40)}" — score: ${bestScore.toFixed(2)}, shared: [${shared.join(', ')}], threshold: ${threshold}`);
    }

    let status, gap, severity, confidence, bonus;

    if (bestScore < threshold) {
      status = 'NOT_OFFERED';
      severity = reqCritical ? 'CRITICAL' : (req.require_status === 'YES' ? 'MEDIUM' : 'LOW');
      gap = reqCritical
        ? '⚠️ Requirement CRITICAL tidak disebut vendor'
        : 'Tidak ditemukan di spec vendor';
      confidence = 0.9;
      bonus = false;
      // ⭐ Reset bestMatch supaya tidak misleading
      bestMatch = null;
    } else {
      usedVendorIdx.add(bestIdx);
      const vendNumeric = parseNumeric(bestMatch.value);

      if (reqNumeric && vendNumeric) {
        const cmp = compareNumeric(reqNumeric, vendNumeric);
        status = cmp.status;
        gap = cmp.gap;
        bonus = cmp.bonus;
        severity = cmp.status === 'MISMATCH' ? 'HIGH'
                 : cmp.status === 'PARTIAL' ? 'MEDIUM'
                 : cmp.status === 'MATCH' ? 'LOW' : 'MEDIUM';
      } else {
        if (bestScore > 0.70) { status = 'MATCH'; severity = 'LOW'; }
        else if (bestScore > 0.50) { status = 'PARTIAL'; severity = 'MEDIUM'; }
        else { status = 'PARTIAL'; severity = 'MEDIUM'; }
        gap = `Kemiripan teks: ${Math.round(bestScore * 100)}%`;
        bonus = false;
      }
      confidence = bestScore;
    }

    // Override: NOT_OFFERED tapi require = NO = OK
    if (status === 'NOT_OFFERED' && req.require_status === 'NO') {
      severity = 'LOW';
      gap = 'Tidak diminta (opsional)';
    }

    results.push({
      no_req: req.no,
      requirement: reqText,
      require_status: req.require_status,
      is_critical: reqCritical,
      vendor_spec: bestMatch ? `${bestMatch.description} = ${bestMatch.value}` : null,
      vendor_value: bestMatch?.value || null,
      matched_idx: bestIdx,
      status,
      severity,
      gap,
      bonus,
      confidence: Math.round(confidence * 100) / 100,
      reasoning: buildReasoning(status, bestScore, reqText, bestMatch, severity)
    });
  }

  // ============ FASE 2: BONUS DISCOVERY ============
  const bonusFeatures = [];
  for (let i = 0; i < vendorSpecs.length; i++) {
    if (usedVendorIdx.has(i)) continue;
    const vs = vendorSpecs[i];
    bonusFeatures.push({
      no_vendor: vs.no,
      description: vs.description,
      value: vs.value,
      ...classifyBonusFeature(vs)
    });
  }

  // ============ FASE 3: STRATEGIC SUMMARY ============
  const matched = results.filter(r => r.status === 'MATCH').length;
  const failed = results.filter(r => r.status === 'MISMATCH').length;
  const partial = results.filter(r => r.status === 'PARTIAL').length;
  const notOffered = results.filter(r => r.status === 'NOT_OFFERED').length;
  const criticals = results.filter(r => r.severity === 'CRITICAL').length;

  const total = requirements.length;
  const matchRate = total > 0 ? matched / total : 0;

  const baseScore = matchRate * 10;
  const bonusScore = Math.min(bonusFeatures.filter(b => b.category === 'Selling Point').length * 0.3, 2);
  const penalty = criticals * 2.5 + failed * 1.5 + partial * 0.5;
  const overallScore = Math.max(0, Math.min(10, baseScore + bonusScore - penalty));

  let recommendation;
  if (criticals > 0 || overallScore < 5) recommendation = 'REJECTED';
  else if (failed > 0 || partial > 0 || overallScore < 7.5) recommendation = 'ALTERNATIVE';
  else recommendation = 'RECOMMENDED';

  return {
    matching: {
      total_required: total,
      matched, failed, partial, not_offered: notOffered,
      match_rate: Math.round(matchRate * 1000) / 1000,
      details: results
    },
    bonus_features: bonusFeatures,
    strategic_summary: {
      overall_score: Math.round(overallScore * 10) / 10,
      recommendation,
      critical_count: criticals,
      competitive_advantages: bonusFeatures
        .filter(b => b.category === 'Selling Point')
        .slice(0, 5)
        .map(b => b.description),
      marketing_tips: buildMarketingTips(bonusFeatures, matchRate),
      risks: buildRisks(results, bonusFeatures)
    }
  };
}

// ============================================================
// HELPER: REASONING
// ============================================================
function buildReasoning(status, score, reqText, vendorSpec, severity) {
  const pct = Math.round(score * 100);
  if (status === 'MATCH') return `Nilai vendor memenuhi requirement (kemiripan ${pct}%)`;
  if (status === 'PARTIAL') return `Vendor punya fitur terkait tapi tidak penuh (${pct}%)`;
  if (status === 'MISMATCH') return `Vendor punya fitur tapi nilai di bawah requirement`;
  if (status === 'NOT_OFFERED') {
    return severity === 'CRITICAL'
      ? `⚠️ Requirement CRITICAL tidak disebut vendor — wajib klarifikasi`
      : `Tidak ada padanan di spec vendor`;
  }
  if (status === 'UNIT_MISMATCH') return `Satuan berbeda, perlu konversi manual`;
  return '';
}

// ============================================================
// HELPER: KLASIFIKASI BONUS
// ============================================================
function classifyBonusFeature(vs) {
  const text = `${vs.description} ${vs.value}`.toLowerCase();

  let domain = 'general';
  if (/safety|alarm|protect|occlu|fail|emerg|shield|warning/i.test(text)) domain = 'safety';
  else if (/display|screen|touch|ui|interface|voice|language|led|lcd|brightness/i.test(text)) domain = 'ux';
  else if (/wifi|bluetooth|rs-232|rs232|usb|nurse call|connect|hl7|ethernet|lan|barcode|rfid|nfc/i.test(text)) domain = 'integration';
  else if (/iec|iso|nia|nie|kemenkes|certif|standard|complian|fda|ce mark|regalkes/i.test(text)) domain = 'compliance';
  else if (/flow|rate|pressure|kvo|bolus|speed|perform|accuracy|precision|response/i.test(text)) domain = 'performance';
  else if (/weight|dimension|size|portable|compact|ipx|ip rating|material|housing/i.test(text)) domain = 'physical';
  else if (/battery|power|voltage|current|charging|volt|watt|ampere/i.test(text)) domain = 'power';

  let category = 'Standard';
  let value_level = 'LOW';
  let reason = 'Fitur tambahan';

  const sellingIndicators = [
    /anti-bolus|wireless.*charg|drug.*librar|nurse.*call|connect.*wifi|touchscreen|touch screen|multiparameter/i,
    /auto.*detect|smart.*system|intellig|ai[ -]|machine learning|adaptive/i,
    /ipx[4-9]|ip6[5-9]|waterproof|splash.*proof|dust.*proof/i,
    /7.*inch|10.*inch|12.*inch|15.*inch|color.*display|multi.*parameter/i,
    /hl7|emr|ehr|his[ -]|hospital.*system|pacs|lis\b/i,
    /barcode|rfid|nfc|wireless.*monitor|telemetry/i,
    /dual.*channel|multi.*channel|2.*channel|4.*channel|8.*channel/i,
    /auto.*calibrat|self.*calibrat|auto.*test/i,
    /remote.*monitor|central.*monitor|cloud/i,
    /interoperab|integrat.*system/i,
  ];

  if (sellingIndicators.some(re => re.test(text))) {
    category = 'Selling Point';
    value_level = 'HIGH';
    reason = 'Fitur premium, jarang dimiliki kompetitor';
  } else if (/log|record|histor|data.*track|audit|trace|timestamp|event/i.test(text)) {
    category = 'Value Add';
    value_level = 'MEDIUM';
    reason = 'Berguna untuk audit & compliance';
  } else if (/multi|config|selectable|adjustable|customiz|programmable|flexible/i.test(text)) {
    category = 'Value Add';
    value_level = 'MEDIUM';
    reason = 'Fitur fleksibel untuk berbagai kebutuhan';
  } else if (/weight|dimension|operating.*temp|humidity|pole|mount|voltage|input|material|housing/i.test(text)) {
    category = 'Standard';
    value_level = 'LOW';
    reason = 'Fitur umum industri';
  }

  return { category, value_level, domain, reason };
}

// ============================================================
// HELPER: RISKS & TIPS
// ============================================================
function buildRisks(results, bonuses) {
  const risks = [];
  const criticals = results.filter(r => r.severity === 'CRITICAL');
  const fails = results.filter(r => r.status === 'MISMATCH');
  const partials = results.filter(r => r.status === 'PARTIAL');
  const notOffered = results.filter(r => r.status === 'NOT_OFFERED' && r.require_status === 'YES');
  const sp = bonuses.filter(b => b.category === 'Selling Point').length;

  if (criticals.length) risks.push(`${criticals.length} requirement CRITICAL tidak disebut vendor — wajib klarifikasi`);
  if (fails.length) risks.push(`${fails.length} requirement tidak memenuhi — butuh negosiasi ulang`);
  if (partials.length) risks.push(`${partials.length} requirement partial — verifikasi dengan vendor`);
  if (notOffered.length) risks.push(`${notOffered.length} requirement tidak ada padanannya di spec vendor`);
  if (sp > 5) risks.push('Vendor over-spec — kemungkinan harga lebih tinggi dari perlu');
  if (sp < 2 && bonuses.length > 3) risks.push('Vendor tidak punya keunggulan kompetitif signifikan');

  return risks;
}

function buildMarketingTips(bonuses, matchRate) {
  const sp = bonuses.filter(b => b.category === 'Selling Point');
  if (sp.length === 0) return 'Vendor tidak punya fitur unggulan signifikan untuk dipromosikan.';
  const tips = [];
  if (sp.length >= 3) tips.push(`Vendor punya ${sp.length} fitur unggulan — bisa dijadikan nilai jual premium`);
  if (sp.some(b => b.domain === 'safety')) tips.push('Fitur safety unggul cocok untuk segmen ICU/OK');
  if (sp.some(b => b.domain === 'integration')) tips.push('Fitur integrasi (HIS/EMR) cocok untuk RSUD Tipe A/B');
  if (sp.some(b => b.domain === 'ux')) tips.push('UI modern memudahkan training perawat');
  if (sp.some(b => b.domain === 'power')) tips.push('Fitur power/battery unggul cocok untuk mobilitas tinggi');
  if (matchRate >= 0.9) tips.push('Match rate tinggi — bisa nego harga agresif');
  return tips.join('. ') + '.';
}

// ============================================================
// EXPORT
// ============================================================
window.RuleAnalyzer = {
  analyzeMatching,
  parseMarketingCSV,
  parseVendorCSV,
  parseNumeric,
  compareNumeric,
  isCritical,
  stripBOM,
  detectSeparator,
  _normalize: normalizeText,
  _expand: expandSynonyms,
  _similarity: combinedSimilarity,
  _synonyms: SYNONYMS,
  _criticalKeywords: CRITICAL_KEYWORDS,
  _stopwords: STOPWORDS,
};

console.log(`✅ RuleAnalyzer v2.1 loaded — ${Object.keys(SYNONYMS).length} sinonim, ${CRITICAL_KEYWORDS.length} critical keywords`);