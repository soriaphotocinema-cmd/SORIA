/**
 * SORIA STUDIO - WEBSITE TO APPS SCRIPT CONNECTOR (soria-sync.js)
 * Menghubungkan Landing Page Vercel dengan Database Admin, Portofolio & Kalender.
 */

const SORIA_API_URL = 'https://script.google.com/macros/s/AKfycbyJSp8FmxyDSkt1tRKBRwciNlxTpH5OjG3_D4BA6jye0W8ceweg9ZmO__T9RoZ103wHbA/exec'; // Contoh: https://script.google.com/macros/s/AKfycbx.../exec
const ADMIN_WA_NUMBER = '6289529117442';

document.addEventListener('DOMContentLoaded', () => {
  if (!SORIA_API_URL || SORIA_API_URL.includes('PASTE_URL')) {
    console.warn('SORIA_API_URL belum diisi di soria-sync.js');
    return;
  }

  const path = window.location.pathname.toLowerCase();
  let currentDivision = 'all';
  if (path.includes('photocinema')) currentDivision = 'Photocinema';
  else if (path.includes('selfphoto')) currentDivision = 'SelfPhoto';
  else if (path.includes('grad')) currentDivision = 'Grad';

  injectBookingModal();
  if (currentDivision !== 'all') {
    syncDivisionData(currentDivision);
  }
});

// 1. TARIK DATA PORTOFOLIO & PRICELIST DARI APPS SCRIPT
async function syncDivisionData(division) {
  try {
    const res = await fetch(`${SORIA_API_URL}?action=getPublicData&division=${division}`);
    const json = await res.json();
    if (json.status !== 'success') return;

    // A. Render Foto Portofolio Baru dari Dashboard Admin
    if (json.portfolio && json.portfolio.length > 0) {
      renderDynamicPortfolio(division, json.portfolio);
    }

    // B. Render Paket & Harga Dinamis (Untuk Grad & SelfPhoto)
    if (json.pricelist && json.pricelist.length > 0 && division !== 'Photocinema') {
      renderDynamicPricelist(division, json.pricelist);
    }
  } catch (err) {
    console.error('Gagal sinkronisasi data Soria:', err);
  }
}

function renderDynamicPortfolio(division, photos) {
  // Untuk halaman Photocinema (Masonry Grid)
  const masonry = document.querySelector('.masonry-grid');
  if (masonry) {
    const newCardsHtml = photos.map(p => `
      <div class="photo-card dynamic-port" data-category="${(p.category || 'wedding').toLowerCase()}">
        <img src="${p.imageUrl}" alt="${p.caption || division}" loading="lazy">
        <div class="photo-caption">${p.caption || division}</div>
      </div>
    `).join('');
    masonry.insertAdjacentHTML('afterbegin', newCardsHtml);

    // Sambungkan ulang event klik Lightbox untuk foto baru
    const lightbox = document.getElementById('lightbox');
    const lightboxImg = document.getElementById('lightboxImg');
    if (lightbox && lightboxImg) {
      masonry.querySelectorAll('.dynamic-port').forEach(card => {
        card.addEventListener('click', () => {
          lightboxImg.src = card.querySelector('img').src;
          lightbox.classList.add('open');
        });
      });
    }
    return;
  }

  // Untuk halaman Grad & SelfPhoto (Gallery Grid)
  const galleryGrid = document.querySelector('.gallery-grid');
  if (galleryGrid) {
    const newItemsHtml = photos.map(p => `
      <div class="gallery-item">
        <img src="${p.imageUrl}" alt="${p.caption || division}" loading="lazy">
      </div>
    `).join('');
    galleryGrid.insertAdjacentHTML('afterbegin', newItemsHtml);
  }
}

