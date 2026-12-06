// FIAMS Campo · atribuição de fichas: a supervisão distribui imóveis aos alunos
import { html, useState, useMemo } from '../../vendor/preact-htm.js';
import { STATUS } from './logic.js';
import { api } from './store.js';
import { StatusPill, Modal, toast, fmtDate, Empty } from './ui.js';

const nome = (p) => p?.nome || p?.email || 'Aluno';
const primeiro = (p) => nome(p).split(/[\s@]/)[0];
const norm = (s) => (s || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const hoje = () => new Date().toISOString().slice(0, 10);
const NOVO_CAMPO = (i) => /novo \(campo\)/i.test(i.origem || '');
export const fmtPrazo = (d) => (d ? new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) : '');
// prazo vencido: passou da data e a ficha ainda não foi enviada nem aprovada
export const atrasada = (a, ficha) => !!(a.prazo && a.prazo < hoje() && !['enviada', 'aprovada'].includes(ficha?.status));

// situação de uma atribuição: a ficha do aluno para aquele imóvel, se já existir
function Situacao({ ficha, a }) {
  return html`${ficha ? html`<${StatusPill} s=${ficha.status} />` : html`<span class="pill st-nova">Não iniciada</span>`}
    ${a?.prazo && html`<span class=${'prazo' + (atrasada(a, ficha) ? ' late' : '')} title="Prazo">${atrasada(a, ficha) ? 'venceu ' : 'até '}${fmtPrazo(a.prazo)}</span>`}`;
}

