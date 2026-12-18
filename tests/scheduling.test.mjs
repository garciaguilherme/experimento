import test from 'node:test';
import assert from 'node:assert/strict';
import '../lib/scheduling-core.js';

const core = globalThis.SchedulingCore;

test('gera slots em dia útil respeitando 09h-18h, pausa 12h-13h e passo de 45 min', () => {
  // Segunda-feira 2027-01-18 às 08:00 BRT (11:00 UTC), com antecedência 0h para testar grade completa
  const now = new Date('2027-01-18T11:00:00.000Z');
  const days = core.buildAvailabilitySlots({
    now,
    config: { horizonDays: 0, minNoticeHours: 0 }
  });

  assert.equal(days.length, 1);
  assert.equal(days[0].date, '2027-01-18');
  const starts = days[0].slots.map((s) => s.start);
  assert.deepEqual(starts, [
    '09:00', '09:45', '10:30', '11:15',
    '13:30', '14:15', '15:00', '15:45', '16:30', '17:15'
  ]);
});

test('pula sábados, domingos e feriados', () => {
  // Sexta 2027-01-22 -> Sáb 23, Dom 24, Seg 25 (feriado simulado), Ter 26 (útil)
  const now = new Date('2027-01-22T09:00:00.000Z');
  const days = core.buildAvailabilitySlots({
    now,
    busyIntervals: [
      { start: '2027-01-25T03:00:00.000Z', end: '2027-01-26T03:00:00.000Z' }
    ],
    config: { horizonDays: 4, minNoticeHours: 0 }
  });

  const dates = days.map((d) => d.date);
  assert.deepEqual(dates, ['2027-01-22', '2027-01-26']);
});

test('aplica buffer de 15 min antes e depois de evento ocupado', () => {
  const now = new Date('2027-01-18T03:00:00.000Z');
  // Compromisso das 10:00 às 11:00 BRT (13:00-14:00 UTC)
  // Com buffer de 15 min: bloqueia 09:45-11:15 BRT.
  // Slot 09:00-09:30 (termina 09:30, +15m = 09:45 <= 10:00 -> LIVRE)
  // Slot 09:45-10:15 (colide), 10:30-11:00 (colide)
  // Slot 11:15-11:45 (começa 11:15, -15m = 11:00 >= 11:00 -> LIVRE)
  const days = core.buildAvailabilitySlots({
    now,
    busyIntervals: [
      { start: '2027-01-18T13:00:00.000Z', end: '2027-01-18T14:00:00.000Z' }
    ],
    config: { horizonDays: 0, minNoticeHours: 0 }
  });

  const starts = days[0].slots.map((s) => s.start);
  assert.ok(starts.includes('09:00'));
  assert.ok(!starts.includes('09:45'));
  assert.ok(!starts.includes('10:30'));
  assert.ok(starts.includes('11:15'));
});

test('regra de Plantão: não bloqueia, destaca campus e reduz antecedência para 2h', () => {
  // Agora: 2027-01-18 10:00 BRT (13:00 UTC)
  // Antecedência normal 12h -> slots normais só após 22:00 (nenhum hoje).
  // Plantão ESDI das 13:00 às 17:00 BRT -> antecedência 2h (após 12:00 BRT), então 13:00+ fica livre!
  const now = new Date('2027-01-18T13:00:00.000Z');
  const days = core.buildAvailabilitySlots({
    now,
    plantaoIntervals: [
      {
        start: '2027-01-18T16:00:00.000Z', // 13:00 BRT
        end: '2027-01-18T20:00:00.000Z',   // 17:00 BRT
        campus: 'esdi'
      }
    ],
    config: { horizonDays: 0 }
  });

  assert.equal(days.length, 1);
  assert.deepEqual(days[0].plantaoCampuses, ['esdi']);
  assert.deepEqual(
    days[0].slots.map((s) => s.start),
    ['13:30', '14:15', '15:00', '15:45', '16:30']
  );
  assert.ok(days[0].slots.every((s) => s.plantao === 'esdi'));
});

test('conflito dentro de um Plantão bloqueia só o slot afetado e mantém os demais', () => {
  const now = new Date('2027-01-18T03:00:00.000Z');
  const days = core.buildAvailabilitySlots({
    now,
    plantaoIntervals: [
      {
        start: '2027-01-18T16:00:00.000Z',
        end: '2027-01-18T20:00:00.000Z',
        campus: 'ence'
      }
    ],
    busyIntervals: [
      { start: '2027-01-18T17:30:00.000Z', end: '2027-01-18T18:00:00.000Z' } // 14:30-15:00 BRT
    ],
    config: { horizonDays: 0, minNoticeHours: 0 }
  });

  const starts = days[0].slots.map((s) => s.start);
  assert.ok(starts.includes('13:30'));
  assert.ok(!starts.includes('14:15'));
  assert.ok(starts.includes('15:45'));
});

test('validação de formulário exige instituição fechada, outro local quando selecionado e ciência', () => {
  const invalid = core.validateBookingPayload({
    institution: 'outra',
    location: 'outro',
    otherLocation: '   ',
    date: '2027-01-18',
    start: '09:00',
    name: 'Ana',
    email: 'ana@exemplo.br',
    consent: false
  });
  assert.equal(invalid.valid, false);
  assert.equal(invalid.errors.length, 3);

  const valid = core.validateBookingPayload({
    institution: 'esdi',
    location: 'campus_esdi',
    otherLocation: '',
    date: '2027-01-18',
    start: '09:00',
    name: 'Ana Silva',
    email: 'ana@uerj.br',
    consent: true
  });
  assert.equal(valid.valid, true);
});

test('gera conteúdo .ics válido com STATUS:TENTATIVE', () => {
  const ics = core.generateIcsContent({
    uid: 'AG-123456@experimento',
    startIso: '2027-01-18T12:00:00.000Z',
    endIso: '2027-01-18T12:30:00.000Z',
    summary: '[Provisório] Experimento',
    description: 'Linha 1\nLinha 2; detalhe, teste',
    location: 'Campus ESDI, Lapa'
  });

  assert.match(ics, /^BEGIN:VCALENDAR/m);
  assert.match(ics, /BEGIN:VEVENT/);
  assert.match(ics, /DTSTART:20270118T120000Z/);
  assert.match(ics, /DTEND:20270118T123000Z/);
  assert.match(ics, /STATUS:TENTATIVE/);
  assert.match(ics, /LOCATION:Campus ESDI\\, Lapa/);
});
