const TRACEABILITY_SUPABASE_URL = 'https://vwhqesnfmbkstivudyne.supabase.co';
const TRACEABILITY_SUPABASE_KEY = 'sb_publishable_bt6cOCXJPNB0tzdIM9V9PQ_1S2VospR';
const traceabilityDb = window.supabase.createClient(TRACEABILITY_SUPABASE_URL, TRACEABILITY_SUPABASE_KEY);

let traceabilityUser = {};
let matchingUnits = [];
let cameraStream = null;
let scanFrame = 0;
let barcodeDetector = null;
let html5QrScanner = null;
let scanCandidatePending = false;

const byId = id => document.getElementById(id);
const escapeText = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));
const showSearchMessage = (message = '', type = 'info') => {
  byId('searchMessage').innerHTML = message ? `<div class="notice ${type}">${message}</div>` : '';
};
const hasValue = value => value !== null && value !== undefined && String(value).trim() !== '';
const present = value => hasValue(value) ? escapeText(value) : '<span style="color:#64748B;">Belum tercatat</span>';

function formatDate(value, withTime = false) {
  if (!hasValue(value)) return '';
  const raw = String(value);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(`${raw}T12:00:00`) : new Date(raw);
  if (Number.isNaN(date.getTime())) return escapeText(raw);
  return new Intl.DateTimeFormat('id-ID', withTime
    ? { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }
    : { day: '2-digit', month: 'long', year: 'numeric' }).format(date);
}

function checkProductionAccess() {
  try {
    traceabilityUser = JSON.parse(localStorage.getItem('currentUser') || '{}');
  } catch (error) {
    console.error('[Traceability] Gagal membaca sesi pengguna:', error);
    traceabilityUser = {};
  }
  const permission = (traceabilityUser.permissions || []).find(item => item.menu === 'production');
  const level = String(permission?.access || '').toUpperCase();
  byId('userDisplay').textContent = traceabilityUser.full_name || traceabilityUser.username || 'Guest';
  if (!traceabilityUser.user_id || !level || level === 'NONE') {
    document.querySelector('.page').innerHTML = `
      <section class="card" style="max-width:540px;margin:12vh auto;text-align:center;">
        <div class="card-body">
          <h1 style="color:#FCA5A5;">Akses ditolak</h1>
          <p>Akun ini tidak memiliki izin untuk membuka Riwayat &amp; Traceability Unit.</p>
          <a class="back" href="Mainmenu.html"><i class="fas fa-arrow-left"></i> Kembali ke menu utama</a>
        </div>
      </section>`;
    return false;
  }
  return true;
}

function getValue(row, candidates) {
  if (!row) return '';
  for (const key of candidates) {
    if (hasValue(row[key])) return row[key];
  }
  const normalized = Object.keys(row).reduce((map, key) => {
    map[key.toLowerCase()] = row[key];
    return map;
  }, {});
  for (const key of candidates) {
    if (hasValue(normalized[key.toLowerCase()])) return normalized[key.toLowerCase()];
  }
  return '';
}

function hasReportData(value) {
  if (Array.isArray(value)) return value.length > 0;
  if (value && typeof value === 'object') return Object.keys(value).length > 0;
  return hasValue(value);
}

function getFirStageOperator(fir, stageNumber) {
  let stageData = fir?.stage_data || fir?.STAGE_DATA;
  if (typeof stageData === 'string') {
    try {
      stageData = JSON.parse(stageData);
    } catch (error) {
      console.warn('[Traceability] Format stage_data FIR tidak valid:', error);
      return '';
    }
  }
  const stages = stageData?.stages || stageData?.STAGES;
  const stage = stages?.[stageNumber] || stages?.[String(stageNumber)];
  return getValue(stage, ['operator']);
}

async function findUnits(rawSerial) {
  const serial = rawSerial.trim();
  if (!serial) throw new Error('Masukkan nomor seri atau scan barcode terlebih dahulu.');
  const exactPattern = serial.replace(/[\\%_]/g, character => `\\${character}`);
  const columns = ['sn_pabrikan', 'sn_produksi', 'sn_customer', 'sn_id'];
  const results = await Promise.all(columns.map(column =>
    traceabilityDb.from('production_serial_number').select('*').ilike(column, exactPattern)
  ));
  for (const result of results) {
    if (result.error) throw result.error;
  }
  const unique = new Map();
  results.forEach(result => (result.data || []).forEach(unit => unique.set(String(unit.sn_id), unit)));
  return Array.from(unique.values());
}

