// Gera supabase/functions/_shared/kit-embutido.ts a partir do kit do repositório (.claude/agents, skills, hooks).
// Por quê (24/11/2026, "código: kit-indisponivel" no Guilherme): o kit só vinha do bucket privado do Storage, que dependia de
// alguém subir os arquivos à mão; sem eles, nenhuma obra começava. Agora o kit vai junto da função (publicada sozinha a cada
// merge) e o bucket só acrescenta ou substitui arquivos. As instruções continuam só no servidor e na memória do app (invariante).
// Uso: node scripts/gerar-kit-embutido.mjs   (o teste kit-embutido.test.ts falha se o arquivo ficar desatualizado)
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

const RAIZ = path.resolve(import.meta.dirname, '..')
const PASTAS = ['agents', 'skills', 'hooks', 'commands']

export function lerKitDoRepositorio(raiz = RAIZ) {
  const out = []
  const andar = (dir) => {
    if (!fs.existsSync(dir)) return
    for (const d of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const c = path.join(dir, d.name)
      if (d.isDirectory()) andar(c)
      else if (d.isFile()) out.push({ caminho: path.relative(raiz, c).split(path.sep).join('/'), conteudo: fs.readFileSync(c, 'utf8') })
    }
  }
  for (const p of PASTAS) andar(path.join(raiz, '.claude', p))
  return out
}

export function montarModulo(arquivos) {
  return `// GERADO por scripts/gerar-kit-embutido.mjs a partir de .claude/ — não edite à mão.\n// O kit dos agentes que vai para as obras (o /entregar-kit põe marca d'água e aviso em cada arquivo).\nexport const KIT_EMBUTIDO: { caminho: string; conteudo: string }[] = ${JSON.stringify(arquivos, null, 1)}\n`
}

/** M96: a máquina da nuvem usa as MESMAS ferramentas da linha do computador (construcao.cjs) e o MESMO estado da obra
 *  (estado-obra.cjs). Os dois arquivos do kit são cópias geradas daqui; o teste nuvem-kit.teste.cjs reprova se ficarem velhos. */
export function sincronizarNuvem(raiz = RAIZ) {
  const req = createRequire(import.meta.url)
  const { FERRAMENTAS_LINHA, FERRAMENTAS_NEGADAS, ARGS_SEM_CONFIG_DE_PROJETO } = req(path.join(raiz, 'app', 'adaptadores', 'construcao.cjs'))
  fs.writeFileSync(path.join(raiz, '.claude', 'hooks', 'nuvem-ferramentas.json'), JSON.stringify({ _gerado: 'scripts/gerar-kit-embutido.mjs a partir de app/adaptadores/construcao.cjs: não edite à mão', linha: FERRAMENTAS_LINHA, negadas: FERRAMENTAS_NEGADAS, semConfig: ARGS_SEM_CONFIG_DE_PROJETO }, null, 1) + '\n')
  fs.copyFileSync(path.join(raiz, 'app', 'adaptadores', 'estado-obra.cjs'), path.join(raiz, '.claude', 'hooks', 'estado-obra.cjs'))
  fs.copyFileSync(path.join(raiz, 'app', 'adaptadores', 'atividade-obra.cjs'), path.join(raiz, '.claude', 'hooks', 'atividade-obra.cjs'))
}

/** Luiz, 11/12/2026 18h57: o Testar a ideia na nuvem. Empacota app/adaptadores/testar-nuvem.cjs (o motor de verdade, com o que ele usa)
 *  num arquivo só do kit, .claude/hooks/testar-nuvem.cjs. O teste testar-nuvem.teste.cjs roda o mesmo caso com o pacote. */
export async function empacotarTesteNuvem(raiz = RAIZ) {
  const { build } = await import('rolldown')
  const saida = path.join(raiz, '.claude', 'hooks', 'testar-nuvem.cjs')
  await build({ cwd: raiz, input: path.join(raiz, 'app', 'adaptadores', 'testar-nuvem.cjs'), platform: 'node', logLevel: 'silent', output: { file: saida, format: 'cjs', banner: '// GERADO por scripts/gerar-kit-embutido.mjs a partir de app/adaptadores/testar-nuvem.cjs: não edite à mão.', codeSplitting: false } })
}

/** Luiz, 11/12/2026 20h08: o "Colocar no ar" na nuvem. Empacota app/adaptadores/noar-nuvem.cjs (o motor do notebook, no-ar.cjs, com
 *  o que ele usa) em .claude/hooks/noar-nuvem.cjs. O teste noar-nuvem.teste.cjs roda com o pacote. */
export async function empacotarNoArNuvem(raiz = RAIZ) {
  const { build } = await import('rolldown')
  const saida = path.join(raiz, '.claude', 'hooks', 'noar-nuvem.cjs')
  await build({ cwd: raiz, input: path.join(raiz, 'app', 'adaptadores', 'noar-nuvem.cjs'), platform: 'node', logLevel: 'silent', external: ['electron'], output: { file: saida, format: 'cjs', banner: '// GERADO por scripts/gerar-kit-embutido.mjs a partir de app/adaptadores/noar-nuvem.cjs: não edite à mão.', codeSplitting: false } })
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  sincronizarNuvem()
  await empacotarTesteNuvem()
  await empacotarNoArNuvem()
  const destino = path.join(RAIZ, 'supabase', 'functions', '_shared', 'kit-embutido.ts')
  fs.writeFileSync(destino, montarModulo(lerKitDoRepositorio()))
  console.log(`kit embutido: ${lerKitDoRepositorio().length} arquivos → ${path.relative(RAIZ, destino)}`)
}
