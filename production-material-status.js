function deriveProductionMaterialStatus(reqId, materialRequests) {
  const rows = (materialRequests || []).filter(row =>
    String(row.req_id || '').trim() === String(reqId).trim()
    && String(row.req_type || 'LV1').toUpperCase() !== 'LV2'
    && Number(row.qty_requested) > 0
  );
  if (rows.length === 0) return 'PENDING_CHECK';

  const rowStatuses = rows.map(row => {
    const status = String(row.status || 'PENDING').toUpperCase();
    const checked = Boolean(row.checked_at) || ['AVAILABLE', 'PARTIAL', 'SHORTAGE', 'APPROVED'].includes(status);
    if (!checked) return 'PENDING_CHECK';

    const required = Number(row.qty_requested);
    const available = row.qty_available === null || row.qty_available === undefined
      ? null
      : Number(row.qty_available);
    if (available !== null && Number.isFinite(available) && available >= 0) {
      if (available <= 0) return 'SHORTAGE';
      if (available < required) return 'PARTIAL';
      return 'AVAILABLE';
    }

    if (status === 'AVAILABLE' || status === 'APPROVED') return 'AVAILABLE';
    if (status === 'PARTIAL' || status === 'SHORTAGE') return status;
    return 'PENDING_CHECK';
  });

  if (rowStatuses.includes('SHORTAGE')) return 'SHORTAGE';
  if (rowStatuses.includes('PARTIAL')) return 'PARTIAL';
  if (rowStatuses.includes('PENDING_CHECK')) return 'PENDING_CHECK';
  return 'AVAILABLE';
}

function formatProductionMaterialStatus(status) {
  const labels = {
    PENDING_CHECK: 'MENUNGGU CEK MATERIAL',
    AVAILABLE: 'MATERIAL TERSEDIA',
    PARTIAL: 'MATERIAL TERSEDIA SEBAGIAN',
    SHORTAGE: 'MATERIAL KURANG'
  };
  const normalized = String(status || 'PENDING_CHECK').toUpperCase();
  return labels[normalized] || normalized;
}