async function searchUnit() {
  const button = byId('searchButton');
  const term = byId('serialInput').value;
  button.disabled = true;
  byId('historyResult').innerHTML = '';
  byId('unitChoices').innerHTML = '';
  showSearchMessage('<i class="fas fa-spinner fa-spin"></i> Mencari unit...');
  try {
    matchingUnits = await findUnits(term);
    if (matchingUnits.length === 0) {
      showSearchMessage(`SN <strong>${escapeText(term.trim())}</strong> tidak ditemukan pada data produksi.`, 'warning');
      return;
    }
    showSearchMessage('');
    if (matchingUnits.length === 1) {
      await renderUnitHistory(matchingUnits[0]);
      return;
    }
    byId('unitChoices').innerHTML = matchingUnits.map((unit, index) => `
      <button type="button" onclick="selectMatchingUnit(${index})">
        <i class="fas fa-cube"></i>
        <span>${escapeText(unit.product_name || unit.model || 'Unit produksi')} · Pabrikan: ${escapeText(unit.sn_pabrikan || '-')} · Produksi: ${escapeText(unit.sn_produksi || '-')} · Customer: ${escapeText(unit.sn_customer || '-')}</span>
      </button>`).join('');
    showSearchMessage('Nomor seri ditemukan pada beberapa unit. Pilih unit yang sesuai.', 'warning');
  } catch (error) {
    console.error('[Traceability] Pencarian unit gagal:', error);
    showSearchMessage(`Gagal mencari data unit: ${escapeText(error.message || error)}`, 'error');
  } finally {
    button.disabled = false;
  }
}

window.selectMatchingUnit = index => {
  const unit = matchingUnits[index];
  if (unit) renderUnitHistory(unit).catch(error => {
    console.error('[Traceability] Gagal memuat riwayat unit:', error);
    showSearchMessage(`Gagal memuat riwayat: ${escapeText(error.message || error)}`, 'error');
  });
  byId('unitChoices').innerHTML = '';
};

function makeDatum(label, value, source = '') {
  return `<div class="datum"><div class="label">${escapeText(label)}</div><div class="value">${value}</div>${source ? `<div class="source">${escapeText(source)}</div>` : ''}</div>`;
}

