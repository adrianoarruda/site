// Formulário "Vamos conversar?" da página principal (10/12/2026).
// O site não mostra e-mail nem telefone (decisão do Adriano): a mensagem fica guardada no banco e aparece
// na Área privada (/privado/, card "Mensagens do site").
// POST {nome, contato, mensagem, site}: público, com as mesmas proteções dos comentários (campo escondido,
//   limite por endereço guardado só como hash por 1 dia, tamanho máximo).
// GET (sessão pessoal ou x-senha do PC): lista. PATCH ?id= (sessão pessoal ou x-senha): marca como lida.
import { createHash } from "node:crypto";
import { sql, confere, perfilDe, ipDe } from "./_sessao.js";

const MAX_POR_HORA = 3;
const limpa = (v, max) => String(v ?? "").replace(/\r\n/g, "\n").trim().slice(0, max);
const corpoDe = req => (typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {}));
const resumoDoIp = req => createHash("sha256").update((process.env.SESSAO_SEGREDO || "") + "contato" + ipDe(req)).digest("hex").slice(0, 32);
const negado = async res => { await new Promise(r => setTimeout(r, 800)); return res.status(401).json({ erro: "Acesso negado" }); };

let pronto = false;
async function prepara() {
  if (pronto) return;
  await sql`create table if not exists contatos (id serial primary key, nome text not null, contato text not null default '',
    mensagem text not null, lida boolean not null default false, criado timestamptz not null default now())`;
  await sql`create table if not exists contatos_envios (ip text not null, quando timestamptz not null default now())`;
  pronto = true;
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex");
  try {
    await prepara();
    const dono = perfilDe(req) === "pessoal" || confere(process.env.LINKS_SENHA, req.headers["x-senha"]);

    if (req.method === "POST") {
      const b = corpoDe(req);
      if (limpa(b.site, 200)) return res.status(200).json({ ok: true }); // campo escondido: só robô preenche
      const nome = limpa(b.nome, 80), contato = limpa(b.contato, 160), mensagem = limpa(b.mensagem, 3000);
      if (nome.length < 2) return res.status(400).json({ erro: "Escreva o seu nome." });
      if (mensagem.length < 10) return res.status(400).json({ erro: "Escreva a mensagem (pelo menos algumas palavras)." });
      if (!contato) return res.status(400).json({ erro: "Deixe um jeito de eu responder: e-mail, LinkedIn ou telefone." });
      if ((mensagem.match(/https?:\/\//gi) || []).length > 3) return res.status(400).json({ erro: "No máximo 3 links por mensagem." });
      const ip = resumoDoIp(req);
      await sql`delete from contatos_envios where quando < now() - interval '1 day'`;
      const [r] = await sql`select count(*)::int as n from contatos_envios where ip = ${ip} and quando > now() - interval '1 hour'`;
      if (r.n >= MAX_POR_HORA) return res.status(429).json({ erro: "Muitas mensagens seguidas. Tente de novo daqui a pouco." });
      await sql`insert into contatos_envios (ip) values (${ip})`;
      await sql`insert into contatos (nome, contato, mensagem) values (${nome}, ${contato}, ${mensagem})`;
      return res.status(201).json({ ok: true });
    }

    if (!dono) return negado(res);
    if (req.method === "GET") {
      const contatos = await sql`select id, nome, contato, mensagem, lida,
          to_char(criado at time zone 'America/Sao_Paulo', 'DD/MM/YYYY "às" HH24:MI') as quando
        from contatos order by criado desc limit 50`;
      return res.status(200).json({ contatos, novas: contatos.filter(c => !c.lida).length });
    }
    if (req.method === "PATCH") {
      await sql`update contatos set lida = true where id = ${parseInt(req.query.id, 10) || 0}`;
      return res.status(200).json({ ok: true });
    }
    res.setHeader("Allow", "GET, POST, PATCH");
    return res.status(405).json({ erro: "Método não aceito" });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ erro: "Erro no banco de dados" });
  }
}
