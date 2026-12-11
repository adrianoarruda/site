// Páginas do blog e das análises já prontas no HTML (10/12/2026, correção pedida na análise externa).
// Antes, /blog/, /analises/ e cada post abriam com "Carregando…" e título genérico, e o conteúdo chegava depois
// pelo JavaScript. Agora esta função monta a página no servidor: título, descrição, Open Graph, Twitter Card,
// endereço canônico, o topo e o conteúdo (lista, vitrine ou post) saem no HTML. O script da página só liga
// o painel interativo, o filtro e os comentários.
// Rotas (vercel.json): /blog/ → ?modo=blog · /blog/<slug> → ?modo=blog&slug= · /analises/ e /analises/<slug> → ?modo=analises
// O modelo é blog/modelo.html (a mesma página funciona sozinha, buscando tudo pela API, se for aberta direto).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { sql } from "./_sessao.js";
import "../blog/texto.js";

const T = globalThis.BlogTexto;
const SITE = "https://www.adrianoarruda.com";
const MODELO = readFileSync(join(process.cwd(), "blog", "modelo.html"), "utf8");
const lerJuro = () => { try { return JSON.parse(readFileSync(join(process.cwd(), "dados", "juros_inflacao.json"), "utf8")); } catch (e) { return null; } };
const JURO = lerJuro();
const CAMPOS = T.campos(JURO);
const OG_PADRAO = "/og/padrao.png";
const OG_PAINEL = { "juro-real": "/og/juro-real.png", "bancos": "/og/bancos.png" };

const limpa = (v, max) => String(v ?? "").trim().slice(0, max);
const corta = (s, n) => (s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : s);
// Números das análises ({{juro.real}} etc.) entram já preenchidos em título, resumo e texto
const preenche = p => ({ ...p, titulo: T.preenche(p.titulo, CAMPOS), resumo: T.preenche(p.resumo, CAMPOS), corpo: p.corpo == null ? p.corpo : T.preenche(p.corpo, CAMPOS) });

function metas({ titulo, descricao, url, imagem, tipo = "website", publicado }) {
  const e = T.esc, img = SITE + imagem;
  return `<link rel="canonical" href="${e(SITE + url)}">
<meta property="og:site_name" content="Adriano Arruda">
<meta property="og:locale" content="pt_BR">
<meta property="og:type" content="${tipo}">
<meta property="og:title" content="${e(titulo)}">
<meta property="og:description" content="${e(descricao)}">
<meta property="og:url" content="${e(SITE + url)}">
<meta property="og:image" content="${e(img)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${e(titulo)}">
<meta name="twitter:description" content="${e(descricao)}">
<meta name="twitter:image" content="${e(img)}">${publicado ? `\n<meta property="article:published_time" content="${e(publicado)}">` : ""}`;
}

// Troca o conteúdo de um elemento pelo id (o modelo tem um elemento de cada)
const troca = (html, id, novo, tag) => {
  const rx = new RegExp(`(<${tag}\\b[^>]*\\bid="${id}"[^>]*>)[\\s\\S]*?(</${tag}>)`);
  if (!rx.test(html)) throw new Error("modelo sem #" + id);
  return html.replace(rx, (_, a, b) => a + novo + b);
};

function monta(o) {
  let h = MODELO;
  h = h.replace(/<title>[\s\S]*?<\/title>/, () => `<title>${T.esc(o.tituloAba)}</title>`);
  h = h.replace(/<meta name="description"[^>]*>/, () => `<meta name="description" content="${T.esc(o.descricao)}">\n${metas({ titulo: o.tituloOg || o.tituloAba, descricao: o.descricao, url: o.url, imagem: o.imagem, tipo: o.tipo, publicado: o.publicadoIso })}`);
  h = troca(h, "crumb", o.crumb, "div");
  h = troca(h, "titulo", o.titulo, "h1");
  if (o.tituloPost) h = h.replace('id="titulo"', 'id="titulo" style="font-size:clamp(44px, 7vw, 88px)"');
  h = troca(h, "sub", o.sub || "", "p");
  if (!o.sub) h = h.replace(/(<p\b[^>]*id="sub")/, "$1 hidden");
  h = troca(h, "meta", o.meta || "", "div");
  if (o.meta) h = h.replace(/(<div\b[^>]*id="meta"[^>]*?)\s+hidden/, "$1");
  // #conteudo tem divs dentro: troca o que está entre os marcadores <!--C--> e <!--/C--> do modelo
  if (!/<!--C-->[\s\S]*?<!--\/C-->/.test(h)) throw new Error("modelo sem marcadores do conteúdo");
  h = h.replace(/<!--C-->[\s\S]*?<!--\/C-->/, () => o.conteudo);
  if (o.rodape) h = troca(h, "rodape", o.rodape, "div");
  // Dados para o script da página não buscar de novo o que já está na tela
  const pre = JSON.stringify(o.pre).replace(/</g, "\\u003c");
  h = h.replace("<!--PRE-->", () => `<script>window.__PRE__ = ${pre};</script>`);
  return h;
}

const ISO = d => { const m = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(d || ""); return m ? `${m[3]}-${m[2]}-${m[1]}` : ""; };

