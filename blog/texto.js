// Texto do blog (10/12/2026): funções usadas no navegador (blog/modelo.html) e no servidor
// (api/render.js, que já entrega o post pronto no HTML, sem "Carregando…"). Sem import/export de propósito:
// no navegador é um <script> comum; no servidor, `import "../blog/texto.js"` deixa tudo em globalThis.BlogTexto.
(function (g) {
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  const MESES_LONGOS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const num = (v, casas = 1) => Number(v).toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
  const mesTxt = m => { const [a, n] = m.split("-"); return MESES[+n - 1] + "/" + a; };
  const mesLongo = m => { const [a, n] = m.split("-"); return MESES_LONGOS[+n - 1] + " de " + a; };

  // Números das análises dentro do texto: o post guarda {{juro.real}} e a página troca pelo valor do
  // dados/juros_inflacao.json. Assim texto, lista de análises, painel e página principal mostram sempre
  // o mesmo número e o mesmo mês (antes o texto dizia set/2026 e o painel, out/2026).
  function campos(juro) {
    if (!juro || !juro.resumo) return {};
    const r = juro.resumo;
    return {
      "juro.mes": mesLongo(juro.ultimo_mes),        // "outubro de 2026"
      "juro.mes_curto": mesTxt(juro.ultimo_mes),     // "out/2026"
      "juro.selic": num(r.selic_12m) + "%",
      "juro.ipca": num(r.ipca_12m) + "%",
      "juro.real": num(r.juro_real_12m) + "%",
      "juro.media": num(r.juro_real_medio_10a) + "%",
      "juro.vezes_media": num(r.juro_real_12m / r.juro_real_medio_10a),
      "juro.meses_negativos": String(r.meses_juro_real_negativo),
    };
  }
  // Campo sem valor (dado não carregou) fica como está, para o erro aparecer em vez de sumir
  const preenche = (txt, dados) => String(txt ?? "").replace(/\{\{\s*([\w.]+)\s*\}\}/g, (m, k) => (k in dados ? dados[k] : m));

  // Texto do post: parágrafos separados por linha em branco; "## " vira subtítulo, "- " vira lista, "> " vira citação, **negrito**
  function formata(txt) {
    const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/`([^`]+)`/g, "<code>$1</code>");
    // Blocos de código (```python ... ```) saem antes, porque podem ter linhas em branco
    const codigos = [];
    txt = String(txt).replace(/\r\n?/g, "\n").replace(/```(\w*)\n([\s\S]*?)\n```/g, (_, lang, code) => `\n\n[codigo-${codigos.push({ lang, code }) - 1}]\n\n`);
    return txt.split(/\n\s*\n/).map(b => {
      b = b.trim();
      if (!b) return "";
      const c = b.match(/^\[codigo-(\d+)\]$/);
      if (c) {
        const { lang, code } = codigos[+c[1]];
        return `<div class="codigo"><div class="ch"><span class="mono">${esc(lang || "código")}</span><button type="button" class="copiar">Copiar</button></div><pre><code>${esc(code)}</code></pre></div>`;
      }
      if (b === "[dashboard]") return `<div class="painel" id="painel"></div>`;
      if (b.startsWith("## ")) return `<h3>${inline(b.slice(3))}</h3>`;
      if (b.startsWith("> ")) return `<blockquote>${inline(b.replace(/^> ?/gm, ""))}</blockquote>`;
      if (/^- /.test(b)) return `<ul>${b.split(/\n/).map(l => `<li>${inline(l.replace(/^- /, ""))}</li>`).join("")}</ul>`;
      return `<p>${inline(b).replace(/\n/g, "<br>")}</p>`;
    }).join("");
  }

  // Texto puro (sem marcação), para meta description
  const textoPuro = s => String(s ?? "").replace(/```[\s\S]*?```/g, " ").replace(/\[dashboard\]/g, " ").replace(/[#*>`_-]+/g, " ").replace(/\s+/g, " ").trim();

  const TEMA_AN = "Análises";
  const urlDe = p => (p.tema === TEMA_AN ? "/analises/" : "/blog/") + encodeURIComponent(p.slug);
  const linkPratica = u => /^https?:\/\/(www\.)?adrianoarruda\.com\//.test(u || "");

  // ---------- Pedaços da página, iguais no servidor e no navegador ----------
  const cartaoAnalise = p => `
    <a class="an-card" href="${urlDe(p)}">
      <span class="an-tag mono">Painel interativo</span>
      <h2 class="cond">${esc(p.titulo)}</h2>
      ${p.resumo ? `<p>${esc(p.resumo)}</p>` : ""}
      <div class="an-meta mono">${p.fonte ? `<span>Dados: ${esc(p.fonte)}</span>` : ""}<span>Publicada em ${esc(p.publicado)}</span></div>
      <span class="an-abrir">Abrir o painel →</span>
    </a>`;
  const vitrine = posts => posts.length ? `<div class="an-grid">${posts.map(cartaoAnalise).join("")}</div>` : `<p class="vazio">As primeiras análises estão chegando.</p>`;

  // Lista do blog com filtro: tema sem post mostra o aviso, em vez de cair calado em "Todos"
  function listaBlog(posts, ativo) {
    if (!posts.length) return `<p class="vazio">Os primeiros posts estão chegando.</p>`;
    const temas = [...new Set(posts.map(p => p.tema).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
    const vis = posts.filter(p => !ativo || p.tema === ativo);
    const botoes = ["", ...temas, ...(ativo && !temas.includes(ativo) ? [ativo] : [])];
    return (temas.length > 1 || ativo ? `<div class="temas" role="group" aria-label="Filtrar por tema">${botoes.map(t =>
        `<button type="button" data-tema="${esc(t)}" aria-pressed="${t === ativo}">${t ? esc(t) : "Todos"}</button>`).join("")}</div>` : "") +
      (vis.length ? `<div class="lista">${vis.map(p => `
      <a class="item" href="${urlDe(p)}">
        <span class="quando mono">${esc(p.publicado)}</span>
        <div><h2 class="cond">${esc(p.titulo)}</h2>${p.resumo ? `<p>${esc(p.resumo)}</p>` : ""}</div>
        <span class="tema mono">${esc(p.tema)}</span>
      </a>`).join("")}</div>`
        : `<div class="vazio-tema"><p><b>Nenhum post em ${esc(ativo)} ainda.</b></p><p>Os textos desse tema aparecem aqui quando forem publicados.</p><button type="button" class="todos" data-tema="">Ver todos os posts →</button></div>`);
  }

  function artigo(p, modo) {
    return `<article class="post">
      ${p.resumo ? `<p class="lead">${esc(p.resumo)}</p>` : ""}
      ${formata(p.corpo)}
      ${linkPratica(p.fonte_url)
        // Post autoral que aponta para algo do próprio site: é um exemplo, não uma fonte
        ? `<a class="fonte pratica" href="${esc(p.fonte_url.replace(/^https?:\/\/(www\.)?adrianoarruda\.com/, ""))}"><span class="mono">Veja na prática</span><b>${esc(p.fonte || "Abrir")} →</b></a>`
        : `<div class="fonte"><span class="mono">Fonte original${p.fonte ? " · " + esc(p.fonte) : ""}</span><a href="${esc(p.fonte_url)}" target="_blank" rel="noopener noreferrer">${esc(p.fonte_url)}</a></div>`}
      ${modo === "analises" ? `<a class="todos" href="/analises/">Ver todas as análises →</a>` : `<a class="todos" href="/blog/">Ver todos os posts →</a>`}
    </article>`;
  }

  g.BlogTexto = { esc, num, MESES, mesTxt, mesLongo, campos, preenche, formata, textoPuro, TEMA_AN, urlDe, vitrine, listaBlog, artigo };
})(typeof window !== "undefined" ? window : globalThis);
