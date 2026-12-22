import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://vwhqesnfmbkstivudyne.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_bt6cOCXJPNB0tzdIM9V9PQ_1S2VospR';
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

function jsonResponse(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status: status,
    headers: { 'Content-Type': 'application/json' }
  });
}

function formatDate(date = new Date()) {
  return date.toLocaleDateString('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  }).replace(/\//g, '-');
}

function formatTime(date = new Date()) {
  return date.toLocaleTimeString('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
}

// Handler GET
export async function handleGet(req) {
  const url = new URL(req.url);
  const action = url.searchParams.get('action') || '';

  if (action === 'getRequestService') {
    return await getRequestService();
  }
  if (action === 'getMasterProducts') {
    return await getMasterProducts();
  }
  if (action === 'getMasterCustomers') {
    return await getMasterCustomers();
  }

  return jsonResponse({ success: true, message: 'REQUEST API ACTIVE' });
}

// Handler POST
export async function handlePost(req) {
  try {
    let data = {};
    try {
      data = await req.json();
    } catch (err) {
      const formData = await req.formData();
      data = Object.fromEntries(formData.entries());
    }

    const action = data.action || '';

    if (action === 'saveRequest') {
      return await saveRequest(data);
    }
    if (action === 'lockRequest') {
      return await lockRequest(data);
    }
    if (action === 'confirmRequest') {
      return await confirmRequest(data);
    }

    return jsonResponse({ success: false, error: 'Invalid action' });
  } catch (err) {
    return jsonResponse({ success: false, error: err.toString() });
  }
}

// Ambil Master Products
async function getMasterProducts() {
  try {
    const { data, error } = await supabase
      .from('master_product')
      .select('product_name, model')
      .order('product_name', { ascending: true });

    if (error) throw error;
    return jsonResponse({ success: true, data: data || [] });
  } catch (err) {
    return jsonResponse({ success: false, error: err.message });
  }
}

// Ambil Master Customers
async function getMasterCustomers() {
  try {
    const { data, error } = await supabase
      .from('master_customer')
      .select('customer_name, pic, phone, email')
      .order('customer_name', { ascending: true });

    if (error) throw error;
    return jsonResponse({ success: true, data: data || [] });
  } catch (err) {
    return jsonResponse({ success: false, error: err.message });
  }
}

function getServiceRequestCategory(division) {
  const value = String(division || '').toLowerCase();
  return value.includes('produksi') || value.includes('production') ? 'PRD' : 'CST';
}

async function generateRequestId(division, date = new Date()) {
  const prefix = `SRV ${date.getFullYear()}/${getServiceRequestCategory(division)}/`;
  const { data, error } = await supabase
    .from('request')
    .select('request_id')
    .like('request_id', `${prefix}%`)
    .order('request_id', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;

  const match = String(data?.request_id || '').match(/\/(\d+)$/);
  const lastNumber = match ? Number(match[1]) : 0;
  return `${prefix}${String(lastNumber + 1).padStart(5, '0')}`;
}

// Simpan Request Baru
async function saveRequest(data) {
  try {
    const now = new Date();
    const requestId = await generateRequestId(data.divisi, now);

    const insertData = {
      request_id: requestId,
      tanggal_request: formatDate(now),
      jam_request: formatTime(now),
      nama_alat: data.nama_alat || '',
      tipe: data.tipe || '',
      serial_number: data.serial_number || '',
      kerusakan: data.kerusakan || '',
      instansi: data.instansi || '',
      divisi: data.divisi || '',
      nama_pemohon: data.nama_pemohon || '',
      tlp: data.tlp || '',
      email: data.email || '',
      prioritas: data.prioritas || 'NORMAL',
      status: 'REQUEST'
    };

    const { error } = await supabase.from('request').insert([insertData]);
    if (error) throw error;

    return jsonResponse({
      success: true,
      request_id: requestId,
      message: 'Request berhasil disimpan'
    });
  } catch (err) {
    return jsonResponse({ success: false, error: err.message || err.toString() });
  }
}

// Ambil Daftar Request Service
async function getRequestService() {
  try {
    const { data, error } = await supabase
      .from('request')
      .select('*')
      .order('id', { ascending: true });

    if (error) throw error;
    return jsonResponse({ success: true, data: data || [] });
  } catch (err) {
    return jsonResponse({ success: false, error: err.message });
  }
}

// Confirm Request
async function confirmRequest(data) {
  try {
    const reqId = String(data.request_id || '').trim();

    const { error } = await supabase
      .from('request')
      .update({ status: 'TERKONFIRMASI' })
      .eq('request_id', reqId);

    if (error) throw error;
    return jsonResponse({ success: true, message: 'Request berhasil dikonfirmasi' });
  } catch (err) {
    return jsonResponse({ success: false, error: err.message });
  }
}

// Lock Request
async function lockRequest(data) {
  try {
    const reqId = String(data.request_id || '').trim();

    const { data: existing, error: findErr } = await supabase
      .from('request')
      .select('status')
      .eq('request_id', reqId)
      .single();

    if (findErr || !existing) {
      return jsonResponse({ success: false, error: 'Request ID tidak ditemukan' });
    }

    if (existing.status !== 'REQUEST') {
      return jsonResponse({ success: false, error: 'Request sudah diproses' });
    }

    const { error: updateErr } = await supabase
      .from('request')
      .update({ status: 'TERKONFIRMASI' })
      .eq('request_id', reqId);

    if (updateErr) throw updateErr;
    return jsonResponse({ success: true, message: 'Request locked' });
  } catch (err) {
    return jsonResponse({ success: false, error: err.message });
  }
}