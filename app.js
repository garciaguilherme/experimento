(function () {
  const cfg = window.AGENDAMENTO_CONFIG || {};
  const core = window.SchedulingCore;
  if (!core) return;

  const isDemoMode = !cfg.API_URL || getQueryParam('demo') === '1';
  const MOCK_STORAGE_KEY = 'experimento_demo_bookings_v1';

  const state = {
    days: [],
    selectedDate: null,
    selectedSlot: null,
    lastBooking: null
  };

  function getQueryParam(name) {
    try {
      return new URLSearchParams(window.location.search).get(name) || '';
    } catch (_) {
      return '';
    }
  }

  function formatDateHeading(dateKey) {
    try {
      const [y, m, d] = dateKey.split('-').map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
      const weekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'UTC' }).format(dt);
      const dayMonth = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'UTC' }).format(dt);
      return { weekday: weekday.replace('.', ''), dayMonth };
    } catch (_) {
      return { weekday: '', dayMonth: dateKey };
    }
  }

  function formatFullDate(dateKey) {
    try {
      const [y, m, d] = dateKey.split('-').map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
      return new Intl.DateTimeFormat('pt-BR', {
        weekday: 'long',
        day: '2-digit',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC'
      }).format(dt);
    } catch (_) {
      return dateKey;
    }
  }

  function getDemoBookings() {
    try {
      const raw = sessionStorage.getItem(MOCK_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (_) {
      return [];
    }
  }

  function saveDemoBookings(list) {
    try {
      sessionStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify(list));
    } catch (_) {
      // ignora se storage estiver bloqueado
    }
  }

  function setGlobalFeedback(message, type) {
    const box = document.getElementById('global-feedback');
    if (!box) return;
    if (!message) {
      box.className = 'hidden';
      box.textContent = '';
      return;
    }
    box.className = `alert-box ${type === 'error' ? 'alert-box--error' : 'alert-box--success'}`;
    box.textContent = message;
  }

  function initInstitutionAndLocation() {
    const instParam = getQueryParam('inst').toLowerCase();
    const instRadios = document.querySelectorAll('input[name="institution"]');
    const locRadios = document.querySelectorAll('input[name="location"]');
    const otherGroup = document.getElementById('other-location-group');
    const otherInput = document.getElementById('other-location');

    function syncOtherLocation() {
      const selectedLoc = document.querySelector('input[name="location"]:checked')?.value;
      const isOther = selectedLoc === 'outro';
      otherGroup.classList.toggle('hidden', !isOther);
      otherInput.required = isOther;
    }

    instRadios.forEach((radio) => {
      radio.addEventListener('change', () => {
        const inst = cfg.INSTITUTIONS?.[radio.value];
        if (!inst) return;
        const targetLoc = document.querySelector(`input[name="location"][value="${inst.defaultLocationId}"]`);
        if (targetLoc) {
          targetLoc.checked = true;
          syncOtherLocation();
        }
      });
    });

    locRadios.forEach((radio) => {
      radio.addEventListener('change', syncOtherLocation);
    });

    if (instParam === 'esdi' || instParam === 'ence') {
      const targetInst = document.querySelector(`input[name="institution"][value="${instParam}"]`);
      if (targetInst) {
        targetInst.checked = true;
        targetInst.dispatchEvent(new Event('change'));
      }
    }
    syncOtherLocation();
  }

  async function loadAvailability() {
    const loadingEl = document.getElementById('dates-loading');
    const pickerArea = document.getElementById('date-picker-area');
    loadingEl.classList.remove('hidden');
    pickerArea.classList.add('hidden');

    try {
      let days;
      if (isDemoMode) {
        const demoDays = core.createMockAvailability(new Date());
        const booked = getDemoBookings().filter((b) => !b.cancelled);
        days = demoDays
          .map((day) => ({
            ...day,
            slots: day.slots.filter(
              (s) => !booked.some((b) => b.date === s.date && b.start === s.start)
            )
          }))
          .filter((d) => d.slots.length > 0);
      } else {
        const res = await fetch(`${cfg.API_URL}?action=availability`);
        const data = await res.json();
        if (!data.ok) throw new Error(data.error || 'Falha ao carregar horários.');
        days = data.days || [];
      }

      state.days = days;
      loadingEl.classList.add('hidden');

      if (days.length === 0) {
        loadingEl.textContent = 'Nenhum horário disponível no momento. Entre em contato por e-mail.';
        loadingEl.classList.remove('hidden');
        return;
      }

      const hasPlantao = days.some((d) => d.plantaoCampuses && d.plantaoCampuses.length > 0);
      document.getElementById('plantao-legend').classList.toggle('hidden', !hasPlantao);

      pickerArea.classList.remove('hidden');
      state.selectedDate = days[0].date;
      state.selectedSlot = null;
      renderDates();
      renderSlots();
    } catch (err) {
      loadingEl.className = 'alert-box alert-box--error';
      loadingEl.textContent = `Não foi possível carregar a agenda (${err.message}).`;
    }
  }

  function renderDates() {
    const strip = document.getElementById('date-strip');
    strip.innerHTML = '';

    state.days.forEach((day) => {
      const { weekday, dayMonth } = formatDateHeading(day.date);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'date-btn tabular';
      btn.setAttribute('aria-pressed', String(day.date === state.selectedDate));

      const daySpan = document.createElement('span');
      daySpan.className = 'date-btn-day';
      daySpan.textContent = weekday;

      const numSpan = document.createElement('span');
      numSpan.className = 'date-btn-num';
      numSpan.textContent = dayMonth;

      btn.appendChild(daySpan);
      btn.appendChild(numSpan);

      if (day.plantaoCampuses && day.plantaoCampuses.length > 0) {
        const tag = document.createElement('span');
        tag.className = 'date-btn-tag';
        tag.textContent = `Plantão ${day.plantaoCampuses.map((c) => c.toUpperCase()).join('/')}`;
        btn.appendChild(tag);
      }

      btn.addEventListener('click', () => {
        state.selectedDate = day.date;
        state.selectedSlot = null;
        renderDates();
        renderSlots();
      });

      strip.appendChild(btn);
    });
  }

  function renderSlots() {
    const grid = document.getElementById('slots-grid');
    grid.innerHTML = '';
    const day = state.days.find((d) => d.date === state.selectedDate);
    if (!day) return;

    day.slots.forEach((slot) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'slot-btn tabular';
      const isSelected =
        state.selectedSlot &&
        state.selectedSlot.date === slot.date &&
        state.selectedSlot.start === slot.start;
      btn.setAttribute('aria-pressed', String(Boolean(isSelected)));

      const timeSpan = document.createElement('span');
      timeSpan.textContent = slot.start;
      btn.appendChild(timeSpan);

      if (slot.plantao) {
        const tag = document.createElement('span');
        tag.className = 'slot-btn-tag';
        tag.textContent = `Plantão ${slot.plantao.toUpperCase()}`;
        btn.appendChild(tag);
      }

      btn.addEventListener('click', () => {
        state.selectedSlot = slot;
        renderSlots();
      });

      grid.appendChild(btn);
    });
  }

  function showFormErrors(errors) {
    const box = document.getElementById('form-errors');
    if (!errors || errors.length === 0) {
      box.classList.add('hidden');
      box.innerHTML = '';
      return;
    }
    box.classList.remove('hidden');
    box.innerHTML = errors.map((e) => `<div>• ${e}</div>`).join('');
    box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const submitBtn = document.getElementById('submit-btn');

    const payload = {
      action: 'book',
      institution: form.querySelector('input[name="institution"]:checked')?.value || '',
      location: form.querySelector('input[name="location"]:checked')?.value || '',
      otherLocation: document.getElementById('other-location').value.trim(),
      date: state.selectedSlot?.date || '',
      start: state.selectedSlot?.start || '',
      end: state.selectedSlot?.end || '',
      startIso: state.selectedSlot?.startIso || '',
      endIso: state.selectedSlot?.endIso || '',
      name: document.getElementById('participant-name').value.trim(),
      email: document.getElementById('participant-email').value.trim(),
      phone: document.getElementById('participant-phone').value.trim(),
      notes: document.getElementById('participant-notes').value.trim(),
      consent: document.getElementById('consent-check').checked
    };

    const validation = core.validateBookingPayload(payload);
    if (!validation.valid) {
      showFormErrors(validation.errors);
      return;
    }
    showFormErrors([]);

    submitBtn.disabled = true;
    submitBtn.textContent = 'Registrando marcação...';

    try {
      let result;
      if (isDemoMode) {
        const token = `demo-${Date.now().toString(36)}`;
        const bookingId = `AG-${Math.floor(100000 + Math.random() * 900000)}`;
        const list = getDemoBookings();
        list.push({ ...payload, bookingId, cancelToken: token, cancelled: false });
        saveDemoBookings(list);
        result = { ok: true, bookingId, cancelToken: token };
      } else {
        const res = await fetch(cfg.API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(payload)
        });
        result = await res.json();
        if (!result.ok) throw new Error(result.error || 'Não foi possível concluir o agendamento.');
      }

      state.lastBooking = { ...payload, ...result };
      renderConfirmation(state.lastBooking);
    } catch (err) {
      showFormErrors([err.message]);
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Solicitar agendamento';
    }
  }

  function renderConfirmation(booking) {
    document.getElementById('booking-form').classList.add('hidden');
    const view = document.getElementById('confirmation-view');
    view.classList.remove('hidden');

    const instLabel = cfg.INSTITUTIONS?.[booking.institution]?.label || booking.institution;
    const locObj = cfg.LOCATIONS?.[booking.location];
    const locLabel =
      booking.location === 'outro'
        ? `Outro local a combinar: ${booking.otherLocation}`
        : `${locObj.label} (${locObj.address})`;

    const summary = document.getElementById('confirmation-summary');
    summary.innerHTML = `
      <div class="summary-row"><span class="summary-key">Código</span><span class="summary-val">${booking.bookingId}</span></div>
      <div class="summary-row"><span class="summary-key">Data</span><span class="summary-val">${formatFullDate(booking.date)}</span></div>
      <div class="summary-row"><span class="summary-key">Horário</span><span class="summary-val">${booking.start} – ${booking.end} (BRT)</span></div>
      <div class="summary-row"><span class="summary-key">Instituição</span><span class="summary-val">${instLabel}</span></div>
      <div class="summary-row"><span class="summary-key">Local</span><span class="summary-val">${locLabel}</span></div>
    `;

    // Link direto Google Calendar
    const gcalBtn = document.getElementById('gcal-link-btn');
    const startCal = booking.startIso.replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
    const endCal = booking.endIso.replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
    const gcalUrl = new URL('https://calendar.google.com/calendar/render');
    gcalUrl.searchParams.set('action', 'TEMPLATE');
    gcalUrl.searchParams.set('text', '[Provisório] Experimento de Doutorado — Guilherme Garcia');
    gcalUrl.searchParams.set('dates', `${startCal}/${endCal}`);
    gcalUrl.searchParams.set('location', locLabel);
    gcalUrl.searchParams.set(
      'details',
      'Marcação provisória. O pesquisador entrará em contato para confirmar a sala ou ponto de encontro.'
    );
    gcalBtn.href = gcalUrl.toString();

    // Link de teste de cancelamento no modo demonstração
    const demoHint = document.getElementById('demo-cancel-hint');
    if (isDemoMode && booking.cancelToken) {
      demoHint.classList.remove('hidden');
      demoHint.innerHTML = `Modo demonstração: <a href="?cancel=${encodeURIComponent(booking.cancelToken)}">testar tela de cancelamento</a>.`;
    } else {
      demoHint.classList.add('hidden');
    }

    view.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function downloadIcs() {
    const b = state.lastBooking;
    if (!b || !window.Blob || !window.URL) return;
    const locObj = cfg.LOCATIONS?.[b.location];
    const locLabel =
      b.location === 'outro' ? b.otherLocation : `${locObj.label} — ${locObj.address}`;
    const ics = core.generateIcsContent({
      uid: `${b.bookingId}@experimento`,
      startIso: b.startIso,
      endIso: b.endIso,
      summary: '[Provisório] Experimento de Doutorado — Guilherme Garcia',
      description:
        'Marcação provisória. O pesquisador entrará em contato para confirmar os detalhes do encontro.',
      location: locLabel
    });

    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `experimento-${b.date}-${b.start.replace(':', '')}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function initCancelFlow(token) {
    document.getElementById('booking-form').classList.add('hidden');
    const cancelView = document.getElementById('cancel-view');
    cancelView.classList.remove('hidden');

    const btn = document.getElementById('confirm-cancel-btn');
    const statusBox = document.getElementById('cancel-status');

    btn.addEventListener('click', async () => {
      btn.disabled = true;
      btn.textContent = 'Cancelando...';
      try {
        if (isDemoMode) {
          const list = getDemoBookings();
          const idx = list.findIndex((item) => item.cancelToken === token && !item.cancelled);
          if (idx === -1) throw new Error('Reserva de demonstração não encontrada ou já cancelada.');
          list[idx].cancelled = true;
          saveDemoBookings(list);
        } else {
          const res = await fetch(cfg.API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: 'cancel', token })
          });
          const data = await res.json();
          if (!data.ok) throw new Error(data.error || 'Não foi possível cancelar.');
        }

        statusBox.className = 'alert-box alert-box--success';
        statusBox.textContent = 'Marcação provisória cancelada com sucesso. O horário foi liberado na agenda.';
        btn.classList.add('hidden');
      } catch (err) {
        statusBox.className = 'alert-box alert-box--error';
        statusBox.textContent = err.message;
        btn.disabled = false;
        btn.textContent = 'Confirmar cancelamento';
      }
    });
  }

  function init() {
    if (isDemoMode) {
      document.getElementById('demo-banner').classList.remove('hidden');
    }

    const cancelToken = getQueryParam('cancel');
    if (cancelToken) {
      initCancelFlow(cancelToken);
      return;
    }

    initInstitutionAndLocation();
    loadAvailability();

    document.getElementById('booking-form').addEventListener('submit', handleSubmit);
    document.getElementById('download-ics-btn').addEventListener('click', downloadIcs);
    document.getElementById('new-booking-btn').addEventListener('click', () => {
      document.getElementById('confirmation-view').classList.add('hidden');
      document.getElementById('booking-form').classList.remove('hidden');
      document.getElementById('booking-form').reset();
      initInstitutionAndLocation();
      loadAvailability();
      setGlobalFeedback('', '');
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
