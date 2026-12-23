'use strict';

(function () {
  const loadingState = document.getElementById('loadingState');
  const errorState = document.getElementById('errorState');
  const formContent = document.getElementById('formContent');
  const regCodeBanner = document.getElementById('regCodeBanner');
  const sheetRegCode = document.getElementById('sheetRegCode');
  const sheetTeamName = document.getElementById('sheetTeamName');
  const sheetCaptainName = document.getElementById('sheetCaptainName');
  const sheetCaptainPhone = document.getElementById('sheetCaptainPhone');
  const playersTableBody = document.getElementById('playersTableBody');
  const downloadPdfBtn = document.getElementById('downloadPdfBtn');
  const pdfBtnIcon = document.getElementById('pdfBtnIcon');
  const pdfBtnText = document.getElementById('pdfBtnText');
  const printFormBtn = document.getElementById('printFormBtn');
  const printableSheet = document.getElementById('printableSheet');

  let currentTeam = null;

  // Build exactly 15 numbered blank rows (no photo column)
  function buildPlayerRows() {
    const fragment = document.createDocumentFragment();
    for (let i = 1; i <= 15; i += 1) {
      const tr = document.createElement('tr');

      const tdSno = document.createElement('td');
      tdSno.className = 'sno-col';
      tdSno.textContent = String(i);

      const tdName = document.createElement('td');
      const tdAge = document.createElement('td');
      const tdPhone = document.createElement('td');

      tr.appendChild(tdSno);
      tr.appendChild(tdName);
      tr.appendChild(tdAge);
      tr.appendChild(tdPhone);
      fragment.appendChild(tr);
    }
    playersTableBody.innerHTML = '';
    playersTableBody.appendChild(fragment);
  }

  function extractIdFromPath() {
    const parts = window.location.pathname.split('/').filter(Boolean);
    if (parts.length >= 2 && parts[0] === 'form') {
      return parts[1];
    }
    return '';
  }

  function formatDisplayPhone(phone) {
    const digits = String(phone || '').replace(/\D/g, '');
    if (digits.length === 10) {
      return digits.slice(0, 5) + ' ' + digits.slice(5);
    }
    return phone;
  }

  async function loadRegistration() {
    buildPlayerRows();
    const id = extractIdFromPath();
    if (!id) {
      showError();
      return;
    }

    try {
      const response = await fetch('/api/registrations/' + encodeURIComponent(id));
      if (!response.ok) {
        showError();
        return;
      }

      const data = await response.json();
      currentTeam = data;

      const regCode = data.regCode || ('KKB-' + String(data.id).padStart(3, '0'));
      regCodeBanner.textContent = regCode;
      sheetRegCode.textContent = regCode;
      sheetTeamName.textContent = data.teamName;
      sheetCaptainName.textContent = data.captainName;
      sheetCaptainPhone.textContent = formatDisplayPhone(data.captainPhone);
      document.title = data.teamName + ' - அணி பதிவுப் படிவம்';

      loadingState.hidden = true;
      formContent.hidden = false;
    } catch (_) {
      showError();
    }
  }

  function showError() {
    loadingState.hidden = true;
    formContent.hidden = true;
    errorState.hidden = false;
  }

  function makeSafeFilename(name) {
    const cleaned = String(name || 'team')
      .trim()
      .replace(/[^a-zA-Z0-9\u0B80-\u0BFF\s_-]/g, '')
      .replace(/\s+/g, '_')
      .slice(0, 40);
    return (cleaned || 'team') + '_registration_form.pdf';
  }

  async function handleDownloadPdf() {
    if (typeof window.html2pdf !== 'function') {
      window.print();
      return;
    }

    downloadPdfBtn.disabled = true;
    pdfBtnIcon.className = 'fa-solid fa-spinner fa-spin';
    pdfBtnText.textContent = 'PDF தயாராகிறது...';

    // Temporarily reset scroll wrapper padding & shadow for crisp single-page capture
    const prevShadow = printableSheet.style.boxShadow;
    const prevBorder = printableSheet.style.border;
    const prevMargin = printableSheet.style.margin;
    const prevMinHeight = printableSheet.style.minHeight;
    const prevWidth = printableSheet.style.width;

    try {
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }

      printableSheet.style.boxShadow = 'none';
      printableSheet.style.border = '1.5px solid #000000';
      printableSheet.style.margin = '0';
      printableSheet.style.width = '196mm';
      printableSheet.style.minHeight = '0';

      const filename = makeSafeFilename(
        currentTeam ? currentTeam.regCode + '_' + currentTeam.teamName : 'registration'
      );

      const options = {
        margin: [5, 5, 5, 5],
        filename: filename,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: {
          scale: 2,
          useCORS: true,
          letterRendering: false,
          backgroundColor: '#ffffff',
          scrollX: 0,
          scrollY: 0,
          windowWidth: printableSheet.scrollWidth + 40
        },
        jsPDF: {
          unit: 'mm',
          format: 'a4',
          orientation: 'portrait'
        }
      };

      const worker = window.html2pdf().set(options).from(printableSheet);
      const pdf = await worker.toPdf().get('pdf');
      const canvas = await worker.get('canvas');

      // Scale captured form to fit strictly on ONE single A4 page with safe margins
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const pad = 5;
      const maxW = pageW - pad * 2;
      const maxH = pageH - pad * 2;
      const ratio = Math.min(maxW / canvas.width, maxH / canvas.height);
      const drawW = canvas.width * ratio;
      const drawH = canvas.height * ratio;
      const offsetX = (pageW - drawW) / 2;
      const offsetY = pad;

      while (pdf.getNumberOfPages() > 1) {
        pdf.deletePage(pdf.getNumberOfPages());
      }
      pdf.setPage(1);
      pdf.setFillColor(255, 255, 255);
      pdf.rect(0, 0, pageW, pageH, 'F');
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.98), 'JPEG', offsetX, offsetY, drawW, drawH);
      pdf.save(filename);
    } catch (_) {
      window.print();
    } finally {
      printableSheet.style.boxShadow = prevShadow;
      printableSheet.style.border = prevBorder;
      printableSheet.style.margin = prevMargin;
      printableSheet.style.minHeight = prevMinHeight;
      printableSheet.style.width = prevWidth;
      downloadPdfBtn.disabled = false;
      pdfBtnIcon.className = 'fa-solid fa-file-arrow-down';
      pdfBtnText.textContent = 'PDF பதிவிறக்கம்';
    }
  }

  downloadPdfBtn.addEventListener('click', handleDownloadPdf);
  printFormBtn.addEventListener('click', function () {
    window.print();
  });

  loadRegistration();
})();
