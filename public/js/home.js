'use strict';

(function () {
  const heroRegisterBtn = document.getElementById('heroRegisterBtn');
  const registerSection = document.getElementById('register-section');
  const form = document.getElementById('registrationForm');
  const teamNameInput = document.getElementById('teamName');
  const captainNameInput = document.getElementById('captainName');
  const captainPhoneInput = document.getElementById('captainPhone');
  const phoneWrap = document.getElementById('phoneWrap');
  const formError = document.getElementById('formError');
  const formErrorText = document.getElementById('formErrorText');
  const submitBtn = document.getElementById('submitBtn');
  const submitIcon = document.getElementById('submitIcon');
  const submitText = document.getElementById('submitText');

  function showError(message, field) {
    formErrorText.textContent = message;
    formError.classList.add('show');
    if (field === 'team') teamNameInput.classList.add('input-error');
    if (field === 'captain') captainNameInput.classList.add('input-error');
    if (field === 'phone') phoneWrap.classList.add('input-error');
  }

  function clearErrors() {
    formError.classList.remove('show');
    formErrorText.textContent = '';
    teamNameInput.classList.remove('input-error');
    captainNameInput.classList.remove('input-error');
    phoneWrap.classList.remove('input-error');
  }

  function setSubmitting(loading) {
    submitBtn.disabled = loading;
    if (loading) {
      submitIcon.className = 'fa-solid fa-spinner fa-spin';
      submitText.textContent = 'பதிவு செய்யப்படுகிறது...';
    } else {
      submitIcon.className = 'fa-solid fa-file-signature';
      submitText.textContent = 'பதிவு செய்து படிவத்தைப் பெறுக';
    }
  }

  if (heroRegisterBtn && registerSection) {
    heroRegisterBtn.addEventListener('click', function () {
      registerSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
      window.setTimeout(function () {
        teamNameInput.focus({ preventScroll: true });
      }, 450);
    });
  }

  // Keep only digits in mobile number input
  captainPhoneInput.addEventListener('input', function () {
    const cleaned = this.value.replace(/\D/g, '').slice(0, 10);
    if (this.value !== cleaned) {
      this.value = cleaned;
    }
    if (phoneWrap.classList.contains('input-error') && cleaned.length === 10) {
      clearErrors();
    }
  });

  teamNameInput.addEventListener('input', function () {
    if (teamNameInput.classList.contains('input-error')) {
      teamNameInput.classList.remove('input-error');
    }
  });

  captainNameInput.addEventListener('input', function () {
    if (captainNameInput.classList.contains('input-error')) {
      captainNameInput.classList.remove('input-error');
    }
  });

  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    clearErrors();

    const teamName = teamNameInput.value.trim().replace(/\s+/g, ' ');
    const captainName = captainNameInput.value.trim().replace(/\s+/g, ' ');
    const captainPhone = captainPhoneInput.value.replace(/\D/g, '');

    if (teamName.length < 2) {
      showError('தயவுசெய்து அணியின் பெயரை உள்ளிடவும்.', 'team');
      teamNameInput.focus();
      return;
    }

    if (captainName.length < 2) {
      showError('தயவுசெய்து கேப்டன் பெயரை உள்ளிடவும்.', 'captain');
      captainNameInput.focus();
      return;
    }

    if (!/^[0-9]{10}$/.test(captainPhone)) {
      showError('தயவுசெய்து சரியான 10 இலக்க மொபைல் எண்ணை உள்ளிடவும்.', 'phone');
      captainPhoneInput.focus();
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch('/api/registrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teamName, captainName, captainPhone })
      });

      const data = await response.json().catch(function () {
        return {};
      });

      if (!response.ok || !data.id) {
        showError(
          data.error || 'பதிவு செய்வதில் பிழை ஏற்பட்டது. மீண்டும் முயற்சிக்கவும்.'
        );
        setSubmitting(false);
        return;
      }

      window.location.href = '/form/' + encodeURIComponent(data.id);
    } catch (_) {
      showError('இணைய இணைப்பைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்.');
      setSubmitting(false);
    }
  });
})();
