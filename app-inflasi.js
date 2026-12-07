// =====================================================
// KONFIGURASI SUPABASE - PROJECT DASHBOARD-IPH
// =====================================================
const SUPABASE_URL = "https://bxmfqxlhzqdcymttlmmg.supabase.co";
const SUPABASE_KEY = "sb_publishable_xhdkFhqQy7QsGDUdI_YK_w_GxabX1kn";
const SUPABASE_ANON_JWT = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJ4bWZxeGxoenFkY3ltdHRsbW1nIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY1NDg4OTgsImV4cCI6MjExMjEyNDg5OH0.HVmWvm-dsPn0wu1HCHZ274LKHuioFxZXaAoRbTteoJk";
const headers = { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_ANON_JWT}` };
const BPS_FUNCTION_URL = `${SUPABASE_URL}/functions/v1/bps-inflasi-preview`;

let chartInflasi = null;
let currentJenis = "yoy";
let cachedData = [];
const BULAN = ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];
const el = id => document.getElementById(id);
const num = v => v == null || v === "" ? "–" : Number(v).toFixed(2);
const monthName = date => BULAN[new Date(date + "T00:00:00").getMonth()];
const yearOf = date => Number(String(date).slice(0,4));
const monthOf = date => Number(String(date).slice(5,7));

function levelMatches(row, level) {
  if (level === "kota") return row.tingkat_wilayah === "kabupaten_kota" && /tegal/i.test(row.wilayah);
  return row.tingkat_wilayah === level;
}

async function loadTahun() {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/inflasi_bulanan?select=periode&order=periode.asc`, {headers});
  if (!res.ok) throw new Error("Gagal memuat daftar tahun (" + res.status + ")");
  const data = await res.json();
  const years = [...new Set(data.map(d => yearOf(d.periode)))].sort((a,b)=>a-b);
  el("filterTahun").innerHTML = '<option value="all">Semua Tahun</option>' +
    years.map(y => `<option value="${y}">${y}</option>`).join("");
  await loadData("all");
}

async function loadData(tahun) {
  let url = `${SUPABASE_URL}/rest/v1/inflasi_bulanan?select=*&order=periode.asc,wilayah.asc`;
  if (tahun !== "all") url += `&periode=gte.${tahun}-01-01&periode=lt.${Number(tahun)+1}-01-01`;
  const res = await fetch(url, {headers});
  if (!res.ok) throw new Error("Gagal memuat data inflasi (" + res.status + ")");
  cachedData = await res.json();
  renderRingkasan(); renderTable("nasional"); renderTable("provinsi"); renderTable("kota"); renderChart(); renderPerbandingan(); renderLaporan();
}

