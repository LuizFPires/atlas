import '@testing-library/jest-dom/vitest'

// Cada teste começa sem rascunho guardado (os rascunhos das telas ficam no localStorage).
beforeEach(() => { try { localStorage.clear() } catch { /* ambiente sem localStorage */ } })

// Contas lembradas neste computador (Contas.tsx, 08/12/2026): cada teste começa sem lembrança.
afterEach(() => { try { localStorage.removeItem('atlas:contas-ja-ligaram') } catch { /* sem storage */ } })