function makeTable(headers, rows, emptyMessage) {
  if (!rows.length) return `<div class="empty">${escapeText(emptyMessage)}</div>`;
  return `<div class="table-wrap"><table><thead><tr>${headers.map(header => `<th>${escapeText(header)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
}

function makeServiceRows(requests, services, actions, parts) {
  if (!requests.length) return [];
  return requests.map(request => {
    const service = services.find(row => String(row.request_id || '') === String(request.request_id || ''));
    const noService = service?.no_service || '';
    const relatedActions = actions.filter(row => row.no_service === noService);
    const relatedParts = parts.filter(row => row.reference_no === noService);
    const partSummary = relatedParts.length
      ? relatedParts.map(row => `${row.item_name || row.item_code || 'Part'} × ${row.qty_out || 0} ${row.unit || ''}`).join('; ')
      : 'Tidak ada catatan pengeluaran part';
    const requestInfo = [request.kerusakan, ...relatedActions.map(action => action.hasil || action.deskripsi)]
      .filter(hasValue).map(escapeText).join('<br>') || '-';
    const requestLabel = String(request.request_id || '').startsWith('SERVICE:')
      ? 'Service langsung'
      : request.request_id || '-';
    return `<tr>
      <td>${formatDate(request.tanggal_request)}<br>${escapeText(requestLabel)}</td>
      <td>${escapeText(noService || 'Request belum menjadi service')}<br>${escapeText(service?.status || request.status || '-')}</td>
      <td>${escapeText(service?.teknisi || request.nama_pemohon || '-')}</td>
      <td>${requestInfo}</td>
      <td>${escapeText(partSummary)}</td>
    </tr>`;
  });
}

async function renderUnitHistory(unit) {
  const container = byId('historyResult');
  container.innerHTML = '<section class="card"><div class="card-body empty"><i class="fas fa-spinner fa-spin"></i> Memuat riwayat unit...</div></section>';

  const reqId = String(unit.req_id || '');
  const serialValues = [...new Set([unit.sn_pabrikan, unit.sn_produksi, unit.sn_customer, unit.sn_id]
    .filter(hasValue).map(value => String(value).trim()))];
  const [
    requestResult, orderResult, prpResult, settingResult, firResult, finishGoodResult,
    estimationResult, serviceSerialRequestResult, serviceProductionRequestResult, directServiceResult
  ] = await Promise.all([
    traceabilityDb.from('production_request').select('*').eq('req_id', reqId).maybeSingle(),
    traceabilityDb.from('production_order').select('*').eq('req_id', reqId).order('created_at', { ascending: false }),
    traceabilityDb.from('production_prp').select('*').eq('req_id', reqId).order('created_date', { ascending: false }),
    traceabilityDb.from('production_unit_setting').select('*').eq('sn_id', String(unit.sn_id)).maybeSingle(),
    traceabilityDb.from('production_fir').select('*').eq('sn_id', String(unit.sn_id)).order('test_date', { ascending: false }),
    traceabilityDb.from('production_finish_good').select('*').eq('sn_id', String(unit.sn_id)).order('created_at', { ascending: false }),
    traceabilityDb.from('production_estimation').select('*').eq('req_id', reqId).maybeSingle(),
    serialValues.length
      ? traceabilityDb.from('request').select('*').in('serial_number', serialValues).order('tanggal_request', { ascending: false })
      : Promise.resolve({ data: [], error: null }),
    serialValues.length
      ? traceabilityDb.from('request').select('*').in('instansi', serialValues).order('tanggal_request', { ascending: false })
      : Promise.resolve({ data: [], error: null }),
    serialValues.length
      ? traceabilityDb.from('service').select('*').in('sn', serialValues).order('tanggal', { ascending: false })
      : Promise.resolve({ data: [], error: null })
  ]);
  const results = [
    requestResult, orderResult, prpResult, settingResult, firResult, finishGoodResult,
    estimationResult, serviceSerialRequestResult, serviceProductionRequestResult, directServiceResult
  ];
  const failed = results.find(result => result.error);
  if (failed) throw failed.error;

  const request = requestResult.data || {};
  const orders = orderResult.data || [];
  const prps = prpResult.data || [];
  const setting = settingResult.data || {};
  const firs = firResult.data || [];
  const finishGoods = finishGoodResult.data || [];
  const estimate = estimationResult.data || {};
  const requestMap = new Map();
  [...(serviceSerialRequestResult.data || []), ...(serviceProductionRequestResult.data || [])]
    .forEach(row => {
      const key = String(row.request_id || row.id || '');
      if (key) requestMap.set(key, row);
    });
  const serviceRequests = Array.from(requestMap.values());
  const orderPrpIds = new Set(orders.map(order => String(order.prp_id || '')).filter(Boolean));
  const relevantPrps = prps.filter(prp => orderPrpIds.has(String(prp.prp_id)));
  const arrivalPrps = relevantPrps.length ? relevantPrps : prps;
  const arrivalDates = arrivalPrps.map(prp => prp.arrival_date).filter(hasValue);
  const matchedFir = firs.find(fir => hasReportData(fir.electrical_safety)) || firs[0] || {};
  const isElectricalSafetyLogged = firs.some(fir => hasReportData(fir.electrical_safety));
  const kinerjaFir = firs.find(fir => hasValue(getFirStageOperator(fir, 3))) || {};
  const kinerjaOperator = getFirStageOperator(kinerjaFir, 3);

  let services = [];
  let actions = [];
  let parts = [];
  const requestIds = serviceRequests.map(row => row.request_id).filter(hasValue);
  if (requestIds.length) {
    const serviceResult = await traceabilityDb.from('service').select('*').in('request_id', requestIds);
    if (serviceResult.error) throw serviceResult.error;
    services = serviceResult.data || [];
  }

  const serviceMap = new Map();
  [...services, ...(directServiceResult.data || [])].forEach(service => {
    const key = String(service.no_service || service.id || service.request_id || '');
    if (key) serviceMap.set(key, service);
  });
  services = Array.from(serviceMap.values());

  const linkedRequestIds = new Set(serviceRequests.map(row => String(row.request_id || '')).filter(Boolean));
  services.forEach(service => {
    if (service.request_id && linkedRequestIds.has(String(service.request_id))) return;
    const syntheticRequestId = String(service.request_id || `SERVICE:${service.no_service || service.id}`);
    serviceRequests.push({
      request_id: syntheticRequestId,
      tanggal_request: service.tanggal || service.created_at,
      serial_number: service.sn,
      kerusakan: service.keluhan,
      nama_pemohon: service.customer,
      status: service.status
    });
    service.request_id = syntheticRequestId;
    linkedRequestIds.add(syntheticRequestId);
  });

  const serviceNos = [...new Set(services.map(row => row.no_service).filter(hasValue).map(String))];
  if (serviceNos.length) {
    const [actionResult, partResult] = await Promise.all([
      traceabilityDb.from('service_action').select('*').in('no_service', serviceNos),
      traceabilityDb.from('inventory_out').select('*').in('reference_no', serviceNos).eq('destination_type', 'Service')
    ]);
    if (actionResult.error) throw actionResult.error;
    if (partResult.error) throw partResult.error;
    actions = actionResult.data || [];
    parts = partResult.data || [];
  }

  const finishingOperator = getValue(unit, ['finishing_by', 'finished_by', 'operator_finishing']) ||
    getValue(setting, ['finishing_by', 'finished_by', 'operator_finishing']);
  const batchFinishing = estimate.operator_finishing;
  const serviceRows = makeServiceRows(serviceRequests, services, actions, parts);
  const orderRows = orders.map(order => `<tr><td>${escapeText(order.order_number || '-')}</td><td>${escapeText(order.po_number || '-')}</td><td>${escapeText(order.qty_production || '-')}</td><td>${formatDate(order.production_date)}</td></tr>`);
  const fg = finishGoods[0] || {};
  const fgStatus = fg.status
    ? `${escapeText(fg.status)}${fg.qc_confirmed_at ? ` · ${formatDate(fg.qc_confirmed_at, true)}` : ''}`
    : 'Belum tercatat di Finish Good';
  const qcOperator = setting.infusion_pump_postproduction_qc_checked_by || setting.factory_qc_checked_by || '';
  const settingOperator = setting.infusion_pump_checked_by || setting.performed_by || '';
  const esaOperator = isElectricalSafetyLogged ? (matchedFir.prepared_by || matchedFir.checked_by || '') : '';
  const kinerjaSource = kinerjaOperator
    ? `QC Execution · FIR${kinerjaFir.fir_number ? ` ${kinerjaFir.fir_number}` : ''}${kinerjaFir.test_date ? ` · ${formatDate(kinerjaFir.test_date)}` : ''}`
    : '';
  const sourceForStageOperator = (specific, batch, stage) => specific
    ? `${stage} · tercatat pada data unit`
    : batch ? `${stage} · operator batch/estimasi, bukan catatan aktual unit` : '';

  container.innerHTML = `
    <section class="card">
      <div class="card-body">
        <div class="unit-heading">
          <div>
            <h2>${escapeText(request.product_name || unit.product_name || 'Unit Produksi')} ${request.model ? `· ${escapeText(request.model)}` : ''}</h2>
            <p>Request: ${escapeText(reqId || '-')} · Unit: ${escapeText(unit.unit_no || '-')}</p>
          </div>
          <span class="pill"><i class="fas fa-circle"></i> ${fg.status ? `Finish Good: ${escapeText(fg.status)}` : 'Riwayat Produksi'}</span>
        </div>
      </div>
    </section>
    <section class="card">
      <div class="card-title"><i class="fas fa-id-card"></i> Identitas &amp; dokumen</div>
      <div class="card-body">
        <div class="grid">
          ${makeDatum('SN Pabrikan', present(unit.sn_pabrikan))}
          ${makeDatum('SN Produksi', present(unit.sn_produksi))}
          ${makeDatum('Selesai produksi', present(formatDate(unit.end_prod_time, true)), 'Waktu selesai perakitan dari timer produksi')}
          ${makeDatum('NO PO', orders.length ? escapeText(orders.map(order => order.po_number || '-').join(', ')) : '<span style="color:#64748B;">Belum tercatat</span>')}
          ${makeDatum('Kedatangan barang', arrivalDates.length ? escapeText([...new Set(arrivalDates.map(date => formatDate(date)))].join(', ')) : '<span style="color:#64748B;">Tanggal kedatangan belum tercatat</span>', arrivalDates.length ? 'Tanggal dari dokumen PRP terkait perintah produksi' : '')}
          ${makeDatum('Status Finish Good', fgStatus)}
        </div>
        <h3 class="section-heading">Perintah produksi / PO</h3>
        ${makeTable(['No. Perintah', 'No. PO', 'Qty', 'Tanggal produksi'], orderRows, 'Tidak ada perintah produksi yang terhubung ke unit ini.')}
      </div>
    </section>
    <section class="card">
      <div class="card-title"><i class="fas fa-people-carry"></i> Catatan proses &amp; petugas</div>
      <div class="card-body">
        <div class="grid">
          ${makeDatum('Perakit', present(unit.assembler_name))}
          ${makeDatum('Setting', present(settingOperator))}
          ${makeDatum('QC pasca perakitan', present(qcOperator))}
          ${makeDatum('Uji ESA', present(esaOperator), isElectricalSafetyLogged ? `Petugas FIR · ${formatDate(matchedFir.test_date)}` : '')}
          ${makeDatum('KINERJA UNIT', present(kinerjaOperator), kinerjaSource)}
          ${makeDatum('Finishing', present(finishingOperator || batchFinishing), sourceForStageOperator(finishingOperator, batchFinishing, 'Operator finishing'))}
        </div>
        <div class="notice info">Operator KINERJA UNIT diambil dari Operator Tahap 3 pada QC Execution · FIR. Petugas ESA ditampilkan dari FIR yang memiliki catatan <em>electrical safety</em>. Nama finishing dari estimasi batch diberi penanda bila belum ada catatan aktual per unit.</div>
      </div>
    </section>
    <section class="card">
      <div class="card-title"><i class="fas fa-wrench"></i> Riwayat service selama produksi</div>
      <div class="card-body">
        ${makeTable(['Tanggal / Request', 'No. Service / Status', 'Teknisi / Pemohon', 'Keluhan / Tindakan', 'Part keluar'], serviceRows, 'Tidak ada riwayat service yang tercatat untuk unit ini.')}
        ${serviceRequests.length && serviceRows.every(row => row.includes('Tidak ada catatan pengeluaran part'))
          ? '<div class="notice warning">Request service ditemukan, tetapi tidak ada pengeluaran part service yang tercatat untuk nomor service terkait.</div>' : ''}
      </div>
    </section>`;
}

async function startScanner() {
  const modal = byId('scannerModal');
  const video = byId('scannerVideo');
  const message = byId('scannerMessage');
  const reader = byId('scannerReader');
  scanCandidatePending = false;
  byId('scanCandidate').style.display = 'none';
  modal.style.display = 'flex';
  if (window.Html5Qrcode) {
    try {
      video.style.display = 'none';
      reader.style.display = 'block';
      const formatNames = ['CODE_128', 'CODE_39', 'CODE_93', 'CODABAR', 'EAN_13', 'EAN_8', 'UPC_A', 'UPC_E', 'ITF', 'QR_CODE', 'DATA_MATRIX'];
      const formatMap = window.Html5QrcodeSupportedFormats || {};
      const formatsToSupport = formatNames.map(name => formatMap[name]).filter(format => Number.isInteger(format));
      html5QrScanner = new window.Html5Qrcode('scannerReader', {
        formatsToSupport: formatsToSupport.length ? formatsToSupport : undefined,
        useBarCodeDetectorIfSupported: true,
        verbose: false
      });
      message.textContent = 'Posisikan seluruh barcode mendatar di dalam bingkai.';
      await html5QrScanner.start(
        { facingMode: 'environment' },
        {
          fps: 12,
          qrbox: (viewfinderWidth, viewfinderHeight) => ({
            width: Math.floor(viewfinderWidth * 0.96),
            height: Math.min(180, Math.floor(viewfinderHeight * 0.45))
          }),
          videoConstraints: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 }
          }
        },
        decodedText => {
          showScanCandidate(decodedText);
        },
        () => {}
      );
      return;
    } catch (error) {
      console.error('[Traceability] Pemindai lintas-browser tidak dapat diakses:', error);
      if (html5QrScanner) {
        try {
          if (html5QrScanner.isScanning) await html5QrScanner.stop();
          await html5QrScanner.clear();
        } catch (stopError) {
          console.warn('[Traceability] Pemindai tidak dapat dibersihkan:', stopError);
        }
        html5QrScanner = null;
      }
      reader.style.display = 'none';
    }
  }
  if (!navigator.mediaDevices?.getUserMedia || !window.BarcodeDetector) {
    message.textContent = 'Browser ini belum mendukung pemindaian barcode kamera. Masukkan nomor seri secara manual.';
    return;
  }
  try {
    const formats = await window.BarcodeDetector.getSupportedFormats();
    barcodeDetector = new window.BarcodeDetector({ formats });
    cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    video.srcObject = cameraStream;
    video.style.display = 'block';
    await video.play();
    message.textContent = 'Kamera aktif. Posisikan barcode di dalam area kamera.';
    scanFrame = requestAnimationFrame(scanBarcodeFrame);
  } catch (error) {
    console.error('[Traceability] Kamera tidak dapat diakses:', error);
    message.textContent = `Kamera tidak dapat dibuka: ${error.message || error}. Pastikan izin kamera aktif atau input SN secara manual.`;
  }
}