function renderDynamicPricelist(division, packages) {
  const pricingGrid = document.querySelector('.pricing-grid');
  if (!pricingGrid) return;

  pricingGrid.innerHTML = packages.map(pkg => {
    const features = (pkg.features || '').split('|').filter(Boolean);
    const featHtml = features.map(f => `<li>${f.trim()}</li>`).join('');
    const priceFormatted = 'Rp ' + Number(pkg.price).toLocaleString('id-ID');

    return `
      <div class="price-card ${pkg.featured ? 'featured' : ''}">
        ${pkg.featured ? '<span class="popular-tag">Favorit</span>' : ''}
        <div>
          <h3>${pkg.name}</h3>
          <p style="font-size:0.85rem; color:var(--text-muted);">${pkg.desc || ''}</p>
          <div class="price-amount">${priceFormatted} <span>/ ${pkg.duration} menit</span></div>
          <ul class="feature-list">${featHtml}</ul>
        </div>
        <button type="button"
          class="btn ${pkg.featured ? 'btn-primary' : 'btn-outline'}"
          style="width:100%;"
          onclick="openSoriaBooking('${division}', '${pkg.name.replace(/'/g, "\\'")}', ${pkg.price}, ${pkg.duration})">
          Booking Paket Ini
        </button>
      </div>
    `;
  }).join('');
}

// 2. MODAL FORM BOOKING ONLINE LANGSUNG KE GOOGLE SHEETS & CALENDAR
function injectBookingModal() {
  const modalHtml = `
    <div id="soriaBookingModal" style="display:none; position:fixed; inset:0; z-index:999; background:rgba(20,18,15,0.65); align-items:center; justify-content:center; padding:16px; backdrop-filter:blur(4px);">
      <div style="background:#FAF8F5; border:1px solid #E5DDD3; border-radius:20px; max-width:460px; width:100%; padding:26px; position:relative; box-shadow:0 20px 50px rgba(0,0,0,0.25); font-family:'Plus Jakarta Sans',sans-serif; color:#1F1D1A;">
        <button type="button" onclick="closeSoriaBooking()" style="position:absolute; top:16px; right:16px; background:#F2ECE4; border:none; width:34px; height:34px; border-radius:50%; font-size:1.2rem; cursor:pointer;">&times;</button>
        <span style="font-size:0.72rem; font-weight:700; text-transform:uppercase; letter-spacing:1px; color:#8C6D53;">Reservasi Jadwal Online</span>
        <h3 id="sbModalTitle" style="font-family:'Cormorant Garamond',serif; font-size:1.75rem; margin:4px 0 14px;">Booking Sesi Foto</h3>
        
        <form id="soriaPublicBookingForm" onsubmit="submitPublicBooking(event)" style="display:flex; flex-direction:column; gap:12px;">
          <input type="hidden" id="sbDivisi">
          <input type="hidden" id="sbPaket">
          <input type="hidden" id="sbHarga">
          <input type="hidden" id="sbDurasi">

          <div style="background:#F2ECE4; padding:10px 14px; border-radius:10px; font-size:0.84rem;">
            Paket: <strong id="sbSummaryPaket">-</strong> • Estimasi: <strong id="sbSummaryHarga">Rp 0</strong>
          </div>

          <div>
            <label style="font-size:0.78rem; font-weight:600; display:block; margin-bottom:4px;">Nama Lengkap</label>
            <input type="text" id="sbNama" required placeholder="Masukkan nama Anda" style="width:100%; padding:10px 12px; border:1px solid #E5DDD3; border-radius:10px; font-size:0.9rem;">
          </div>

          <div>
            <label style="font-size:0.78rem; font-weight:600; display:block; margin-bottom:4px;">Nomor WhatsApp Aktif</label>
            <input type="tel" id="sbWa" required placeholder="08123456789" style="width:100%; padding:10px 12px; border:1px solid #E5DDD3; border-radius:10px; font-size:0.9rem;">
          </div>

          <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
            <div>
              <label style="font-size:0.78rem; font-weight:600; display:block; margin-bottom:4px;">Tanggal Sesi</label>
              <input type="date" id="sbTanggal" required style="width:100%; padding:10px 12px; border:1px solid #E5DDD3; border-radius:10px; font-size:0.9rem;">
            </div>
            <div>
              <label style="font-size:0.78rem; font-weight:600; display:block; margin-bottom:4px;">Jam Mulai (WIB)</label>
              <input type="time" id="sbJam" value="10:00" required style="width:100%; padding:10px 12px; border:1px solid #E5DDD3; border-radius:10px; font-size:0.9rem;">
            </div>
          </div>

          <div>
            <label style="font-size:0.78rem; font-weight:600; display:block; margin-bottom:4px;">Catatan (Opsional)</label>
            <input type="text" id="sbCatatan" placeholder="Warna background, lokasi kampus, atau jumlah orang" style="width:100%; padding:10px 12px; border:1px solid #E5DDD3; border-radius:10px; font-size:0.9rem;">
          </div>

          <button type="submit" id="sbSubmitBtn" style="margin-top:6px; background:#8C6D53; color:#FFF; border:none; padding:13px; border-radius:99px; font-weight:600; font-size:0.92rem; cursor:pointer;">
            Kirim Booking & Lanjut ke WhatsApp
          </button>
        </form>
      </div>
    </div>
  `;
  document.body.insertAdjacentHTML('beforeend', modalHtml);
  document.getElementById('sbTanggal').valueAsDate = new Date();
}