export default async function handler(req, res) {
  const modo = req.query.modo === "analises" ? "analises" : "blog";
  const slug = limpa(req.query.slug, 120).replace(/\/$/, "");
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  try {
    if (slug && slug !== "index.html") {
      const [p0] = await sql`select slug, titulo, resumo, corpo, tema, fonte, fonte_url, dashboard,
          to_char(publicado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY') as publicado
        from posts where slug = ${slug} and status = 'publicado'`;
      if (!p0) {
        res.setHeader("Cache-Control", "public, s-maxage=60");
        return res.status(404).send(monta({
          tituloAba: "Post não encontrado · Adriano Arruda", descricao: "Este post pode ter saído do ar.", url: modo === "analises" ? "/analises/" : "/blog/", imagem: OG_PADRAO,
          crumb: modo === "analises" ? `<a href="/analises/">Análises</a>` : `<a href="/blog/">Blog</a>`,
          titulo: `Post não<br><span class="dim">encontrado</span>`, sub: "Ele pode ter saído do ar.",
          conteudo: modo === "analises" ? `<a class="todos" href="/analises/">Ver todas as análises →</a>` : `<a class="todos" href="/blog/">Ver todos os posts →</a>`,
          pre: { modo, tipo: "nada" },
        }).replace("<head>", '<head>\n<meta name="robots" content="noindex">'));
      }
      const p = preenche(p0);
      const certo = p.tema === T.TEMA_AN ? "analises" : "blog";
      if (certo !== modo) { res.setHeader("Location", T.urlDe(p)); return res.status(308).end(); }
      res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=3600");
      const descricao = corta(p.resumo || T.textoPuro(p.corpo), 200);
      return res.status(200).send(monta({
        tituloAba: p.titulo + " · Adriano Arruda", tituloOg: p.titulo, descricao, url: T.urlDe(p), tipo: "article", publicadoIso: ISO(p.publicado),
        imagem: OG_PAINEL[p.dashboard] || OG_PADRAO,
        crumb: modo === "analises" ? `<a href="/analises/">Análises</a>` : `<a href="/blog/">Blog</a>`,
        titulo: T.esc(p.titulo), tituloPost: true, sub: "",
        meta: `<span>${T.esc(p.publicado)}</span>${p.tema ? `<span class="tema">${T.esc(p.tema)}</span>` : ""}`,
        conteudo: T.artigo(p, modo),
        rodape: modo === "analises" ? "Adriano Arruda · análises" : "",
        pre: { modo, tipo: "post", post: { slug: p.slug, dashboard: p.dashboard } },
      }));
    }

    res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=3600");
    if (modo === "analises") {
      const posts = (await sql`select slug, titulo, resumo, tema, fonte, dashboard,
          to_char(publicado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY') as publicado
        from posts where status = 'publicado' and tema = ${T.TEMA_AN} order by publicado_em desc limit 50`).map(preenche);
      return res.status(200).send(monta({
        tituloAba: "Análises · Adriano Arruda", tituloOg: "Pergunte aos dados · análises de Adriano Arruda",
        descricao: "Painéis interativos com dados públicos, feitos em Python: juro real, balanços dos grandes bancos e mais. Cada número tem o código que o gerou.",
        url: "/analises/", imagem: OG_PADRAO,
        crumb: "Análises", titulo: `Pergunte<br><span class="dim">aos dados</span>`,
        sub: "Painéis interativos com dados públicos, feitos em Python. Cada número tem o código que o gerou.",
        conteudo: T.vitrine(posts), rodape: "Adriano Arruda · análises",
        pre: { modo, tipo: "vitrine" },
      }));
    }

    const todos = (await sql`select slug, titulo, resumo, tema, fonte, dashboard,
        to_char(publicado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY') as publicado
      from posts where status = 'publicado' order by publicado_em desc limit 50`).map(preenche);
    const posts = todos.filter(p => p.tema !== T.TEMA_AN);
    const ativo = limpa(req.query.tema, 40);
    if (ativo === T.TEMA_AN) { res.setHeader("Location", "/analises/"); return res.status(308).end(); }
    return res.status(200).send(monta({
      tituloAba: ativo ? `${ativo} · Blog · Adriano Arruda` : "Blog · Adriano Arruda", tituloOg: "O que estou lendo · blog de Adriano Arruda",
      descricao: "O que eu estou lendo sobre dados, design, desenvolvimento e IA, com a minha leitura de cada assunto.",
      url: "/blog/" + (ativo ? "?tema=" + encodeURIComponent(ativo) : ""), imagem: OG_PADRAO,
      crumb: "Blog", titulo: `O que estou<br><span class="dim">lendo</span>`,
      sub: "Dados, design, desenvolvimento e IA: o que chamou a minha atenção e o que eu acho disso.",
      conteudo: T.listaBlog(posts, ativo), pre: { modo, tipo: "lista", posts, ativo },
    }));
  } catch (e) {
    console.error(e);
    // Sem banco: entrega o modelo puro, que tenta buscar tudo pela API no navegador
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).send(MODELO.replace("<!--PRE-->", ""));
  }
}
