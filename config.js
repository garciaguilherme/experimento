(function (root, factory) {
  const cfg = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = cfg;
  }
  root.AGENDAMENTO_CONFIG = cfg;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  return {
    // Cole aqui a URL do Web App publicado no Google Apps Script.
    // Enquanto estiver vazio (""), o site funciona em modo demonstração local.
    API_URL: 'https://script.google.com/macros/s/AKfycbwJuViPYDEXLrs_2JZsPbgKHpndCBXp9fy7lcXuKCcTNHOkHOBbQwOxTTWf4WVS8HlCyQ/exec',
    SITE_URL: 'https://garciaguilherme.github.io/experimento/',
    CONTACT_EMAIL: 'guilherme.garcia@ibge.gov.br',
    CEP_PARECER: '8.899.785',
    SESSION_DURATION_MINUTES: 30,
    EXPERIMENT_DURATION_LABEL: 'cerca de 20 minutos',
    TIMEZONE: 'America/Sao_Paulo',
    INSTITUTIONS: {
      esdi: {
        id: 'esdi',
        label: 'ESDI / UERJ',
        fullLabel: 'Escola Superior de Desenho Industrial (ESDI / UERJ)',
        defaultLocationId: 'campus_esdi'
      },
      ence: {
        id: 'ence',
        label: 'ENCE / IBGE',
        fullLabel: 'Escola Nacional de Ciências Estatísticas (ENCE / IBGE)',
        defaultLocationId: 'campus_ence'
      }
    },
    LOCATIONS: {
      campus_esdi: {
        id: 'campus_esdi',
        label: 'Campus ESDI (UERJ)',
        address: 'Rua do Passeio, 80 — Lapa, Rio de Janeiro'
      },
      campus_ence: {
        id: 'campus_ence',
        label: 'Campus ENCE (IBGE)',
        address: 'Rua André Cavalcanti, 106 — Bairro de Fátima, Rio de Janeiro'
      },
      outro: {
        id: 'outro',
        label: 'Outro local a combinar',
        address: 'Informe sua sugestão de local ou ponto de encontro'
      }
    }
  };
});