async function scanBarcodeFrame() {
  const video = byId('scannerVideo');
  if (scanCandidatePending) return;
  if (!barcodeDetector || !cameraStream || video.readyState < 2) {
    scanFrame = requestAnimationFrame(scanBarcodeFrame);
    return;
  }
  try {
    const codes = await barcodeDetector.detect(video);
    if (codes.length && codes[0].rawValue) {
      showScanCandidate(codes[0].rawValue);
      return;
    }
  } catch (error) {
    console.error('[Traceability] Pemindaian barcode gagal:', error);
    byId('scannerMessage').textContent = `Gagal membaca barcode: ${error.message || error}`;
  }
  scanFrame = requestAnimationFrame(scanBarcodeFrame);
}

function showScanCandidate(value) {
  const scannedValue = String(value || '').trim();
  if (!scannedValue || scanCandidatePending) return;
  scanCandidatePending = true;
  byId('scanDetectedValue').textContent = scannedValue;
  byId('scanCandidate').style.display = 'block';
  byId('scannerMessage').textContent = 'Barcode terbaca. Periksa kembali nomor seri sebelum melanjutkan.';
}

function useScanCandidate() {
  const scannedValue = byId('scanDetectedValue').textContent.trim();
  if (!scannedValue) return;
  byId('serialInput').value = scannedValue;
  closeScanner().then(searchUnit);
}

