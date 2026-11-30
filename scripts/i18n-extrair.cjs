const ts = require('typescript')
const fs = require('fs'), path = require('path')
// M31: acha os textos de tela em português (texto do JSX, atributos e frases em string/template) para o dicionário em inglês.
function extrair(arqs, raiz = path.resolve(__dirname, '..')) {
const ATTR = new Set(['aria-label','placeholder','title','alt','rotulo','label','dica','texto','titulo','mensagem','aria-description'])
const pt = /[áéíóúâêôãõçÁÉÍÓÚÂÊÔÃÕÇ]|\b(você|o|a|de|do|da|para|com|que|não|seu|sua|um|uma|no|na|e|é|em|os|as|ao|pelo|pela|mais|já|agora|aqui|isso|este|esta)\b/i
const res = {}
for (const f of arqs) {
  const src = fs.readFileSync(f,'utf8')
  const sf = ts.createSourceFile(f, src, ts.ScriptTarget.Latest, true, f.endsWith('x')?ts.ScriptKind.TSX:ts.ScriptKind.TS)
  const add = (s, n) => { s = s.replace(/\s+/g,' ').trim(); if (!s || !/[a-zA-ZÀ-ú]{2}/.test(s)) return; if(!pt.test(s) && s.split(' ').length<2 && !/^[A-ZÀ-Ú]/.test(s)) return; (res[s] ??= new Set()).add(path.relative(raiz, f)) }
  const visit = (n) => {
    if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) return
    if (ts.isJsxText(n)) add(n.text, n)
    else if (ts.isJsxAttribute(n)) { const nm = n.name.getText(); if (nm==='className'||nm==='key'||nm==='id'||nm==='href'||nm==='type'||nm==='role'||nm==='nome'||nm.startsWith('data-')) return }
    else if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) {
      const p = n.parent
      if (ts.isPropertyAssignment(p) && p.name === n) return
      if (ts.isElementAccessExpression(p)) return
      if (ts.isCallExpression(p) && /require|querySelector|getBy|addEventListener|invoke|chamar|includes|startsWith|endsWith|split|replace|join|test|match/.test(p.expression.getText())) {} 
      const s = n.text
      if (/^[a-z0-9_.:\-\/#@]+$/.test(s) || (/[_.:\/#@]/.test(s) && !s.includes(' '))) return // identificadores/caminhos (palavra com maiúscula = texto de tela)
      if (/^(atlas:|https?:|\.|--|var\(|#)/.test(s)) return
      if (s.includes(' ') || /[À-ú]/.test(s) || /^[A-ZÀ-Ú][a-zà-ú]+$/.test(s)) add(s, n)
    } else if (ts.isTemplateExpression(n)) {
      let s = n.head.text; n.templateSpans.forEach((sp,i)=> s += '{'+i+'}' + sp.literal.text)
      if (/[a-zA-ZÀ-ú]{3}/.test(s.replace(/\{\d\}/g,'')) && (s.includes(' ')) && !/^(atlas:|https?:|\.|--)/.test(s) && !/[;{}]\s*$/.test(s.replace(/\{\d\}$/,''))) add(s, n)
      return n.templateSpans.forEach(sp => visit(sp.expression))
    }
    ts.forEachChild(n, visit)
  }
  visit(sf)
}
return Object.fromEntries(Object.entries(res).map(([k,v])=>[k,[...v]]))
}
module.exports = { extrair }
if (require.main === module) process.stdout.write(JSON.stringify(extrair(process.argv.slice(2)), null, 1))
