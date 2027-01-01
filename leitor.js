/* ===== LEITOR DE CÓDIGO DE BARRAS (01/01/2027) =====
   Funcionalidade extra paga (R$ 19,90) dentro do Controle da Lojinha.
   Sem o leitor, o botão aparece com cadeado no cadastro/edição do produto e na
   Nova venda, e o toque abre o convite pra desbloquear.
   Com o leitor, a câmera lê o código: no cadastro preenche o campo; na venda
   acha o produto e já abre a quantidade.

   QUEM LIBERA: o mesmo caminho dos outros módulos. O painel responde pelo e-mail
   da compra com a lista de produtos (ativacao.js, campo p), e o leitor está
   liberado quando essa lista traz o produto do leitor (ou o painel manda
   leitor: true). O ativacao.js guarda isso junto do estado da ativação
   (lucronamao_ativacao.leitor) e avisa pelo evento ativacao-produtos.
   Nada aqui grava no lucronamao_v1 além do campo opcional codigoBarras do produto.

   LEITURA: usa o leitor nativo do navegador (BarcodeDetector, Chrome do Android)
   quando ele conhece os formatos; senão (iPhone/Safari) usa o ZXing, guardado em
   vendor/ e baixado só quando a câmera abre. Tudo no aparelho, sem serviço pago. */
