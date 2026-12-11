# Adriano Arruda · site pessoal

Site pessoal: dados, design, desenvolvimento e IA.

Página estática (HTML, CSS e JavaScript, sem build). Os números da análise de juro real vêm de dados públicos do Banco Central (SGS 4390 e 433), tratados em Python.

Para ver localmente, abra o `index.html` no navegador.

## Como as páginas são montadas (desde 10/12/2026)

- `/blog/`, `/analises/` e cada post saem prontos do servidor (`api/render.js`, rotas no `vercel.json`): título, descrição, Open Graph, Twitter Card, endereço canônico e conteúdo já vêm no HTML. O modelo da página é `blog/modelo.html`; as funções de texto ficam em `blog/texto.js` (as mesmas no servidor e no navegador).
- Números das análises dentro dos textos são campos, como `{{juro.real}}` ou `{{juro.mes}}`, preenchidos com `dados/juros_inflacao.json`, o mesmo arquivo do painel e da página principal. Campos: `juro.mes`, `juro.mes_curto`, `juro.selic`, `juro.ipca`, `juro.real`, `juro.media`, `juro.vezes_media`, `juro.meses_negativos`.
- `analises/juros_inflacao.py` (GitHub Actions, todo mês) atualiza o JSON e também os números escritos na página principal (`data-juro`).
- Imagens de compartilhamento em `og/` (1200×630). PDF do currículo em `curriculo/adriano-arruda-curriculo.pdf`.
- Contato: formulário da página principal grava em `api/contato.js` (o site não mostra e-mail nem telefone).