function rescanBarcode() {
  closeScanner().then(startScanner);
}

async function closeScanner() {
  if (scanFrame) cancelAnimationFrame(scanFrame);
  scanFrame = 0;
  if (cameraStream) cameraStream.getTracks().forEach(track => track.stop());
  cameraStream = null;
  barcodeDetector = null;
  byId('scannerVideo').srcObject = null;
  byId('scannerVideo').style.display = 'block';
  byId('scannerReader').style.display = 'none';
  byId('scanCandidate').style.display = 'none';
  scanCandidatePending = false;
  if (html5QrScanner) {
    const scanner = html5QrScanner;
    html5QrScanner = null;
    try {
      if (scanner.isScanning) await scanner.stop();
    } catch (error) {
      console.error('[Traceability] Gagal menghentikan kamera scanner:', error);
    }
    try {
      await scanner.clear();
    } catch (error) {
      console.error('[Traceability] Gagal membersihkan scanner:', error);
    }
  }
  byId('scannerModal').style.display = 'none';
}

if (checkProductionAccess()) {
  byId('searchButton').addEventListener('click', searchUnit);
  byId('serialInput').addEventListener('keydown', event => {
    if (event.key === 'Enter') searchUnit();
  });
  byId('scanButton').addEventListener('click', startScanner);
  byId('closeScannerButton').addEventListener('click', closeScanner);
  byId('useScanButton').addEventListener('click', useScanCandidate);
  byId('rescanButton').addEventListener('click', rescanBarcode);
  byId('scannerModal').addEventListener('click', event => {
    if (event.target === byId('scannerModal')) closeScanner();
  });
}