export function Atribuicoes({ fichas, profiles, imoveis, atribuicoes, onChanged, podeEditar }) {
  const [modo, setModo] = useState('imovel');
  const [q, setQ] = useState(''); const [fil, setFil] = useState('todos');
  const [sel, setSel] = useState(() => new Set()); const [dlg, setDlg] = useState(null); const [busy, setBusy] = useState(false);
  const atr = atribuicoes || [];
  const alunos = useMemo(() => profiles.filter((p) => p.role === 'aluno').sort((a, b) => nome(a).localeCompare(nome(b))), [profiles]);
  const pmap = useMemo(() => Object.fromEntries(profiles.map((p) => [p.id, p])), [profiles]);
  const porImovel = useMemo(() => { const m = {}; atr.forEach((a) => { (m[a.imovel_id] = m[a.imovel_id] || []).push(a); }); return m; }, [atr]);
  const fichaDe = (imovelId, alunoId) => fichas.find((f) => f.imovel_id === imovelId && f.aluno_id === alunoId);
  const fichasPorImovel = useMemo(() => { const m = {}; fichas.forEach((f) => { (m[f.imovel_id] = m[f.imovel_id] || []).push(f); }); return m; }, [fichas]);
  // fichas que os alunos abriram por conta própria (sem atribuição registrada)
  const soltas = fichas.filter((f) => pmap[f.aluno_id]?.role === 'aluno' && !atr.some((a) => a.imovel_id === f.imovel_id && a.aluno_id === f.aluno_id));

  const ims = (imoveis || []).slice().sort((a, b) => (a.n || 999) - (b.n || 999) || a.id.localeCompare(b.id));
  const FIL = [['todos', 'Todos', ims.length], ['sem', 'Sem atribuição', ims.filter((i) => !porImovel[i.id]).length],
    ['com', 'Atribuídos', ims.filter((i) => porImovel[i.id]).length], ['campo', 'Cadastrados em campo', ims.filter(NOVO_CAMPO).length],
    ['soltas', 'Fichas abertas sem atribuição', new Set(soltas.map((f) => f.imovel_id)).size],
    ...['Monte Castelo', 'João Paulo', 'Filipinho'].map((b) => [b, b, ims.filter((i) => i.bairro === b).length])];
  const list = ims.filter((i) => {
    if (q && !norm(`${i.id} ${i.nome} ${i.endereco} ${i.localidade} ${(porImovel[i.id] || []).map((a) => nome(pmap[a.aluno_id])).join(' ')}`).includes(norm(q))) return false;
    if (fil === 'sem') return !porImovel[i.id];
    if (fil === 'com') return !!porImovel[i.id];
    if (fil === 'campo') return NOVO_CAMPO(i);
    if (fil === 'soltas') return soltas.some((f) => f.imovel_id === i.id);
    if (fil !== 'todos') return i.bairro === fil;
    return true;
  });
  const toggle = (id) => { const s = new Set(sel); s.has(id) ? s.delete(id) : s.add(id); setSel(s); };
  const todosVisiveis = list.length > 0 && list.every((i) => sel.has(i.id));
  const toggleTodos = () => { const s = new Set(sel); list.forEach((i) => (todosVisiveis ? s.delete(i.id) : s.add(i.id))); setSel(s); };

  const remover = async (a) => {
    const f = fichaDe(a.imovel_id, a.aluno_id);
    if (!confirm(`Retirar ${a.imovel_id} de ${nome(pmap[a.aluno_id])}?${f ? '\n\nA ficha que o aluno já abriu continua com ele; só a atribuição é retirada.' : ''}`)) return;
    try { await api.removerAtribuicao(a.id); toast('Atribuição retirada.'); onChanged(); } catch (e) { toast(e.message, 'err'); }
  };
  const registrarSoltas = async () => {
    if (!confirm(`Registrar ${soltas.length} ficha${soltas.length > 1 ? 's abertas' : ' aberta'} pelos alunos como atribuída${soltas.length > 1 ? 's' : ''} a quem as abriu?`)) return;
    setBusy(true);
    try {
      for (const f of soltas) await api.atribuir([f.imovel_id], [f.aluno_id], null, '');
      toast('Fichas registradas como atribuídas.'); onChanged();
    } catch (e) { toast(e.message, 'err'); } finally { setBusy(false); }
  };

  const semAtrib = ims.filter((i) => !porImovel[i.id]).length;
  const naoIniciadas = atr.filter((a) => !fichaDe(a.imovel_id, a.aluno_id)).length;
  const vencidas = atr.filter((a) => atrasada(a, fichaDe(a.imovel_id, a.aluno_id))).length;

  return html`<div class="atrib">
    <div class="narr"><p>${atr.length ? `${atr.length} atribuiç${atr.length > 1 ? 'ões' : 'ão'} para ${new Set(atr.map((a) => a.aluno_id)).size} aluno${new Set(atr.map((a) => a.aluno_id)).size > 1 ? 's' : ''}; ${naoIniciadas} ainda não iniciada${naoIniciadas === 1 ? '' : 's'}${vencidas ? ` e ${vencidas} com prazo vencido` : ''}. ${semAtrib} de ${ims.length} imóveis estão sem ninguém.` : `Nenhum imóvel atribuído ainda. Selecione imóveis na lista e escolha os alunos. O aluno vê a atribuição no início do app e abre a ficha de lá.`}</p>
      ${soltas.length > 0 && html`<p>${soltas.length} ficha${soltas.length > 1 ? 's foram abertas' : ' foi aberta'} pelos próprios alunos sem atribuição.
        ${podeEditar && html`<button class="link" disabled=${busy} onClick=${registrarSoltas}>Registrar como atribuída${soltas.length > 1 ? 's' : ''}</button>`}</p>`}</div>
    <div class="toolbar"><div class="seg sm" role="tablist">${[['imovel', 'Por imóvel'], ['aluno', 'Por aluno']].map(([k, l]) => html`<button role="tab" aria-selected=${modo === k} class=${modo === k ? 'on' : ''} onClick=${() => setModo(k)}>${l}</button>`)}</div>
      ${modo === 'imovel' && html`<input class="search" type="search" placeholder="Buscar imóvel, endereço ou aluno" value=${q} onInput=${(e) => setQ(e.target.value)} aria-label="Buscar" />`}</div>

    ${modo === 'aluno' ? html`<${PorAluno} alunos=${alunos} atr=${atr} imoveis=${imoveis} fichaDe=${fichaDe} remover=${podeEditar && remover} />` : html`
    <div class="chips">${FIL.map(([k, l, n]) => html`<button class=${'chip' + (fil === k ? ' on' : '')} onClick=${() => setFil(k)}>${l} <small>${n}</small></button>`)}</div>
    ${list.length ? html`<div class="panel"><div class="tbl-wrap"><table class="tbl-inv tbl-atr">
      <thead><tr>${podeEditar && html`<th class="ck"><input type="checkbox" checked=${todosVisiveis} onChange=${toggleTodos} aria-label="Selecionar todos os imóveis da lista" /></th>`}<th>Código</th><th>Imóvel</th><th>Atribuído a</th>${podeEditar && html`<th></th>`}</tr></thead>
      <tbody>${list.map((i) => {
        const as = porImovel[i.id] || []; const outras = (fichasPorImovel[i.id] || []).filter((f) => !as.some((a) => a.aluno_id === f.aluno_id));
        return html`<tr class=${sel.has(i.id) ? 'sel' : ''}>
          ${podeEditar && html`<td class="ck"><input type="checkbox" checked=${sel.has(i.id)} onChange=${() => toggle(i.id)} aria-label=${'Selecionar ' + i.id} /></td>`}
          <td class="code">${i.id}${NOVO_CAMPO(i) && html`<br/><span class="pill st-nova">campo</span>`}</td>
          <td class="im"><b>${i.nome}</b><br/><span class="muted small">${[i.endereco, i.localidade || i.bairro].filter(Boolean).join(' · ')}</span></td>
          <td class="at">${as.length || outras.length ? html`<ul class="atr-l">
            ${as.map((a) => html`<li><span class="atr-n">${nome(pmap[a.aluno_id])}</span><${Situacao} ficha=${fichaDe(i.id, a.aluno_id)} a=${a} />
              ${podeEditar && html`<button class="x" onClick=${() => remover(a)} aria-label=${`Retirar de ${nome(pmap[a.aluno_id])}`} title="Retirar atribuição">✕</button>`}
              ${a.observacao && html`<small class="atr-o">${a.observacao}</small>`}</li>`)}
            ${outras.map((f) => html`<li class="solta"><span class="atr-n">${nome(pmap[f.aluno_id])}</span><${StatusPill} s=${f.status} /><small class="muted">abriu sem atribuição</small></li>`)}</ul>`
          : html`<span class="muted small">ninguém</span>`}</td>
          ${podeEditar && html`<td class="ac"><button class="btn ghost sm" onClick=${() => setDlg([i.id])}>Atribuir</button></td>`}</tr>`;
      })}</tbody></table></div></div>`
    : html`<${Empty} title="Nada por aqui" text="Nenhum imóvel com este filtro." />`}
    ${podeEditar && sel.size > 0 && html`<div class="selbar" role="region" aria-label="Imóveis selecionados"><b>${sel.size} imóve${sel.size > 1 ? 'is' : 'l'} selecionado${sel.size > 1 ? 's' : ''}</b>
      <button class="btn ghost sm" onClick=${() => setSel(new Set())}>Limpar</button><button class="btn primary sm" onClick=${() => setDlg([...sel])}>Atribuir a…</button></div>`}`}

    ${dlg && html`<${Atribuir} imovelIds=${dlg} imoveis=${imoveis} alunos=${alunos} atr=${atr} onClose=${() => setDlg(null)}
      onDone=${() => { setDlg(null); setSel(new Set()); onChanged(); }} />`}
  </div>`;
}

