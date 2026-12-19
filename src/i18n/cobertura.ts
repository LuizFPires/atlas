// M31: as telas com a versão em inglês completa. Desde a parte 2 (30/11/2026) são todas as telas do app do computador
// (src/app, src/ui, src/shell). A varredura (i18n-cobertura.test.ts) reprova texto de tela em português sem inglês
// nelas e nos módulos .ts que elas importam. Tela nova entra sozinha na varredura.
export const PASTAS_EM_INGLES = ['src/app', 'src/ui', 'src/shell', 'src/celular']

// M157 (Luiz, 13/12/2026): o painel do representante também em inglês. Os arquivos de tela dele, no site (src/web).
export const ARQUIVOS_EM_INGLES = /^Representante[A-Za-z]*\.tsx$/