function latest(level) {
  const rows = cachedData.filter(d => levelMatches(d, level)).sort((a,b)=>a.periode.localeCompare(b.periode));
  return rows.at(-1) || null;
}
function renderRingkasan() {
  const map = [
    ["nasional", latest("nasional")],
    ["provinsi", latest("provinsi")],
    ["kota", latest("kota")]
  ];
  map.forEach(([prefix, row]) => {
    ["mtm","ytd","yoy"].forEach(key => {
      el(`${prefix}-${key}`).textContent = row ? num(row[`inflasi_${key}`]) + (row[`inflasi_${key}`] == null ? "" : "%") : "–";
    });
  });
}
function renderTable(level) {
  const tbody = level === "nasional" ? el("tbodyNasional") : level === "provinsi" ? el("tbodyProvinsi") : el("tbodyKota");
  const rows = cachedData.filter(d => levelMatches(d, level)).sort((a,b)=>a.periode.localeCompare(b.periode));
  if (!rows.length) { tbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted">Tidak ada data</td></tr>'; return; }
  tbody.innerHTML = rows.map(d => `<tr><td>${monthName(d.periode)} ${yearOf(d.periode)}</td><td>${num(d.inflasi_mtm)}</td><td>${num(d.inflasi_ytd)}</td><td>${num(d.inflasi_yoy)}</td></tr>`).join("");
}
function renderChart() {
  const periods = [...new Set(cachedData.map(d=>d.periode))].sort();
  const labels = periods.map(p=>monthName(p)+" "+yearOf(p));
  const series = (level) => periods.map(p => {
    const row = cachedData.find(d=>d.periode===p && levelMatches(d,level));
    return row ? row[`inflasi_${currentJenis}`] : null;
  });
  if (chartInflasi) chartInflasi.destroy();
  chartInflasi = new Chart(el("chartInflasi"), {
    type:"line",
    data:{labels,datasets:[
      {label:"Nasional",data:series("nasional"),borderWidth:2,tension:.3},
      {label:"Provinsi Jawa Tengah",data:series("provinsi"),borderWidth:2,tension:.3},
      {label:"Kota Tegal",data:series("kota"),borderWidth:2,tension:.3}
    ]},
    options:{responsive:true,maintainAspectRatio:false,interaction:{mode:"index",intersect:false},scales:{y:{ticks:{callback:v=>v+"%"}}}}
  });
}

function renderPerbandingan() {
  const tbody = el("tbodyPerbandingan");
  if (!tbody) return;
  const groups = [["Nasional","nasional"],["Jawa Tengah","provinsi"],["Kota Tegal","kota"]];
  tbody.innerHTML = groups.map(([name,level]) => {
    const row = latest(level);
    if (!row) return `<tr><td>${name}</td><td colspan="4" class="text-muted">Data belum tersedia</td></tr>`;
    return `<tr><td class="fw-semibold">${name}</td><td>${monthName(row.periode)} ${yearOf(row.periode)}</td><td>${num(row.inflasi_mtm)}%</td><td>${num(row.inflasi_ytd)}%</td><td>${num(row.inflasi_yoy)}%</td></tr>`;
  }).join("");
}
function renderLaporan() {
  const target = el("laporanRingkas");
  if (!target) return;
  const latestRows = [["Nasional",latest("nasional")],["Jawa Tengah",latest("provinsi")],["Kota Tegal",latest("kota")]];
  const lines = latestRows.map(([name,row]) => row
    ? `<li><strong>${name}</strong>: periode ${monthName(row.periode)} ${yearOf(row.periode)}; MtM ${num(row.inflasi_mtm)}%; YTD ${num(row.inflasi_ytd)}%; YoY ${num(row.inflasi_yoy)}%.</li>`
    : `<li><strong>${name}</strong>: data belum tersedia.</li>`);
  target.innerHTML = `<p class="mb-2">Ringkasan indikator inflasi terbaru berdasarkan data yang tersedia di database:</p><ul class="mb-2">${lines.join("")}</ul><p class="text-muted mb-0">Catatan: ringkasan ini bersifat deskriptif dan tidak menyimpulkan penyebab inflasi. Pastikan periode dan status verifikasi data diperiksa sebelum digunakan sebagai bahan resmi.</p>`;
}
\nasync function previewBps() {
  const url = el("bpsUrl").value.trim();
  const period = el("bpsPeriode").value;
  const status = el("bpsStatus");
  const button = el("btnEkstrakBps");
  el("bpsPreview").classList.add("d-none");
  if (!url || !period) { status.textContent = "Isi tautan BPS dan periode terlebih dahulu."; return; }
  button.disabled = true; status.textContent = "Mengambil publikasi BPS…";
  try {
    const res = await fetch(BPS_FUNCTION_URL, {
      method:"POST", headers:{...headers,"Content-Type":"application/json"},
      body:JSON.stringify({url,periode:period+"-01"})
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.error || "Ekstraksi gagal ("+res.status+")");
    const rows = result.candidates || [];
    el("bpsPreviewBody").innerHTML = rows.map(r=>`<tr><td>${r.wilayah} – ${r.label}</td><td>${r.value == null ? "Tidak terdeteksi" : Number(r.value).toFixed(2)+(r.unit === "%" ? "%" : "")}</td><td>${r.method}</td></tr>`).join("");
    el("bpsPreview").classList.remove("d-none");
    status.textContent = "Sumber: " + result.source_title + " | " + result.release_date + ". Periksa hasil sebelum digunakan.";
  } catch (e) { status.textContent = e.message; }
  finally { button.disabled = false; }
}
document.addEventListener("DOMContentLoaded", async () => {
  try { await loadTahun(); } catch(e) { console.error(e); el("filterTahun").innerHTML='<option>Gagal memuat data</option>'; }
  el("filterTahun").addEventListener("change",e=>loadData(e.target.value).catch(console.error));
  el("bpsUrl").value = "https://jateng.bps.go.id/id/pressrelease/2026/12/01/170395/inflasi-year-on-year--y-on-y--provinsi-jawa-tengah-pada-november-2026-sebesar-2-68-persen-.html";
  el("bpsPeriode").value = "2026-11";
  el("btnEkstrakBps").addEventListener("click",previewBps);
  el("btnCetakLaporan").addEventListener("click",()=>window.print());
  document.querySelectorAll(".inflasi-subnav a").forEach(link=>link.addEventListener("click",()=>{
    document.querySelectorAll(".inflasi-subnav .nav-link").forEach(item=>item.classList.remove("active"));
    link.classList.add("active");
  }));
  document.getElementById("toggleGrafik").addEventListener("click",e=>{
    const btn=e.target.closest("button[data-jenis]"); if(!btn) return;
    document.querySelectorAll("#toggleGrafik button").forEach(b=>{b.classList.remove("btn-primary");b.classList.add("btn-outline-primary");});
    btn.classList.add("btn-primary");btn.classList.remove("btn-outline-primary");
    currentJenis=btn.dataset.jenis;renderChart();
  });
});