function PorAluno({ alunos, atr, imoveis, fichaDe, remover }) {
  const imap = Object.fromEntries((imoveis || []).map((i) => [i.id, i]));
  if (!alunos.length) return html`<${Empty} title="Nenhum aluno" text="Os alunos aparecem aqui assim que criarem conta no app." />`;
  return html`<div class="acards atr-cards">${alunos.map((p) => {
    const as = atr.filter((a) => a.aluno_id === p.id).sort((a, b) => (a.prazo || '9').localeCompare(b.prazo || '9') || a.imovel_id.localeCompare(b.imovel_id));
    const ini = as.filter((a) => fichaDe(a.imovel_id, p.id)).length;
    const env = as.filter((a) => ['enviada', 'aprovada'].includes(fichaDe(a.imovel_id, p.id)?.status)).length;
    return html`<div class="acard">
      <div class="ac-h"><div class="avatar">${nome(p).slice(0, 1).toUpperCase()}</div><div><b>${nome(p)}</b><small>${[p.turma, p.matricula].filter(Boolean).join(' · ') || p.email}</small></div>
        <span class="ac-m" title="Atribuídos">${as.length}</span></div>
      ${as.length ? html`<p class="muted small">${as.length} atribuído${as.length > 1 ? 's' : ''} · ${ini} iniciado${ini === 1 ? '' : 's'} · ${env} enviado${env === 1 ? '' : 's'} ou aprovado${env === 1 ? '' : 's'}</p>
        <ul class="atr-l">${as.map((a) => html`<li><span class="code">${a.imovel_id}</span><span class="atr-n">${imap[a.imovel_id]?.nome || ''}</span><${Situacao} ficha=${fichaDe(a.imovel_id, p.id)} a=${a} />
          ${remover && html`<button class="x" onClick=${() => remover(a)} aria-label=${'Retirar ' + a.imovel_id} title="Retirar atribuição">✕</button>`}</li>`)}</ul>`
      : html`<p class="muted small">Nenhum imóvel atribuído.</p>`}</div>`;
  })}</div>
  <p class="hint">Para atribuir, use a vista Por imóvel: marque os imóveis e toque em Atribuir a…</p>`;
}

