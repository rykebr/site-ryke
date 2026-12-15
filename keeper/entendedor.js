// "Busca inteligente" NO PRÓPRIO APARELHO: um modelo de linguagem pequeno (multilíngue, ~115 MB,
// baixado uma vez da Hugging Face) transforma frases em vetores de sentido. Assim o Keeper acha
// "a vez que eu chorei no hospital" mesmo que o texto diga "fiquei emocionado na UTI".
// Nada dos textos sai do aparelho: o modelo roda aqui, dentro do navegador.
//
// Mensagens: { id, textos: string[] }
// Respostas: { id, tipo: "progresso", arquivo, carregado, total } | { id, tipo: "pronto", vetores: number[][] } | { id, tipo: "erro", mensagem }

const BIBLIOTECA = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.1/dist/transformers.min.js";
const MODELO = "Xenova/paraphrase-multilingual-MiniLM-L12-v2";

let extrator = null;

function obterExtrator(avisar) {
  if (extrator) return extrator;
  extrator = (async () => {
    const m = await import(BIBLIOTECA);
    m.env.allowLocalModels = false;
    m.env.useBrowserCache = true;
    if (m.env.backends && m.env.backends.onnx && m.env.backends.onnx.wasm) m.env.backends.onnx.wasm.numThreads = 1;
    return m.pipeline("feature-extraction", MODELO, {
      dtype: "q8",
      device: "wasm",
      progress_callback: (p) => {
        if (p && p.status === "progress") avisar({ tipo: "progresso", arquivo: p.file, carregado: p.loaded || 0, total: p.total || 0 });
      },
    });
  })();
  extrator.catch(() => {
    extrator = null;
  });
  return extrator;
}

self.onmessage = async (evento) => {
  const dados = evento.data || {};
  const id = dados.id;
  const avisar = (m) => self.postMessage({ id, ...m });
  try {
    const textos = Array.isArray(dados.textos) ? dados.textos.map((t) => String(t).slice(0, 2000)) : [];
    const ex = await obterExtrator(avisar);
    if (textos.length === 0) return avisar({ tipo: "pronto", vetores: [] });
    const saida = await ex(textos, { pooling: "mean", normalize: true });
    avisar({ tipo: "pronto", vetores: saida.tolist() });
  } catch (e) {
    avisar({ tipo: "erro", mensagem: e && e.message ? e.message : String(e) });
  }
};
