(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.SchedulingCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const DEFAULT_CONFIG = {
    workDays: [1, 2, 3, 4, 5],
    dayStartHour: 9,
    dayEndHour: 18,
    lunchStartHour: 12,
    lunchEndHour: 13,
    sessionMinutes: 30,
    bufferMinutes: 15,
    slotStepMinutes: 45,
    minNoticeHours: 12,
    plantaoMinNoticeHours: 2,
    horizonDays: 30,
    minStartDate: '',
    tzOffsetMinutes: -180 // America/Sao_Paulo (UTC-3)
  };

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function toLocalParts(date, offsetMinutes) {
    const shifted = new Date(date.getTime() + offsetMinutes * 60000);
    return {
      year: shifted.getUTCFullYear(),
      month: shifted.getUTCMonth() + 1,
      day: shifted.getUTCDate(),
      dayOfWeek: shifted.getUTCDay(),
      hour: shifted.getUTCHours(),
      minute: shifted.getUTCMinutes()
    };
  }

  function formatDateKey(parts) {
    return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
  }

  function makeDateFromLocal(year, month, day, hour, minute, offsetMinutes) {
    const utcMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0) - offsetMinutes * 60000;
    return new Date(utcMs);
  }

  function addDaysToDateKey(dateKey, days) {
    const [y, m, d] = dateKey.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + days, 12, 0, 0));
    return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
  }

  function intervalsOverlap(aStart, aEnd, bStart, bEnd) {
    return aStart < bEnd && bStart < aEnd;
  }

  function normalizeIntervals(list) {
    return (list || [])
      .map((item) => ({
        startMs: new Date(item.start).getTime(),
        endMs: new Date(item.end).getTime(),
        campus: item.campus || null
      }))
      .filter((item) => Number.isFinite(item.startMs) && Number.isFinite(item.endMs) && item.endMs > item.startMs);
  }

  function buildAvailabilitySlots({ now, busyIntervals = [], plantaoIntervals = [], config = {} }) {
    const cfg = { ...DEFAULT_CONFIG, ...config };
    const nowDate = now instanceof Date ? now : new Date(now);
    const nowMs = nowDate.getTime();
    const offset = cfg.tzOffsetMinutes;
    const todayKey = formatDateKey(toLocalParts(nowDate, offset));
    const busy = normalizeIntervals(busyIntervals);
    const plantoes = normalizeIntervals(plantaoIntervals);

    const days = [];
    for (let i = 0; i <= cfg.horizonDays; i += 1) {
      const dateKey = addDaysToDateKey(todayKey, i);
      if (cfg.minStartDate && dateKey < cfg.minStartDate) {
        continue;
      }

      const [year, month, day] = dateKey.split('-').map(Number);
      const noonLocal = makeDateFromLocal(year, month, day, 12, 0, offset);
      const dayOfWeek = toLocalParts(noonLocal, offset).dayOfWeek;
      if (!cfg.workDays.includes(dayOfWeek)) {
        continue;
      }

      const slots = [];
      const dayStartMin = cfg.dayStartHour * 60;
      const dayEndMin = cfg.dayEndHour * 60;
      const lunchStartMin = cfg.lunchStartHour * 60;
      const lunchEndMin = cfg.lunchEndHour * 60;

      for (let m = dayStartMin; m + cfg.sessionMinutes <= dayEndMin; m += cfg.slotStepMinutes) {
        const slotEndMin = m + cfg.sessionMinutes;
        // Respeita pausa de almoço
        if (m < lunchEndMin && slotEndMin > lunchStartMin) {
          continue;
        }

        const startHour = Math.floor(m / 60);
        const startMin = m % 60;
        const slotStartDate = makeDateFromLocal(year, month, day, startHour, startMin, offset);
        const slotStartMs = slotStartDate.getTime();
        const slotEndMs = slotStartMs + cfg.sessionMinutes * 60000;
        const slotEndDate = new Date(slotEndMs);

        // Verifica se está dentro de algum Plantão ESDI/ENCE
        const matchingPlantao = plantoes.find((p) =>
          intervalsOverlap(slotStartMs, slotEndMs, p.startMs, p.endMs)
        );
        const plantaoCampus = matchingPlantao ? matchingPlantao.campus : null;

        // Antecedência mínima: 2h no plantão, 12h fora dele
        const noticeHours = plantaoCampus ? cfg.plantaoMinNoticeHours : cfg.minNoticeHours;
        if (slotStartMs < nowMs + noticeHours * 3600000) {
          continue;
        }

        // Buffer de 15 min antes e depois contra eventos ocupados
        const bufferedStart = slotStartMs - cfg.bufferMinutes * 60000;
        const bufferedEnd = slotEndMs + cfg.bufferMinutes * 60000;
        const hasConflict = busy.some((b) =>
          intervalsOverlap(bufferedStart, bufferedEnd, b.startMs, b.endMs)
        );
        if (hasConflict) {
          continue;
        }

        const endParts = toLocalParts(slotEndDate, offset);
        slots.push({
          date: dateKey,
          start: `${pad2(startHour)}:${pad2(startMin)}`,
          end: `${pad2(endParts.hour)}:${pad2(endParts.minute)}`,
          startIso: slotStartDate.toISOString(),
          endIso: slotEndDate.toISOString(),
          plantao: plantaoCampus
        });
      }

      if (slots.length > 0) {
        const plantaoSet = Array.from(new Set(slots.map((s) => s.plantao).filter(Boolean)));
        days.push({
          date: dateKey,
          plantaoCampuses: plantaoSet,
          slots
        });
      }
    }

    return days;
  }

  function escapeIcsText(text) {
    return String(text || '')
      .replace(/\\/g, '\\\\')
      .replace(/\r?\n/g, '\\n')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,');
  }

  function toIcsUtc(isoString) {
    const d = new Date(isoString);
    return (
      d.getUTCFullYear() +
      pad2(d.getUTCMonth() + 1) +
      pad2(d.getUTCDate()) +
      'T' +
      pad2(d.getUTCHours()) +
      pad2(d.getUTCMinutes()) +
      pad2(d.getUTCSeconds()) +
      'Z'
    );
  }

  function generateIcsContent({ uid, startIso, endIso, summary, description, location }) {
    const nowUtc = toIcsUtc(new Date().toISOString());
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Guilherme Garcia//Agendamento Experimento Doutorado//PT-BR',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      `UID:${escapeIcsText(uid || `${nowUtc}@experimento`)}`,
      `DTSTAMP:${nowUtc}`,
      `DTSTART:${toIcsUtc(startIso)}`,
      `DTEND:${toIcsUtc(endIso)}`,
      `SUMMARY:${escapeIcsText(summary)}`,
      `DESCRIPTION:${escapeIcsText(description)}`,
      `LOCATION:${escapeIcsText(location)}`,
      'STATUS:TENTATIVE',
      'END:VEVENT',
      'END:VCALENDAR'
    ];
    return lines.join('\r\n') + '\r\n';
  }

  function validateBookingPayload(payload) {
    const errors = [];
    if (!payload || typeof payload !== 'object') {
      return { valid: false, errors: ['Dados inválidos.'] };
    }
    if (!['esdi', 'ence'].includes(payload.institution)) {
      errors.push('Selecione sua instituição (ESDI / UERJ ou ENCE / IBGE).');
    }
    if (!['campus_esdi', 'campus_ence', 'outro'].includes(payload.location)) {
      errors.push('Selecione onde prefere realizar o encontro.');
    }
    if (payload.location === 'outro' && !String(payload.otherLocation || '').trim()) {
      errors.push('Informe a sugestão de local ou ponto de encontro.');
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(payload.date || ''))) {
      errors.push('Selecione uma data válida.');
    }
    if (!/^\d{2}:\d{2}$/.test(String(payload.start || ''))) {
      errors.push('Selecione um horário válido.');
    }
    if (String(payload.name || '').trim().length < 2) {
      errors.push('Informe seu nome.');
    }
    const email = String(payload.email || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.push('Informe um e-mail válido.');
    }
    if (payload.consent !== true) {
      errors.push('Confirme a ciência sobre o agendamento e a maioridade (18+).');
    }
    return { valid: errors.length === 0, errors };
  }

  function createMockAvailability(referenceDate = new Date()) {
    const now = referenceDate instanceof Date ? referenceDate : new Date(referenceDate);
    const offset = DEFAULT_CONFIG.tzOffsetMinutes;
    const todayKey = formatDateKey(toLocalParts(now, offset));

    const busyIntervals = [];
    const plantaoIntervals = [];

    // Simula 2 dias de Plantão ESDI, 2 dias de Plantão ENCE e alguns compromissos reais
    let workDayCount = 0;
    for (let i = 1; i <= 20; i += 1) {
      const key = addDaysToDateKey(todayKey, i);
      const [y, m, d] = key.split('-').map(Number);
      const dow = toLocalParts(makeDateFromLocal(y, m, d, 12, 0, offset), offset).dayOfWeek;
      if (!DEFAULT_CONFIG.workDays.includes(dow)) continue;
      workDayCount += 1;

      if (workDayCount === 2 || workDayCount === 4) {
        plantaoIntervals.push({
          start: makeDateFromLocal(y, m, d, 9, 0, offset).toISOString(),
          end: makeDateFromLocal(y, m, d, 17, 0, offset).toISOString(),
          campus: 'esdi'
        });
      }
      if (workDayCount === 3 || workDayCount === 6) {
        plantaoIntervals.push({
          start: makeDateFromLocal(y, m, d, 10, 0, offset).toISOString(),
          end: makeDateFromLocal(y, m, d, 18, 0, offset).toISOString(),
          campus: 'ence'
        });
      }
      if (workDayCount === 1 || workDayCount === 4) {
        busyIntervals.push({
          start: makeDateFromLocal(y, m, d, 10, 30, offset).toISOString(),
          end: makeDateFromLocal(y, m, d, 11, 30, offset).toISOString()
        });
      }
      if (workDayCount === 2) {
        busyIntervals.push({
          start: makeDateFromLocal(y, m, d, 14, 30, offset).toISOString(),
          end: makeDateFromLocal(y, m, d, 15, 30, offset).toISOString()
        });
      }
    }

    return buildAvailabilitySlots({
      now,
      busyIntervals,
      plantaoIntervals,
      config: { horizonDays: 21 }
    });
  }

  return {
    DEFAULT_CONFIG,
    buildAvailabilitySlots,
    generateIcsContent,
    validateBookingPayload,
    createMockAvailability
  };
});