function Atribuir({ imovelIds, imoveis, alunos, atr, onClose, onDone }) {
  const [esc, setEsc] = useState(() => new Set(imovelIds.length === 1 ? atr.filter((a) => a.imovel_id === imovelIds[0]).map((a) => a.aluno_id) : []));
  const ja = new Set(imovelIds.length === 1 ? atr.filter((a) => a.imovel_id === imovelIds[0]).map((a) => a.aluno_id) : []);
  const um = imovelIds.length === 1 ? atr.find((a) => a.imovel_id === imovelIds[0]) : null;
  const [prazo, setPrazo] = useState(um?.prazo || ''); const [obs, setObs] = useState(um?.observacao || '');
  const [q, setQ] = useState(''); const [busy, setBusy] = useState(false);
  const imap = Object.fromEntries((imoveis || []).map((i) => [i.id, i]));
  const carga = (id) => atr.filter((a) => a.aluno_id === id).length;
  const toggle = (id) => { const s = new Set(esc); s.has(id) ? s.delete(id) : s.add(id); setEsc(s); };
  const lista = alunos.filter((p) => !q || norm(`${p.nome} ${p.email} ${p.turma}`).includes(norm(q)));
  const novos = [...esc];
  const go = async (e) => {
    e.preventDefault();
    if (!novos.length) return toast('Escolha pelo menos um aluno.', 'err');
    setBusy(true);
    try {
      await api.atribuir(imovelIds, novos, prazo, obs.trim());
      toast(`${imovelIds.length > 1 ? imovelIds.length + ' imóveis atribuídos' : imovelIds[0] + ' atribuído'} a ${novos.length > 1 ? novos.length + ' alunos' : primeiro(alunos.find((a) => a.id === novos[0]))}.`);
      onDone();
    } catch (er) { toast(er.message, 'err'); setBusy(false); }
  };
  const titulo = imovelIds.length === 1 ? `Atribuir ${imovelIds[0]}` : `Atribuir ${imovelIds.length} imóveis`;
  return html`<${Modal} title=${titulo} onClose=${onClose}><form class="form" onSubmit=${go}>
    <p class="hint">${imovelIds.length === 1 ? imap[imovelIds[0]]?.nome : imovelIds.slice(0, 8).join(', ') + (imovelIds.length > 8 ? ` e mais ${imovelIds.length - 8}` : '')}</p>
    <p class="hint">Marque um ou mais alunos (uma dupla, por exemplo). Cada aluno preenche a própria ficha do imóvel.</p>
    ${alunos.length > 6 && html`<input type="search" placeholder="Buscar aluno ou turma" value=${q} onInput=${(e) => setQ(e.target.value)} aria-label="Buscar aluno" />`}
    ${alunos.length ? html`<ul class="pick-al">${lista.map((p) => html`<li><label class=${esc.has(p.id) ? 'on' : ''}>
      <input type="checkbox" checked=${esc.has(p.id)} disabled=${ja.has(p.id)} onChange=${() => toggle(p.id)} />
      <span><b>${nome(p)}</b><small>${[p.turma, `${carga(p.id)} atribuído${carga(p.id) === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}${ja.has(p.id) ? ' · já atribuído' : ''}</small></span></label></li>`)}</ul>`
    : html`<p class="banner warn">Nenhum aluno cadastrado ainda.</p>`}
    <label>Prazo (opcional)<input type="date" value=${prazo} onInput=${(e) => setPrazo(e.target.value)} /></label>
    <label>Orientação para o aluno (opcional)<textarea rows="2" value=${obs} onInput=${(e) => setObs(e.target.value)} placeholder="Ex.: confirmar a numeração; fotografar a fachada lateral."></textarea></label>
    ${imovelIds.length === 1 && ja.size > 0 && html`<p class="hint">Quem já tem o imóvel aparece marcado; prazo e orientação valem para todos os marcados.</p>`}
    <div class="actions"><button type="button" class="btn ghost" onClick=${onClose}>Cancelar</button>
      <button class="btn primary" disabled=${busy || !novos.length}>${busy ? 'Atribuindo…' : 'Atribuir'}</button></div></form></${Modal}>`;
}

// ---------------------------------------------------------------- lado do aluno
export function MinhasAtribuicoes({ atribuicoes, fichas, imoveis, onStart }) {
  const imap = Object.fromEntries((imoveis || []).map((i) => [i.id, i]));
  const pend = (atribuicoes || []).filter((a) => !fichas.some((f) => f.imovel_id === a.imovel_id))
    .sort((a, b) => (a.prazo || '9').localeCompare(b.prazo || '9') || a.imovel_id.localeCompare(b.imovel_id));
  const [busy, setBusy] = useState('');
  if (!pend.length) return null;
  const start = async (a) => { setBusy(a.id); try { await onStart(a.imovel_id); } catch (e) { toast(e.message, 'err'); setBusy(''); } };
  return html`<section class="minhas-atr"><h2>Atribuídos a você <small>${pend.length} a iniciar</small></h2>
    <div class="cards">${pend.map((a) => { const im = imap[a.imovel_id] || {}; return html`<div class="fcard atr">
      <div class="fc-h"><span class="code">${a.imovel_id}</span><span class="pill st-nova">Não iniciada</span></div>
      <h3>${im.nome || a.imovel_id}</h3><p class="muted">${[im.endereco, im.localidade || im.bairro].filter(Boolean).join(' · ')}</p>
      ${a.prazo && html`<p class=${'prazo' + (atrasada(a) ? ' late' : '')}>${atrasada(a) ? 'Prazo vencido em ' : 'Prazo: '}${fmtDate(a.prazo + 'T12:00:00')}</p>`}
      ${a.observacao && html`<p class="atr-obs"><b>Orientação:</b> ${a.observacao}</p>`}
      <div class="actions left">${im.lat && html`<a class="btn ghost sm" target="_blank" rel="noopener" href=${`https://www.google.com/maps/dir/?api=1&destination=${im.lat},${im.lon}`}>Como chegar</a>`}
        <button class="btn primary sm" disabled=${busy === a.id} onClick=${() => start(a)}>${busy === a.id ? 'Criando…' : 'Iniciar ficha'}</button></div></div>`; })}</div></section>`;
}