window.openSoriaBooking = function(divisi, paket, harga, durasi) {
  document.getElementById('sbDivisi').value = divisi;
  document.getElementById('sbPaket').value = paket;
  document.getElementById('sbHarga').value = harga;
  document.getElementById('sbDurasi').value = durasi || 30;
  document.getElementById('sbSummaryPaket').textContent = `${divisi} — ${paket}`;
  document.getElementById('sbSummaryHarga').textContent = 'Rp ' + Number(harga).toLocaleString('id-ID');
  document.getElementById('soriaBookingModal').style.display = 'flex';
};

window.closeSoriaBooking = function() {
  document.getElementById('soriaBookingModal').style.display = 'none';
};

window.submitPublicBooking = async function(e) {
  e.preventDefault();
  const btn = document.getElementById('sbSubmitBtn');
  btn.textContent = 'Mencatat Jadwal...';
  btn.disabled = true;

  const payloadData = {
    divisi: document.getElementById('sbDivisi').value,
    paket: document.getElementById('sbPaket').value,
    hargaTotal: Number(document.getElementById('sbHarga').value) || 0,
    durasiMenit: Number(document.getElementById('sbDurasi').value) || 30,
    namaKlien: document.getElementById('sbNama').value,
    waKlien: document.getElementById('sbWa').value,
    tanggalSesi: document.getElementById('sbTanggal').value,
    jamMulai: document.getElementById('sbJam').value,
    dpMasuk: 0,
    metodeBayar: 'QRIS / Transfer',
    catatan: document.getElementById('sbCatatan').value
  };

  try {
    // Gunakan mode text/plain agar terhindar dari CORS preflight browser ke Apps Script
    const res = await fetch(SORIA_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'publicBooking', data: payloadData })
    });
    const result = await res.json();

    const kodeBooking = result.idOrder || 'WEB-BOOKING';
    const waMessage = encodeURIComponent(
      `Halo Admin Soria Studio, saya sudah mengisi form booking online:\n` +
      `• Kode Booking: ${kodeBooking}\n` +
      `• Layanan: ${payloadData.divisi} - ${payloadData.paket}\n` +
      `• Nama: ${payloadData.namaKlien}\n` +
      `• Jadwal: ${payloadData.tanggalSesi} pukul ${payloadData.jamMulai} WIB\n` +
      `Mohon info pembayaran DP/pelunasan untuk mengunci slot. Terima kasih!`
    );

    closeSoriaBooking();
    window.open(`https://wa.me/${ADMIN_WA_NUMBER}?text=${waMessage}`, '_blank');
  } catch (err) {
    alert('Terjadi kendala koneksi, silakan lanjutkan konfirmasi via WhatsApp.');
  } finally {
    btn.textContent = 'Kirim Booking & Lanjut ke WhatsApp';
    btn.disabled = false;
  }
};