(function () {
  'use strict';

  /* Link do checkout do leitor na Cakto. Trocar aqui quando o checkout estiver criado. */
  var CHECKOUT_LEITOR_URL = 'https://pay.cakto.com.br/c8mvdez';   /* Leitor de Código de Barras, R$ 19,90 */
  var PRECO = 'R$ 19,90';
  var PRODUTO_LEITOR = /leitor|c[oó]digo de barras/i;
  var CHAVE_ATIV = 'lucronamao_ativacao';
  var BASE = (document.currentScript && document.currentScript.src || location.href).replace(/[^\/]*$/, '');
  var ZXING_SRC = BASE + 'vendor/zxing-library-0.21.3.min.js';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  /* código guardado: só caracteres válidos de código de barras (EAN/UPC/Code39/Code128), até 64 chars */
  function limpar(c) { return String(c == null ? '' : c).replace(/\s+/g, '').replace(/[^0-9A-Za-z\-_.\/+$%]/g, '').slice(0, 64); }
  /* pra comparar: UPC-A (12 dígitos) e o mesmo código lido como EAN-13 (com 0 na frente) batem */
  function chave(c) {
    var s = limpar(c).toUpperCase();
    if (/^\d{12}$/.test(s)) s = '0' + s;
    return s;
  }

  /* ---------- liberado ou não ---------- */
  function liberado() {
    var a = window.Ativacao, st = null;
    try { st = JSON.parse(localStorage.getItem(CHAVE_ATIV) || 'null'); } catch (e) {}
    if ((a && a.estado === 'bloqueado') || (st && st.estado === 'bloqueado')) return false;
    if (a && a.leitor === true) return true;
    if (st && st.leitor === true) return true;
    var p = (a && Array.isArray(a.produtos)) ? a.produtos : (st && Array.isArray(st.p) ? st.p : []);
    return p.some(function (n) { return PRODUTO_LEITOR.test(String(n)); });
  }

  /* ---------- produtos ---------- */
  function produtos() {
    try { return (D.dados && Array.isArray(D.dados.produtos)) ? D.dados.produtos : []; } catch (e) { return []; }
  }
  function acharPorCodigo(c) {
    var k = chave(c); if (!k) return null;
    return produtos().filter(function (p) { return p && p.codigoBarras && chave(p.codigoBarras) === k; })[0] || null;
  }
  function outroComCodigo(c, idAtual) {
    var k = chave(c); if (!k) return null;
    return produtos().filter(function (p) {
      return p && p.codigoBarras && chave(p.codigoBarras) === k && String(p.id) !== String(idAtual == null ? '' : idAtual);
    })[0] || null;
  }
  /* a busca por produto também acha pelos números do código */
  function bateBusca(p, termo) {
    var t = limpar(termo); if (!t || !p || !p.codigoBarras) return false;
    return limpar(p.codigoBarras).toUpperCase().indexOf(t.toUpperCase()) >= 0;
  }

  /* ---------- ícones ---------- */
  var ICO_BARRAS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5v14M6 5v14M9.5 5v14M12 5v14M15 5v14M18 5v14M21 5v14"/></svg>';
  var ICO_CADEADO = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/></svg>';
  var ICO_X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

  /* ---------- pedaços de tela usados pelo Controle ---------- */
  /* cadastro/edição do produto. idAtual: id do produto em edição (ou vazio) */
  function campoProduto(p, idAtual) {
    if (!liberado()) {
      return '<button type="button" class="leitor-btn travado" id="leitorBtnProduto" data-leitor="travado" onclick="Leitor.tocarProduto()">' +
        '<span class="lb-ico">' + ICO_BARRAS + '</span><span class="lb-txt">Ler código de barras</span>' +
        '<span class="lb-cad" aria-label="bloqueado">' + ICO_CADEADO + '</span></button>';
    }
    var v = p && p.codigoBarras ? limpar(p.codigoBarras) : (prefill || '');
    prefill = '';
    return '<label for="pCodigo">código de barras <span class="opcional">(opcional)</span></label>' +
      '<div class="leitor-linha"><input id="pCodigo" value="' + esc(v) + '" inputmode="numeric" autocomplete="off" ' +
      'placeholder="bipe ou digite o código" data-id="' + esc(idAtual || '') + '" oninput="Leitor.conferirCampo()">' +
      '<button type="button" class="leitor-btn" id="leitorBtnProduto" data-leitor="livre" onclick="Leitor.tocarProduto()" aria-label="Ler código de barras com a câmera">' +
      '<span class="lb-ico">' + ICO_BARRAS + '</span></button></div>' +
      '<div class="leitor-aviso oculto" id="pCodigoAviso" aria-live="polite"></div>';
  }
  var prefill = '';

  function botaoVenda() {
    var livre = liberado();
    return '<button type="button" class="leitor-btn venda' + (livre ? '' : ' travado') + '" id="leitorBtnVenda" data-leitor="' + (livre ? 'livre' : 'travado') + '" onclick="Leitor.tocarVenda()">' +
      '<span class="lb-ico">' + ICO_BARRAS + '</span><span class="lb-txt">Ler código de barras do produto</span>' +
      (livre ? '' : '<span class="lb-cad" aria-label="bloqueado">' + ICO_CADEADO + '</span>') + '</button>';
  }

  /* valor do campo na hora de salvar. Sem o campo na tela (leitor bloqueado, ou
     cadastro do primeiro acesso), mantém o código que o produto já tinha. */
  function codigoDoForm(idAtual) {
    var el = document.getElementById('pCodigo');
    if (el) return limpar(el.value);
    if (idAtual) {
      var p = produtos().filter(function (x) { return String(x.id) === String(idAtual); })[0];
      return p && p.codigoBarras ? limpar(p.codigoBarras) : '';
    }
    return '';
  }
  function aplicarNoProduto(p, codigo) {
    if (!p) return;
    if (codigo) p.codigoBarras = codigo; else delete p.codigoBarras;
  }
  /* antes de salvar: código repetido em outro produto não salva */
  function validarForm(idAtual) {
    var el = document.getElementById('pCodigo'); if (!el) return true;
    var c = limpar(el.value); if (!c) return true;
    var outro = outroComCodigo(c, idAtual);
    if (!outro) return true;
    conferirCampo();
    try { toast('Esse código de barras já está no produto "' + outro.nome + '"'); } catch (e) {}
    try { el.focus({ preventScroll: true }); } catch (e) {}
    return false;
  }
  function conferirCampo() {
    var el = document.getElementById('pCodigo'), av = document.getElementById('pCodigoAviso');
    if (!el || !av) return;
    var c = limpar(el.value), outro = c ? outroComCodigo(c, el.getAttribute('data-id')) : null;
    if (outro) {
      av.className = 'leitor-aviso';
      av.textContent = 'Esse código já está no produto "' + outro.nome + '".';
    } else { av.className = 'leitor-aviso oculto'; av.textContent = ''; }
  }

  /* ---------- janela por cima (não mexe no modal do app) ---------- */
  var pilha = [];
  function abrirJanela(id, html, classe) {
    fecharJanela(id);
    var f = document.createElement('div');
    f.className = 'leitor-fundo' + (classe ? ' ' + classe : '');
    f.id = id;
    f.innerHTML = html;
    f.addEventListener('click', function (e) { if (e.target === f) fecharJanela(id); });
    document.body.appendChild(f);
    pilha.push(id);
    var foco = f.querySelector('[data-foco]') || f.querySelector('button, input, a');
    if (foco) setTimeout(function () { try { foco.focus({ preventScroll: true }); } catch (e) {} }, 50);
    return f;
  }
  function fecharJanela(id) {
    var f = document.getElementById(id);
    if (f && f.parentNode) f.parentNode.removeChild(f);
    pilha = pilha.filter(function (x) { return x !== id; });
    if (id === 'leitorCamera') pararCamera();
  }
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || !pilha.length) return;
    e.stopPropagation();
    fecharJanela(pilha[pilha.length - 1]);
  }, true);

  /* ---------- convite pra desbloquear ---------- */
  function checkout() {
    var u = CHECKOUT_LEITOR_URL;
    if (!u || u.indexOf('PENDING') >= 0) return u;
    return u + (u.indexOf('?') >= 0 ? '&' : '?') + 'utm_source=app&utm_medium=leitor';
  }
  function abrirConvite() {
    var pronto = CHECKOUT_LEITOR_URL.indexOf('PENDING') < 0;
    abrirJanela('leitorConvite',
      '<div class="leitor-folha" role="dialog" aria-modal="true" aria-labelledby="leitorConviteTit">' +
        '<button type="button" class="leitor-x" onclick="Leitor.fecharConvite()" aria-label="fechar">' + ICO_X + '</button>' +
        '<div class="lc-ico">' + ICO_BARRAS + '<span class="lc-cad">' + ICO_CADEADO + '</span></div>' +
        '<h3 id="leitorConviteTit">Leitor de Código de Barras</h3>' +
        '<p class="lc-txt">Aponte a câmera para o código de barras do produto para cadastrar ou lançar a venda na hora, sem digitar.</p>' +
        '<div class="lc-preco">' + PRECO + '<small>pagamento único</small></div>' +
        '<a class="btn lc-comprar" id="leitorComprar" data-foco href="' + esc(checkout()) + '" target="_blank" rel="noopener"' + (pronto ? '' : ' data-pendente="1"') + '>Desbloquear Leitor de Código de Barras</a>' +
        '<button type="button" class="lc-ja" id="leitorAtualizar" onclick="Leitor.atualizarAcesso()">Já comprei? Atualizar acesso</button>' +
        '<div class="lc-status" id="leitorStatus" aria-live="polite"></div>' +
      '</div>');
  }
  function status(msg) { var s = document.getElementById('leitorStatus'); if (s) s.textContent = msg; }

  /* "Já comprei? Atualizar acesso": confere de novo o e-mail da compra no painel,
     do mesmo jeito que o app faz quando ela volta de uma compra. Não mexe nos dados. */
  function atualizarAcesso() {
    var A = window.Ativacao;
    status('Conferindo sua compra...');
    if (liberado()) { liberou(); return; }
    if (!A) { status('Não deu pra conferir agora. Feche e abra o app de novo.'); return; }
    if (A.estado === 'ativo' && A.conferirCompra) {
      A.conferirCompra();
      var inicio = Date.now();
      (function esperar() {
        if (liberado()) { liberou(); return; }
        if (Date.now() - inicio > 12000) { status('Ainda não achamos a compra do leitor neste e-mail. Se você acabou de comprar, espere uns minutos e toque de novo.'); return; }
        setTimeout(esperar, 700);
      })();
      return;
    }
    if (A.liberar && A.estado !== 'bloqueado') {
      fecharJanela('leitorConvite');
      A.liberar({ procura: PRODUTO_LEITOR });
      return;
    }
    status('Não deu pra conferir agora. Feche e abra o app de novo.');
  }
  function liberou() {
    fecharJanela('leitorConvite');
    redesenhar();
    try { toast('Leitor de Código de Barras liberado ✓', true); } catch (e) {}
  }
  /* chegou produto novo do e-mail: se o leitor entrou, tira os cadeados */
  document.addEventListener('ativacao-produtos', function () {
    if (liberado() && document.getElementById('leitorConvite')) { liberou(); return; }
    redesenhar();
  });
  function redesenhar() {
    try {
      var fundo = document.getElementById('modalFundo');
      if (fundo && fundo.classList.contains('aberto')) {
        if (document.getElementById('pNome') && document.getElementById('leitorBtnProduto')) {
          /* formulário aberto com algo digitado: só troca o botão, sem apagar o que ela escreveu */
          trocarBotaoProduto();
        } else if (document.getElementById('vendaLista') && document.getElementById('leitorBtnVenda')) {
          var b = document.getElementById('leitorBtnVenda');
          b.outerHTML = botaoVenda();
        }
      }
    } catch (e) {}
  }
  function trocarBotaoProduto() {
    var b = document.getElementById('leitorBtnProduto'); if (!b) return;
    if (liberado() && b.getAttribute('data-leitor') === 'travado') {
      var tmp = document.createElement('div');
      tmp.innerHTML = campoProduto(null, '');
      var pai = b.parentNode;
      while (tmp.firstChild) pai.insertBefore(tmp.firstChild, b);
      pai.removeChild(b);
    }
  }

  function tocarProduto() {
    if (!liberado()) { abrirConvite(); return; }
    abrirCamera(function (cod) { recebeuNoProduto(cod); });
  }
  function tocarVenda() {
    if (!liberado()) { abrirConvite(); return; }
    abrirCamera(function (cod) { recebeuNaVenda(cod); });
  }

  function recebeuNoProduto(cod) {
    var el = document.getElementById('pCodigo');
    if (!el) return;
    el.value = limpar(cod);
    conferirCampo();
    var outro = outroComCodigo(cod, el.getAttribute('data-id'));
    try { toast(outro ? 'Código lido, mas já está em outro produto' : 'Código lido: ' + limpar(cod)); } catch (e) {}
  }

  var ultimoCodigoNaoAchado = '';
  function recebeuNaVenda(cod) {
    var limpo = limpar(cod);
    if (!limpo) { try { toast('Código de barras inválido'); } catch (e) {} return; }
    var p = acharPorCodigo(limpo);
    if (p) {
      try { Venda.escolheu(p.id); toast(p.nome + ' · código lido'); } catch (e) {}
      return;
    }
    ultimoCodigoNaoAchado = limpo;
    abrirJanela('leitorNaoAchou',
      '<div class="leitor-folha" role="dialog" aria-modal="true" aria-labelledby="leitorNaoAchouTit">' +
        '<button type="button" class="leitor-x" id="leitorNaoAchouX" aria-label="fechar">' + ICO_X + '</button>' +
        '<h3 id="leitorNaoAchouTit">Produto não encontrado</h3>' +
        '<p class="lc-txt">Nenhum produto cadastrado tem o código <b id="leitorNaoAchouCod"></b>.</p>' +
        '<button type="button" class="btn" data-foco id="leitorCadastrar">Cadastrar produto com esse código</button>' +
        '<button type="button" class="btn sec" id="leitorLerDeNovo">Ler de novo</button>' +
      '</div>');
    var codEl = document.getElementById('leitorNaoAchouCod');
    if (codEl) codEl.textContent = limpo;
    var btnCad = document.getElementById('leitorCadastrar');
    if (btnCad) btnCad.addEventListener('click', function () { cadastrarComCodigo(ultimoCodigoNaoAchado); });
    var btnNovo = document.getElementById('leitorLerDeNovo');
    if (btnNovo) btnNovo.addEventListener('click', function () { fecharJanela('leitorNaoAchou'); tocarVenda(); });
    var btnX = document.getElementById('leitorNaoAchouX');
    if (btnX) btnX.addEventListener('click', function () { fecharJanela('leitorNaoAchou'); });
  }
  function cadastrarComCodigo(cod) {
    fecharJanela('leitorNaoAchou');
    prefill = limpar(cod);
    try { Modal.fechar(); Produto.form(); } catch (e) {}
    var el = document.getElementById('pCodigo');
    if (el && !el.value) { el.value = prefill; prefill = ''; conferirCampo(); }
  }

  /* ---------- câmera ---------- */
  var fluxo = null, laco = null, detector = null, zxingReader = null, aoLer = null, lendo = false, sessaoCam = 0;
  var FORMATOS_NATIVOS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39'];

  function pararFaixas() {
    if (laco) { clearInterval(laco); laco = null; }
    if (fluxo) { try { fluxo.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} fluxo = null; }
    var v = document.getElementById('leitorVideo');
    if (v) { try { v.srcObject = null; } catch (e) {} }
    lendo = false;
  }
  function abrirCamera(cb) {
    abrirJanela('leitorCamera',
      '<div class="leitor-cam" role="dialog" aria-modal="true" aria-labelledby="leitorCamTit">' +
        '<div class="lcam-topo"><b id="leitorCamTit">Ler código de barras</b>' +
          '<button type="button" class="leitor-x claro" id="leitorCamFechar" onclick="Leitor.fecharCamera()" aria-label="fechar a câmera">' + ICO_X + '</button></div>' +
        '<div class="lcam-video"><video id="leitorVideo" playsinline muted autoplay></video>' +
          '<div class="lcam-guia" aria-hidden="true"><span></span></div></div>' +
        '<p class="lcam-dica" id="leitorCamDica">Aponte a câmera para o código de barras e segure firme.</p>' +
        '<div class="lcam-manual"><label for="leitorManual">ou digite o código</label>' +
          '<div class="leitor-linha"><input id="leitorManual" inputmode="numeric" autocomplete="off" placeholder="números do código de barras">' +
          '<button type="button" class="btn" id="leitorManualOk" onclick="Leitor.usarManual()">Usar</button></div></div>' +
      '</div>', 'camera');
    aoLer = cb;   /* depois de abrir: abrirJanela fecha uma janela anterior e zera o retorno */
    var idSessao = ++sessaoCam;
    ligarCamera(idSessao);
  }
  function dica(msg, erro) {
    var d = document.getElementById('leitorCamDica'); if (!d) return;
    d.textContent = msg; d.className = 'lcam-dica' + (erro ? ' erro' : '');
  }
  function ligarCamera(idSessao) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      dica('Este celular não liberou a câmera aqui. Digite o código abaixo.', true); return;
    }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
      .then(function (f) {
        if (idSessao !== sessaoCam || !document.getElementById('leitorCamera')) {
          try { f.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
          return;
        }
        pararFaixas();
        fluxo = f;
        var v = document.getElementById('leitorVideo');
        if (!v) { pararFaixas(); return; }
        v.srcObject = f; v.setAttribute('playsinline', ''); v.muted = true;
        var p = v.play(); if (p && p.catch) p.catch(function () {});
        return prepararLeitor().then(function () {
          if (idSessao !== sessaoCam || !fluxo || !document.getElementById('leitorCamera')) {
            pararFaixas(); return;
          }
          if (laco) clearInterval(laco);
          laco = setInterval(lerQuadro, 220);
        });
      })
      .catch(function (e) {
        if (idSessao !== sessaoCam) return;
        pararFaixas();
        var nome = e && e.name;
        if (nome === 'NotAllowedError' || nome === 'SecurityError' || nome === 'PermissionDeniedError')
          dica('A câmera não foi permitida. Você pode digitar o código abaixo, ou liberar a câmera nos ajustes do celular.', true);
        else if (nome === 'NotFoundError' || nome === 'OverconstrainedError')
          dica('Não achamos uma câmera neste aparelho. Digite o código abaixo.', true);
        else dica('Não deu pra abrir a câmera. Digite o código abaixo.', true);
      });
  }
  function prepararLeitor() {
    if (window.BarcodeDetector) {
      var sup = BarcodeDetector.getSupportedFormats ? BarcodeDetector.getSupportedFormats() : Promise.resolve(FORMATOS_NATIVOS);
      return sup.then(function (lista) {
        var usar = FORMATOS_NATIVOS.filter(function (f) { return lista.indexOf(f) >= 0; });
        if (usar.length >= 4) { try { detector = new BarcodeDetector({ formats: usar }); return; } catch (e) {} }
        return carregarZxing();
      }).catch(function () { return carregarZxing(); });
    }
    return carregarZxing();
  }
  function carregarZxing() {
    if (window.ZXing) return Promise.resolve(prepararZxing());
    return new Promise(function (ok) {
      var s = document.createElement('script');
      s.src = ZXING_SRC; s.async = true;
      s.onload = function () { prepararZxing(); ok(); };
      s.onerror = function () { dica('Não deu pra carregar o leitor. Digite o código abaixo.', true); ok(); };
      document.head.appendChild(s);
    });
  }
  function prepararZxing() {
    try {
      var Z = window.ZXing, h = new Map();
      h.set(Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.UPC_A,
        Z.BarcodeFormat.UPC_E, Z.BarcodeFormat.CODE_128, Z.BarcodeFormat.CODE_39]);
      h.set(Z.DecodeHintType.TRY_HARDER, true);
      zxingReader = new Z.MultiFormatReader();
      zxingReader.setHints(h);
    } catch (e) { zxingReader = null; }
  }
  var tela = null;
  function lerQuadro() {
    if (lendo || !fluxo) return;
    var v = document.getElementById('leitorVideo');
    if (!v || !v.videoWidth) return;
    if (detector) {
      lendo = true;
      detector.detect(v).then(function (r) {
        lendo = false;
        if (r && r.length && r[0].rawValue) achou(r[0].rawValue);
      }).catch(function () { lendo = false; detector = null; carregarZxing(); });
      return;
    }
    if (!zxingReader) return;
    try {
      if (!tela) tela = document.createElement('canvas');
      var w = v.videoWidth, hh = v.videoHeight, esc2 = Math.min(1, 800 / w);
      tela.width = Math.round(w * esc2); tela.height = Math.round(hh * esc2);
      tela.getContext('2d', { willReadFrequently: true }).drawImage(v, 0, 0, tela.width, tela.height);
      var lum = new ZXing.HTMLCanvasElementLuminanceSource(tela);
      var bin = new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(lum));
      var res = zxingReader.decode(bin);
      if (res && res.getText()) achou(res.getText());
    } catch (e) { /* nenhum código neste quadro */ }
    try { zxingReader.reset(); } catch (e) {}
  }
  function achou(cod) {
    cod = limpar(cod); if (!cod) return;
    var cb = aoLer;
    fecharJanela('leitorCamera');
    try { if (navigator.vibrate) navigator.vibrate(60); } catch (e) {}
    if (cb) cb(cod);
  }
  function usarManual() {
    var el = document.getElementById('leitorManual');
    var cod = el ? limpar(el.value) : '';
    if (!cod) { try { toast('Digite o código de barras'); } catch (e) {} return; }
    achou(cod);
  }
  function pararCamera() {
    sessaoCam++;
    pararFaixas();
    aoLer = null;
  }
  window.addEventListener('pagehide', function () {
    if (fluxo || laco || document.getElementById('leitorCamera')) fecharJanela('leitorCamera');
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && (fluxo || laco || document.getElementById('leitorCamera'))) fecharJanela('leitorCamera');
  });

  /* ---------- estilo (cores do próprio Controle) ---------- */
  var CSS = '' +
    '.leitor-btn{display:flex;align-items:center;justify-content:center;gap:9px;width:100%;min-height:46px;margin-top:12px;padding:10px 12px;' +
      'border:1.5px solid var(--linha,#eadfe6);border-radius:12px;background:#fff;color:var(--vinho,#8e2757);font:inherit;font-size:15px;font-weight:700;cursor:pointer}' +
    '.leitor-btn .lb-ico svg,.leitor-btn .lb-cad svg{display:block;fill:none;stroke:currentColor;stroke-linecap:round}' +
    '.leitor-btn .lb-ico svg{width:24px;height:24px;stroke-width:1.8}' +
    '.leitor-btn .lb-cad{margin-left:auto;color:var(--cinza,#675c6d)}' +
    '.leitor-btn .lb-cad svg{width:17px;height:17px;stroke-width:2;stroke-linejoin:round}' +
    '.leitor-btn.travado{background:var(--rose-2,#fdf4f8)}' +
    '.leitor-linha{display:flex;gap:8px;align-items:stretch;margin-top:4px}' +
    '.leitor-linha input{flex:1;min-width:0;margin-top:0!important}' +
    '.leitor-linha .leitor-btn{width:54px;flex-shrink:0;margin-top:0;padding:8px}' +
    '.leitor-linha .btn{width:auto;margin-top:0;padding:10px 18px}' +
    '.leitor-aviso{margin-top:6px;font-size:13px;font-weight:600;color:var(--verm,#b3261e)}' +
    '.leitor-fundo{position:fixed;inset:0;z-index:60;background:rgba(43,34,48,.55);display:flex;align-items:flex-end;justify-content:center}' +
    '.leitor-fundo.camera{background:#1c1a1f;align-items:stretch}' +
    '.leitor-folha{position:relative;background:#fff;width:100%;max-width:560px;border-radius:18px 18px 0 0;padding:22px 18px calc(18px + env(safe-area-inset-bottom));text-align:center}' +
    '.leitor-folha h3{font-size:19px;margin:10px 0 6px}' +
    '.leitor-x{position:absolute;top:8px;right:8px;width:44px;height:44px;border:0;background:none;color:var(--cinza,#675c6d);display:flex;align-items:center;justify-content:center;cursor:pointer}' +
    '.leitor-x svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round}' +
    '.leitor-x.claro{position:static;color:#fff}' +
    '.lc-ico{position:relative;width:64px;height:64px;border-radius:18px;background:#3F3A45;margin:4px auto 0;display:flex;align-items:center;justify-content:center}' +
    '.lc-ico>svg{width:36px;height:36px;fill:none;stroke:#fff;stroke-width:1.7;stroke-linecap:round}' +
    '.lc-cad{position:absolute;right:-6px;bottom:-6px;width:26px;height:26px;border-radius:50%;background:#1E7D4F;display:flex;align-items:center;justify-content:center;border:2px solid #fff}' +
    '.lc-cad svg{width:14px;height:14px;fill:none;stroke:#fff;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}' +
    '.lc-txt{font-size:15px;line-height:1.5;color:var(--tinta,#2b2230);margin:0 auto;max-width:420px}' +
    '.lc-preco{font-size:22px;font-weight:800;color:#1E7D4F;margin-top:12px}' +
    '.lc-preco small{display:block;font-size:12px;color:var(--cinza,#675c6d);font-weight:600}' +
    '.lc-comprar{display:block;text-decoration:none;background:#1E7D4F!important}' +
    '.lc-ja{display:block;width:100%;margin-top:8px;padding:12px 8px;min-height:44px;background:none;border:0;color:var(--vinho,#8e2757);font:inherit;font-size:14.5px;font-weight:700;text-decoration:underline;text-underline-offset:3px;cursor:pointer}' +
    '.lc-status{font-size:13.5px;color:var(--cinza,#675c6d);min-height:18px;margin-top:4px}' +
    '.leitor-cam{display:flex;flex-direction:column;width:100%;max-width:560px;margin:0 auto;color:#fff;background:#1c1a1f}' +
    '.lcam-topo{display:flex;align-items:center;justify-content:space-between;padding:8px 8px 8px 16px;font-size:17px}' +
    '.lcam-video{position:relative;flex:1;min-height:220px;background:#000;overflow:hidden}' +
    '.lcam-video video{width:100%;height:100%;object-fit:cover;display:block}' +
    '.lcam-guia{position:absolute;left:8%;right:8%;top:50%;height:34%;transform:translateY(-50%);border:3px solid rgba(255,255,255,.9);border-radius:14px;box-shadow:0 0 0 9999px rgba(0,0,0,.35)}' +
    '.lcam-guia span{position:absolute;left:6%;right:6%;top:50%;height:2px;background:#e5484d}' +
    '.lcam-dica{padding:12px 16px 4px;font-size:14.5px;text-align:center;line-height:1.4}' +
    '.lcam-dica.erro{color:#ffd9a8}' +
    '.lcam-manual{background:#fff;color:var(--tinta,#2b2230);padding:8px 16px calc(16px + env(safe-area-inset-bottom));border-radius:16px 16px 0 0;margin-top:8px}' +
    '.lcam-manual label{margin-top:4px}';
  var st = document.createElement('style'); st.id = 'leitorCss'; st.textContent = CSS;
  (document.head || document.documentElement).appendChild(st);

  window.Leitor = {
    CHECKOUT_LEITOR_URL: CHECKOUT_LEITOR_URL,
    liberado: liberado, limpar: limpar, chave: chave,
    acharPorCodigo: acharPorCodigo, outroComCodigo: outroComCodigo, bateBusca: bateBusca,
    campoProduto: campoProduto, botaoVenda: botaoVenda,
    codigoDoForm: codigoDoForm, aplicarNoProduto: aplicarNoProduto, validarForm: validarForm, conferirCampo: conferirCampo,
    tocarProduto: tocarProduto, tocarVenda: tocarVenda,
    abrirConvite: abrirConvite, fecharConvite: function () { fecharJanela('leitorConvite'); },
    atualizarAcesso: atualizarAcesso,
    fecharCamera: function () { fecharJanela('leitorCamera'); },
    fecharNaoAchou: function () { fecharJanela('leitorNaoAchou'); },
    cadastrarComCodigo: cadastrarComCodigo, usarManual: usarManual,
    prefill: function (c) { prefill = limpar(c); }
  };
})();
